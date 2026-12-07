import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SkuUpdate } from '../../database/entity/sku-update.entity';

@Injectable()
export class SkuUpdateRepository {
  private readonly logger = new Logger(SkuUpdateRepository.name);

  constructor(
    @InjectRepository(SkuUpdate)
    private readonly repository: Repository<SkuUpdate>,
  ) {}

  async create(sku: bigint, amount: string): Promise<void> {
    await this.repository.save({ sku, amount });
    this.logger.log(`Created SkuUpdate for sku ${sku}`);
  }

  async createBulk(records: { sku: bigint; amount: string }[]): Promise<void> {
    if (records.length === 0) return;
    await this.repository.save(records);
    this.logger.log(`Created ${records.length} SkuUpdate records`);
  }
}