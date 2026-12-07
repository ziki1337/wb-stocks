import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AllSkus } from '../../database/entity/all-skus.entity';
import { SkuRecord } from '../dto/sku-record.dto';

@Injectable()
export class AllSkusRepository {
  private readonly logger = new Logger(AllSkusRepository.name);

  constructor(
    @InjectRepository(AllSkus)
    private readonly repository: Repository<AllSkus>,
  ) {}

  async upsertSkus(records: SkuRecord[]): Promise<void> {
    if (!records || records.length === 0) {
      return;
    }

    await this.repository.upsert(records, ['nmId', 'chrtId', 'sku']);
    this.logger.log(`Upserted ${records.length} sku records`);
  }
}