import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CreateProjectMetricDto } from '../project.dto';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ProjectMetricService {
  private readonly logger = new Logger(ProjectMetricService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getProjectMetrics(projectId: string) {
    try {
      return await this.prisma.projectMetric.findMany({
        where: { projectId },
      });
    } catch (error) {
      this.logger.error('Error fetching project metrics', error);
      throw error;
    }
  }

  async createMetric(data: CreateProjectMetricDto) {
    try {
      const existingProject = await this.prisma.project.findUnique({
        where: { id: data.projectId },
      });

      if (!existingProject) {
        this.logger.error('Existing project not found', data);
        throw new NotFoundException('Existing project not found');
      }

      const createdMetric = await this.prisma.projectMetric.create({
        data: {
          label: data.label,
          status: data.status,
          projectId: data.projectId,
          prefix: data.prefix,
          value: data.value,
          suffix: data.suffix,
          reportingPeriod: data.reportingPeriod,
          description: data.description,
          baseline: data.baseline,
        },
      });

      return {
        message: 'Project metric created successfully',
        metric: createdMetric,
        metrics: await this.getProjectMetrics(data.projectId),
      };
    } catch (error) {
      this.logger.error('Error creating project metric', error);
      throw error;
    }
  }
}
