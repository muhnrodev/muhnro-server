import { Module } from '@nestjs/common';
import { ServiceLineController } from './service-line.controller';
import { ServiceLineService } from './service-line.service';

@Module({
  controllers: [ServiceLineController],
  providers: [ServiceLineService],
})
export class ServiceLineModule {}
