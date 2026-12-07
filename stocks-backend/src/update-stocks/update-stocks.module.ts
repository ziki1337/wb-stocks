import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { AllSkus } from '../database/entity/all-skus.entity';
import { SkuUpdate } from '../database/entity/sku-update.entity';
import { NotFoundSku } from '../database/entity/not-found-sku.entity';
import { UpdateLog } from '../database/entity/update-log.entity';
import { StockUpdateError } from '../database/entity/stock-update-error.entity';
import { SkuUpdateRepository } from './repositories/sku-update.repository';
import { NotFoundSkuRepository } from './repositories/not-found-sku.repository';
import { UpdateLogRepository } from './repositories/update-log.repository';
import { StockUpdateErrorRepository } from './repositories/stock-update-error.repository';
import { UpdateStocksService } from './update-stocks.service';
import { UpdateStocksController } from './update-stocks.controller';

@Module({
  imports: [
    HttpModule,
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      AllSkus,
      SkuUpdate,
      NotFoundSku,
      UpdateLog,
      StockUpdateError,
    ]),
  ],
  controllers: [UpdateStocksController],
  providers: [
    SkuUpdateRepository,
    NotFoundSkuRepository,
    UpdateLogRepository,
    StockUpdateErrorRepository,
    UpdateStocksService,
  ],
  exports: [UpdateStocksService],
})
export class UpdateStocksModule {}
