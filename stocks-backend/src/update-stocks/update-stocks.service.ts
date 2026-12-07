import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';
import * as fs from 'fs';
import { AllSkus } from '../database/entity/all-skus.entity';
import { StockCompareResult } from './dto/stock-compare.dto';
import { StockFailure, StocksStatus } from './dto/stocks-status.dto';
import { SkuUpdateRepository } from './repositories/sku-update.repository';
import { NotFoundSkuRepository } from './repositories/not-found-sku.repository';
import { UpdateLogRepository } from './repositories/update-log.repository';
import { StockUpdateErrorRepository } from './repositories/stock-update-error.repository';

interface StockUploadResult {
  updated: number;
  failedItems: StockFailure[];
}

interface StockRequestItem {
  chrtId: number;
  amount: number;
  sku?: string;
}

@Injectable()
export class UpdateStocksService implements OnModuleInit {
  private readonly logger = new Logger(UpdateStocksService.name);
  private isRunning = false;
  private status: StocksStatus = {
    state: 'idle',
    startedAt: null,
    lastRun: null,
    updatedCount: 0,
    failedCount: 0,
    notFoundSkus: [],
    failedItems: [],
    error: null,
  };

  constructor(
    @InjectRepository(AllSkus)
    private readonly allSkusRepository: Repository<AllSkus>,
    private readonly skuUpdateRepository: SkuUpdateRepository,
    private readonly notFoundSkuRepository: NotFoundSkuRepository,
    private readonly updateLogRepository: UpdateLogRepository,
    private readonly stockUpdateErrorRepository: StockUpdateErrorRepository,
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    this.logger.log('UpdateStocksService initialized');
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async updateStocksFromCsv() {
    const isEnabled = this.config.get<string>('AUTO_UPDATE_STOCKS') === 'true';
    if(!isEnabled){
      return;
    }
    if (this.isRunning) {
      this.logger.warn('Stocks update skipped: a run is already in progress');
      return;
    }

    this.isRunning = true;
    this.status = {
      ...this.status,
      state: 'running',
      startedAt: new Date(),
      updatedCount: 0,
      failedCount: 0,
      notFoundSkus: [],
      failedItems: [],
      error: null,
    };

    this.logger.log('=== Scheduled stocks update started ===');
    const startTime = Date.now();

    try {
      const result = await this.compareSkusWithCsv();
      const upload = result.zeroAll
        ? await this.zeroAllStocks()
        : await this.sendStocksToWb(result.found);
      const failedItems: StockFailure[] = [
        ...result.notFound.map((sku) => ({
          sku,
          reason: 'Barcode not found in the local SKU catalog',
        })),
        ...upload.failedItems,
      ];

      this.status = {
        ...this.status,
        state: failedItems.length > 0 ? 'partial' : 'success',
        lastRun: new Date(),
        updatedCount: upload.updated,
        failedCount: failedItems.length,
        notFoundSkus: result.notFound,
        failedItems,
        error: null,
      };

      await this.updateLogRepository.log({
        action: 'wb_upload',
        updated: upload.updated,
        failed: failedItems.length,
        notFound: result.notFound.length,
      });

      this.logger.log(
        `=== Stocks update finished in ${Date.now() - startTime}ms ===`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.status = {
        ...this.status,
        state: 'error',
        lastRun: new Date(),
        error: message,
      };
      this.logger.error(`Stocks update failed: ${message}`);
    } finally {
      this.isRunning = false;
    }
  }

  startManualRun(): boolean {
    if (this.isRunning) {
      return false;
    }

    void this.updateStocksFromCsv();
    return true;
  }

  async compareSkusWithCsv(): Promise<StockCompareResult> {
    const csvPath = this.config.get<string>('STOCKS_CSV_PATH');

    if (!csvPath) {
      this.logger.error('STOCKS_CSV_PATH is not defined in .env');
      throw new Error('STOCKS_CSV_PATH is not defined in .env');
    }

    if (!fs.existsSync(csvPath)) {
      this.logger.warn(`CSV file not found: ${csvPath}. Zeroing all stocks.`);
      return { found: {}, notFound: [], zeroAll: true };
    }

    this.logger.log(`Reading CSV file: ${csvPath}`);

    const csvContent = fs.readFileSync(csvPath, 'utf-8');
    const cleaned = csvContent.replace(/^\uFEFF/, '');
    const lines = cleaned
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0);

    if (lines.length <= 1) {
      this.logger.warn('CSV file is empty. Zeroing all stocks.');
      return { found: {}, notFound: [], zeroAll: true };
    }

    const skuAmountMap = new Map<string, string>();
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      const parts = line.split(';');
      const sku = parts[0].trim();
      if (!sku) {
        continue;
      }

      const rawAmount = (parts[1] ?? '').trim();
      const numericAmount = Number(rawAmount);
      const amount =
        rawAmount !== '' && Number.isFinite(numericAmount) && numericAmount >= 0
          ? String(numericAmount)
          : '0';
      skuAmountMap.set(sku, amount);
    }

    this.logger.log(`Parsed ${skuAmountMap.size} SKUs from CSV`);

    const allSkus = await this.allSkusRepository.find();

    const dbSkuMap = new Map<string, bigint>();
    for (const entity of allSkus) {
      dbSkuMap.set(entity.sku.toString(), entity.chrtId);
    }

    this.logger.log(`Fetched ${allSkus.length} records from database`);

    const found: Record<string, { amount: string; chrtId: bigint }> = {};
    const notFound: string[] = [];

    for (const [sku, amount] of skuAmountMap) {
      const chrtId = dbSkuMap.get(sku);
      if (chrtId !== undefined) {
        found[sku] = { amount, chrtId };
      } else {
        notFound.push(sku);
      }
    }

    for (const sku of notFound) {
      await this.notFoundSkuRepository.create(BigInt(sku));
    }

    await this.skuUpdateRepository.createBulk(
      Object.entries(found).map(([sku, { amount }]) => ({
        sku: BigInt(sku),
        amount,
      })),
    );

    await this.updateLogRepository.log({
      action: 'compare',
      parsed: skuAmountMap.size,
      found: Object.keys(found).length,
      notFound: notFound.length,
    });

    this.logger.log(
      `Found: ${Object.keys(found).length}, Not found: ${notFound.length}`,
    );

    return { found, notFound, zeroAll: false };
  }

