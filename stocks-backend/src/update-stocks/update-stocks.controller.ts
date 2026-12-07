import {
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { UpdateStocksService } from './update-stocks.service';

@Controller('stocks')
export class UpdateStocksController {
  constructor(private readonly updateStocksService: UpdateStocksService) {}

  @Get('status')
  getStatus() {
    return this.updateStocksService.getStatus();
  }

  @Get('errors')
  getUpdateErrors() {
    return this.updateStocksService.getUpdateErrors();
  }

  @Post('run')
  @HttpCode(HttpStatus.ACCEPTED)
  startRun() {
    if (!this.updateStocksService.startManualRun()) {
      throw new ConflictException('A stocks update is already running');
    }

    return this.updateStocksService.getStatus();
  }
}
