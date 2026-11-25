import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateProjectDto, ProjectCreateDto } from './project.dto';
import { GeneratorService } from 'src/common/generator/generator.service';

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: GeneratorService,
  ) {}

  async getAllProjects() {
    try {
      const projects = await this.prisma.project.findMany({
        include: {},
      });

      return projects;
    } catch (error) {
      this.logger.error('Error fetching projects', error);
      throw error;
    }
  }

  async getAllProjectsForClient() {}

  async getProjectById(projectId: string) {}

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
}
