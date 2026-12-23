import { Module } from '@nestjs/common';
import { WebpageService } from './webpage.service.js';
import { WebpageController } from './webpage.controller.js';
import { WebsiteService } from '../website/website.service.js';
import { EntryModule } from '../entry/entry.module.js';

@Module({
  imports: [EntryModule],
  controllers: [WebpageController],
  providers: [WebpageService, WebsiteService],
})
export class WebpageModule {}
