import { Module } from '@nestjs/common';
import { ProjectService } from './project.service';
import { ProjectController } from './project.controller';
import { ProjectMetricService } from './services/project-metric.service';

@Module({
  controllers: [ProjectController],
  providers: [ProjectService, ProjectMetricService],
})
export class ProjectModule {}
