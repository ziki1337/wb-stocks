import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AllSkus } from '../database/entity/all-skus.entity';
import { AllSkusRepository } from './repositories/all-skus.repository';
import { BasicSkuFetchService } from './basic-sku-fetch.service';

@Module({
  imports: [
    HttpModule,
    TypeOrmModule.forFeature([AllSkus]),
  ],
  providers: [AllSkusRepository, BasicSkuFetchService],
  exports: [AllSkusRepository, BasicSkuFetchService],
})
export class BasicSkuFetchModule {}
