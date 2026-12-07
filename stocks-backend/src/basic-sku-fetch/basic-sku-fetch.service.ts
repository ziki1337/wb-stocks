import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { AllSkusRepository } from './repositories/all-skus.repository';
import { WbResponse } from './dto/wb-response.dto';
import { SkuRecord } from './dto/sku-record.dto';

@Injectable()
export class BasicSkuFetchService implements OnModuleInit {
  private readonly logger = new Logger(BasicSkuFetchService.name);
  private readonly BASE_DELAY_MS = 2000;
  private readonly LIMIT = 100;
  private readonly MAX_RETRIES = 5;

  constructor(
    private readonly allSkusRepository: AllSkusRepository,
    private readonly http: HttpService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('Starting WB cards fetch on module init...');
    const isEnabled = this.config.get<string>('BASIC_FETCH_ON') === 'true';
    if(isEnabled) {
        await this.fetchAndSyncSkus();
        this.logger.log('WB cards fetch completed.');
    }
  }

  private async fetchAndSyncSkus() {
    const url = this.config.get<string>('WB_CARDS_LIST');
    const token = this.config.get<string>('WB_API');

    if (!url || !token) {
      this.logger.error('WB_CARDS_LIST or WB_API is not defined in .env');
      return;
    }

    let cursor: { updatedAt: string; nmID: number; total: number } | undefined;
    let hasMore = true;

    while (hasMore) {
      const body: any = {
        settings: {
          sort: { ascending: true },
          cursor: { limit: this.LIMIT },
          filter: { withPhoto: -1 },
        },
      };

      if (cursor) {
        body.settings.cursor = {
          limit: this.LIMIT,
          updatedAt: cursor.updatedAt,
          nmID: cursor.nmID,
        };
      }

      const response: WbResponse = await this.postWithRetry<WbResponse>(
        url,
        body,
        token,
      );
      const { cards, cursor: nextCursor } = response;

      const skuRecords: SkuRecord[] = [];
      for (const card of cards) {
        for (const size of card.sizes ?? []) {
          for (const sku of size.skus ?? []) {
            skuRecords.push({
              nmId: BigInt(card.nmID),
              chrtId: BigInt(size.chrtID),
              sku: BigInt(sku),
            });
          }
        }
      }

      if (skuRecords.length > 0) {
        await this.allSkusRepository.upsertSkus(skuRecords);
        this.logger.log(
          `Upserted ${skuRecords.length} sku records (cursor total: ${nextCursor.total})`,
        );
      }

      hasMore = nextCursor.total >= this.LIMIT;
      cursor = nextCursor;

      if (hasMore) {
        await this.sleep(this.BASE_DELAY_MS);
      }
    }
  }

  private async postWithRetry<T>(
    url: string,
    body: any,
    token: string,
  ): Promise<T> {
    let attempt = 0;

    while (true) {
      try {
        const response = await firstValueFrom(
          this.http.post<T>(url, body, {
            headers: {
              Authorization: token,
              'Content-Type': 'application/json',
            },
          }),
        );
        this.logger.log(
          `Body: ${body}`,
        );
        return response.data;
      } catch (error) {
        const axiosError = error as {
            message: string;
            response?: {
                    status?: number;
                    headers?: Record<string, unknown>;
                };
            };
        const status = axiosError.response?.status;
        attempt++;

        if (status === 429 && attempt <= this.MAX_RETRIES) {
          const retryAfter = axiosError.response?.headers['retry-after'];
          const delayMs = retryAfter
            ? parseInt(String(retryAfter), 10) * 1000
            : this.BASE_DELAY_MS * Math.pow(2, attempt - 1);

          this.logger.warn(
            `HTTP 429 Too Many Requests. Retry ${attempt}/${this.MAX_RETRIES} after ${delayMs}ms`,
          );
          await this.sleep(delayMs);
          continue;
        }

        this.logger.error(`WB API request failed: ${axiosError.message}`);
        throw error;
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
