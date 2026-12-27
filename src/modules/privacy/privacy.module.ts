import { Module } from '@nestjs/common';
import { DataExportService } from './data-export.service.js';
import { DataRequestController } from './data-request.controller.js';
import { DataRequestService } from './data-request.service.js';

@Module({
  controllers: [DataRequestController],
  providers: [DataRequestService, DataExportService],
})
export class PrivacyModule {}
