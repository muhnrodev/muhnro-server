import { Module } from '@nestjs/common';
import { ContentService } from './content.service.js';
import { ArticleModule } from './article/article.module.js';
import { ProjectModule } from './project/project.module';
import { ServiceLineModule } from './service-line/service-line.module';
import { NewsModule } from './news/news.module';
import { ReportModule } from './report/report.module.js';

@Module({
  providers: [ContentService],
  imports: [
    ArticleModule,
    ProjectModule,
    ServiceLineModule,
    NewsModule,
    ReportModule,
  ],
})
export class ContentModule {}
