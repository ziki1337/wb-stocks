import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AllSkus } from './entity/all-skus.entity';

@Module({
    imports: [TypeOrmModule.forFeature([AllSkus])],
    exports: [TypeOrmModule],
})
export class DatabaseModule {}
