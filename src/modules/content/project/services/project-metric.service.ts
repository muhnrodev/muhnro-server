import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CreateProjectMetricDto, UpdateProjectMetricDto } from '../project.dto';
import { PrismaService } from 'src/prisma/prisma.service';

@Injectable()
export class ProjectMetricService {
  private readonly logger = new Logger(ProjectMetricService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getProjectMetrics(projectId: string) {
    try {
      return await this.prisma.projectMetric.findMany({
        where: { projectId },
        orderBy: { order: 'asc' },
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

      const order = await this.prisma.projectMetric.count({
        where: { projectId: data.projectId },
      });

      const createdMetric = await this.prisma.projectMetric.create({
        data: {
          label: data.label,
          status: data.status,
          projectId: data.projectId,
          prefix: data.prefix,
          value: data.value ?? null,
          suffix: data.suffix,
          reportingPeriod: data.reportingPeriod,
          description: data.description,
          baseline: data.baseline,
          order,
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

  async updateMetric(data: UpdateProjectMetricDto) {
    try {
      const existing = await this.prisma.projectMetric.findUnique({
        where: { id: data.id },
      });

      if (!existing) throw new NotFoundException('Metric not found');

      const metric = await this.prisma.projectMetric.update({
        where: { id: data.id },
        data: {
          label: data.label,
          status: data.status,
          prefix: data.prefix,
          value: data.value ?? null,
          suffix: data.suffix,
          reportingPeriod: data.reportingPeriod,
          description: data.description,
          baseline: data.baseline,
        },
      });

      return {
        message: 'Project metric updated successfully',
        metric,
        metrics: await this.getProjectMetrics(existing.projectId),
      };
    } catch (error) {
      this.logger.error('Error updating project metric', error);
      throw error;
    }
  }

  async deleteMetric(id: string) {
    try {
      const existing = await this.prisma.projectMetric.findUnique({
        where: { id },
      });

      if (!existing) throw new NotFoundException('Metric not found');

      await this.prisma.projectMetric.delete({ where: { id } });

      return {
        message: 'Project metric deleted successfully',
        metrics: await this.getProjectMetrics(existing.projectId),
      };
    } catch (error) {
      this.logger.error('Error deleting project metric', error);
      throw error;
    }
  }
}
