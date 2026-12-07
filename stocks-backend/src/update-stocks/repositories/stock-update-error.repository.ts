import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StockUpdateError } from '../../database/entity/stock-update-error.entity';

@Injectable()
export class StockUpdateErrorRepository {
  constructor(
    @InjectRepository(StockUpdateError)
    private readonly repository: Repository<StockUpdateError>,
  ) {}

  async create(
    errorText: string,
    code: number | null,
    barcodes: string[],
  ): Promise<void> {
    await this.repository.save({
      errorText,
      code,
      barcodes: [...new Set(barcodes.filter((sku) => Boolean(sku)))],
    });
  }

  async findAll(): Promise<StockUpdateError[]> {
    return this.repository.find({
      order: { createdAt: 'DESC', id: 'DESC' },
    });
  }
}
