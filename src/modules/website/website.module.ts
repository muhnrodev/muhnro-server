import { Module } from '@nestjs/common';
import { WebsiteController } from './website.controller.js';
import { WebsiteService } from './website.service.js';
import { EntryModule } from '../entry/entry.module.js';

@Module({
  imports: [EntryModule],
  controllers: [WebsiteController],
  providers: [WebsiteService],
})
export class WebsiteModule {}
