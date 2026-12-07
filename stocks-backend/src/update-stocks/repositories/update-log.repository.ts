import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UpdateLog } from '../../database/entity/update-log.entity';

@Injectable()
export class UpdateLogRepository {
  private readonly logger = new Logger(UpdateLogRepository.name);

  constructor(
    @InjectRepository(UpdateLog)
    private readonly repository: Repository<UpdateLog>,
  ) {}

  async log(data: Record<string, any>): Promise<void> {
    await this.repository.save({ data });
    this.logger.log(`Created UpdateLog: ${JSON.stringify(data)}`);
  }
}