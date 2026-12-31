import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module.js';
import { DataDeletionController } from './data-deletion.controller.js';
import { DataDeletionService } from './data-deletion.service.js';
import { DataExportService } from './data-export.service.js';
import { DataRequestController } from './data-request.controller.js';
import { DataRequestService } from './data-request.service.js';

@Module({
  imports: [UserModule],
  controllers: [DataRequestController, DataDeletionController],
  providers: [DataRequestService, DataExportService, DataDeletionService],
})
export class PrivacyModule {}
