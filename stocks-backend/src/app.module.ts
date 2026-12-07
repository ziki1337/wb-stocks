import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import configuration from './configuration';
import { BasicSkuFetchModule } from './basic-sku-fetch/basic-sku-fetch.module';
import { DatabaseModule } from './database/database.module';
import { UpdateStocksModule } from './update-stocks/update-stocks.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => {
        const db = configService.get('db');
        return {
          type: 'postgres',
          host: db.host,
          port: db.port,
          username: db.user,
          password: db.password,
          database: db.database,
          entities: [__dirname + '/**/*.entity{.ts,.js}'],
          synchronize: true, //Для dev версии норм. Потом можно установить привязку к env'у
          logging: configService.get('nodeEnv') === 'development',
        };
      },
      inject: [ConfigService],
    }),
    BasicSkuFetchModule,
    DatabaseModule,
    UpdateStocksModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
