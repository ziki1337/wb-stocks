import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundSku } from '../../database/entity/not-found-sku.entity';

@Injectable()
export class NotFoundSkuRepository {
  private readonly logger = new Logger(NotFoundSkuRepository.name);

  constructor(
    @InjectRepository(NotFoundSku)
    private readonly repository: Repository<NotFoundSku>,
  ) {}

  async create(sku: bigint): Promise<void> {
    await this.repository.save({ sku });
    this.logger.log(`Created NotFoundSku for sku ${sku}`);
  }
}