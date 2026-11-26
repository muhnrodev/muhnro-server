import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  AddWorkToProjectDto,
  CreateProjectDto,
  CreateProjectMetricDto,
  ProjectCreateDto,
} from './project.dto';
import { GeneratorService } from 'src/common/generator/generator.service';
import { ProjectMetricService } from './services/project-metric.service';

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: GeneratorService,
    private readonly metricService: ProjectMetricService,
  ) {}

  async getAllProjects() {
    try {
      const projects = await this.prisma.project.findMany({
        include: {
          metrics: true,
          work: {
            include: {
              work: true,
            },
          },
        },
      });

      return projects;
    } catch (error) {
      this.logger.error('Error fetching projects', error);
      throw error;
    }
  }

  async getAllProjectsForClient() {}

  async getProjectById(projectId: string) {
    try {
      const project = await this.prisma.project.findUnique({
        where: { id: projectId },
        include: {
          metrics: true,
          work: {
            include: {
              work: true,
            },
          },
        },
      });

      if (!project) {
        this.logger.error('Project not found');
        throw new NotFoundException('Project not found');
      }

      return { project };
    } catch (error) {
      this.logger.error('Error fetching project by ID', error);
      throw error;
    }
  }

  async getProjectByCode(code: string) {
    try {
      const project = await this.prisma.project.findUnique({
        where: { code },
        include: {
          metrics: true,
        },
      });

      if (!project) {
        this.logger.error('Project not found');
        throw new NotFoundException('Project not found');
      }

      return project;
    } catch (error) {
      this.logger.error('Error fetching project by ID', error);
      throw error;
    }
  }

  async createProject(data: ProjectCreateDto) {
    try {
      const slug = await this.generator.generateProjectSlug(data.title);

      const project = await this.prisma.project.create({
        data: {
          title: data.title,
          slug,
          code: data.code,
          clientId: data.clientId,
        },
      });

      return {
        message: 'Project created successfully',
        project,
      };
    } catch (error) {
      this.logger.error('Error creating project');
      throw error;
    }
  }

  async updateProject(data: CreateProjectDto) {}

  async deleteProject(projectId: string) {
    try {
      const existingProject = await this.prisma.project.findUnique({
        where: { id: projectId },
      });

      if (!existingProject) {
        this.logger.warn(`Project with ID "${projectId}" not found`);
        throw new Error('Project not found');
      }

      await this.prisma.project.update({
        where: { id: projectId },
        data: { isDeleted: true, deletedAt: new Date() },
      });

      return {
        message: 'Project deleted successfully',
        projects: await this.getAllProjects(),
      };
    } catch (error) {
      this.logger.error('Error deleting project', error);
      throw error;
    }
  }

  async createProjectMetric(data: CreateProjectMetricDto) {
    return await this.metricService.createMetric(data);
  }

  async addWorkToProject(data: AddWorkToProjectDto) {
    try {
      const existing = await this.getProjectById(data.projectId);

      if (!existing) {
        this.logger.error('Project not found', data);
        throw new NotFoundException('Project not found');
      }

      await this.prisma.projectWork.createMany({
        data: data.selectedWork.map((work) => ({
          projectId: data.projectId,
          workId: work,
        })),
      });

      const projectWork = await this.prisma.projectWork.findMany({
        where: {
          projectId: data.projectId,
        },
        include: {
          work: true,
        },
      });

      return {
        message: 'Work added successfully',
        work: projectWork,
      };
    } catch (error) {
      this.logger.error('Error adding work to project', data);
      throw error;
    }
  }
}