  private async zeroAllStocks(): Promise<StockUploadResult> {
    const allSkus = await this.allSkusRepository.find();
    const stocks = allSkus.map((e) => ({
      chrtId: Number(e.chrtId),
      amount: 0,
      sku: e.sku.toString(),
    }));

    if (stocks.length === 0) {
      this.logger.log('No SKU records to zero');
      return { updated: 0, failedItems: [] };
    }

    return this.sendItemsToWb(stocks);
  }

  async sendStocksToWb(
    found: Record<string, { amount: string; chrtId: bigint }>,
  ): Promise<StockUploadResult> {
    const url = this.config.get<string>('WB_UPDATE_STOCKS');
    const token = this.config.get<string>('WB_API');
    if (!url || !token) {
      throw new Error('WB_UPDATE_STOCKS or WB_API is not defined in .env');
    }

    const items = Object.entries(found).map(([sku, { amount, chrtId }]) => ({
      chrtId: Number(chrtId),
      amount: parseInt(amount, 10) || 0,
      sku,
    }));

    if (items.length === 0) {
      this.logger.log('No stocks to send to WB');
      return { updated: 0, failedItems: [] };
    }

    return this.sendItemsToWb(items, url, token);
  }

  private async sendItemsToWb(
    items: StockRequestItem[],
    configuredUrl?: string,
    configuredToken?: string,
  ): Promise<StockUploadResult> {
    const url = configuredUrl ?? this.config.get<string>('WB_UPDATE_STOCKS');
    const token = configuredToken ?? this.config.get<string>('WB_API');

    if (!url || !token) {
      throw new Error('WB_UPDATE_STOCKS or WB_API is not defined in .env');
    }

    const BATCH_SIZE = 1000;
    let totalUpdated = 0;
    const failedItems: StockFailure[] = [];

    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      const result = await this.sendBatchWithRetry(url, token, batch);
      totalUpdated += result.updated;
      failedItems.push(...result.failedItems);
    }

    return { updated: totalUpdated, failedItems };
  }

  private async sendBatchWithRetry(
    url: string,
    token: string,
    batch: StockRequestItem[],
  ): Promise<StockUploadResult> {
    const MAX_RETRIES = 5;
    let attempt = 0;
    let currentBatch = [...batch];
    let updated = 0;
    let lastFailureReason = 'WB request failed after the retry limit';
    let lastFailureCode: number | null = null;
    const failedItems: StockFailure[] = [];

    while (currentBatch.length > 0 && attempt < MAX_RETRIES) {
      attempt++;
      this.logger.log(
        `Sending batch of ${currentBatch.length} items (attempt ${attempt})`,
      );
      const wbStocks = currentBatch.map(({ chrtId, amount }) => ({
        chrtId,
        amount,
      }));
      this.logger.log(
        `Request body: ${JSON.stringify({ stocks: wbStocks })}`,
      );

      let response: any;
      try {
        response = await firstValueFrom(
          this.http.put(
            url,
            { stocks: wbStocks },
            {
              headers: {
                Authorization: token,
                'Content-Type': 'application/json',
              },
            },
          ),
        );
      } catch (error) {
        const axiosError = error as AxiosError;
        const status = axiosError.response?.status;
        const responseBody = axiosError.response?.data;
        const reason = this.getRequestFailureReason(
          error,
          status,
          responseBody,
        );
        lastFailureReason = reason;
        lastFailureCode = status ?? null;

        this.logger.error(
          `HTTP error status=${status}, code=${axiosError.code}, message=${axiosError.message}, body=${JSON.stringify(responseBody)}`,
        );

        if (status === 429) {
          const delayMs = this.getRetryDelay(axiosError, attempt);
          this.logger.warn(
            `429 Too Many Requests. Retrying after ${delayMs}ms`,
          );
          await this.sleep(delayMs);
          continue;
        }

        if (status === 409) {
          const errors: unknown[] = Array.isArray(responseBody)
            ? responseBody
            : [responseBody];
          const errorChrtIds = new Set<number>();
          let conflictReason = reason;

          for (const error of errors) {
            if (
              typeof error !== 'object' ||
              error === null ||
              !('data' in error) ||
              !Array.isArray(error.data)
            ) {
              continue;
            }

            if ('message' in error && typeof error.message === 'string') {
              conflictReason = `WB 409: ${error.message}`;
            }

            for (const item of error.data) {
              if (
                typeof item !== 'object' ||
                item === null ||
                !('chrtId' in item) ||
                typeof item.chrtId !== 'number'
              ) {
                continue;
              }

              errorChrtIds.add(item.chrtId);
              this.logger.error(
                `409 NotFound: chrtId=${item.chrtId}, sku=${'sku' in item ? item.sku : undefined}, amount=${'amount' in item ? item.amount : undefined}`,
              );
            }
          }

          const rejectedItems = currentBatch.filter((item) =>
            errorChrtIds.has(item.chrtId),
          );
          failedItems.push(
            ...rejectedItems.map((item) => ({
              ...item,
              reason: conflictReason,
            })),
          );
          await this.stockUpdateErrorRepository.create(
            conflictReason,
            409,
            rejectedItems.map((item) => item.sku).filter((sku): sku is string =>
              Boolean(sku),
            ),
          );
          currentBatch = currentBatch.filter(
            (item) => !errorChrtIds.has(item.chrtId),
          );

          if (currentBatch.length > 0) {
            this.logger.log(
              `Retrying ${currentBatch.length} items after 409 (excluding ${rejectedItems.length} errors)`,
            );
            await this.sleep(2000);
          }
          continue;
        }

        if (status === 401 || status === 403) {
          this.logger.error(`Auth error ${status}. Aborting batch.`);
          failedItems.push(
            ...currentBatch.map((item) => ({ ...item, reason })),
          );
          await this.stockUpdateErrorRepository.create(
            reason,
            status,
            currentBatch.map((item) => item.sku).filter((sku): sku is string =>
              Boolean(sku),
            ),
          );
          currentBatch = [];
          continue;
        }

        if (status === 402) {
          this.logger.error(
            `Payment required: ${JSON.stringify(responseBody)}`,
          );
          failedItems.push(
            ...currentBatch.map((item) => ({ ...item, reason })),
          );
          await this.stockUpdateErrorRepository.create(
            reason,
            status,
            currentBatch.map((item) => item.sku).filter((sku): sku is string =>
              Boolean(sku),
            ),
          );
          currentBatch = [];
          continue;
        }

        if (status === 400) {
          this.logger.error(
            `400 IncorrectRequestBody. Skipping batch. Body: ${JSON.stringify(responseBody)}`,
          );
          failedItems.push(
            ...currentBatch.map((item) => ({ ...item, reason })),
          );
          await this.stockUpdateErrorRepository.create(
            reason,
            status,
            currentBatch.map((item) => item.sku).filter((sku): sku is string =>
              Boolean(sku),
            ),
          );
          currentBatch = [];
          continue;
        }

        this.logger.error(`Unexpected error ${status}. Retrying whole batch.`);
        await this.sleep(2000 * attempt);
        continue;
      }

      this.logger.log(
        `Response status=${response.status}, body=${JSON.stringify(response.data)}`,
      );

      if (response.status === 204) {
        updated += currentBatch.length;
        currentBatch = [];
        continue;
      }

      updated += currentBatch.length;
      currentBatch = [];
    }

    if (currentBatch.length > 0) {
      failedItems.push(
        ...currentBatch.map((item) => ({
          ...item,
          reason: lastFailureReason,
        })),
      );
      await this.stockUpdateErrorRepository.create(
        lastFailureReason,
        lastFailureCode,
        currentBatch.map((item) => item.sku).filter((sku): sku is string =>
          Boolean(sku),
        ),
      );
    }

    return { updated, failedItems };
  }

  private getRequestFailureReason(
    error: unknown,
    status: number | undefined,
    responseBody: unknown,
  ): string {
    if (status !== undefined) {
      const body =
        typeof responseBody === 'string'
          ? responseBody
          : JSON.stringify(responseBody);
      return `WB HTTP ${status}${body ? `: ${body}` : ''}`;
    }

    const axiosError = error as AxiosError;
    const message = error instanceof Error ? error.message : String(error);
    const code = axiosError.code ? ` (${axiosError.code})` : '';
    return `Request failed${code}: ${message}`;
  }

  private getRetryDelay(error: AxiosError, attempt: number): number {
    const retryAfter = error.response?.headers['retry-after'];
    if (retryAfter) {
      return parseInt(String(retryAfter), 10) * 1000;
    }
    return 2000 * Math.pow(2, attempt - 1);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  getStatus() {
    return {
      ...this.status,
      notFoundSkus: [...this.status.notFoundSkus],
      failedItems: this.status.failedItems.map((item) => ({ ...item })),
    };
  }

  async getUpdateErrors() {
    return this.stockUpdateErrorRepository.findAll();
  }
}
