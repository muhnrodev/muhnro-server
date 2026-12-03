import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { ProjectService } from './project.service';
import {
  AddWorkToProjectDto,
  CreateProjectMetricDto,
  CreateProjectNoteDto,
  ProjectCreateDto,
  UpdateProjectDto,
  UpdateProjectMetricDto,
} from './project.dto';
import { JwtAuthGuard } from 'src/modules/auth/guards/jwt-auth.guard';

@Controller('projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  async getAllProjects() {
    return this.projectService.getAllProjects();
  }

  @Get('id/:id')
  @UseGuards(JwtAuthGuard)
  async getProjectById(@Param('id') projectId: string) {
    return this.projectService.getProjectById(projectId);
  }

  @Get('code/:code')
  @UseGuards(JwtAuthGuard)
  async getProjectByCode(@Param('code') code: string) {
    const project = await this.projectService.getProjectByCode(code);
    return project;
  }

  @Get('client')
  async getAllProjectsForClient() {
    return this.projectService.getAllProjectsForClient();
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  async createProject(@Body() data: ProjectCreateDto) {
    return this.projectService.createProject(data);
  }

  @Put()
  @UseGuards(JwtAuthGuard)
  async updateProject(@Body() data: UpdateProjectDto) {
    return this.projectService.updateProject(data);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteProject(@Param('id') projectId: string) {
    return this.projectService.deleteProject(projectId);
  }

  @Post('metric')
  @UseGuards(JwtAuthGuard)
  async createMetric(@Body() data: CreateProjectMetricDto) {
    return this.projectService.createProjectMetric(data);
  }

  @Put('metric')
  @UseGuards(JwtAuthGuard)
  async updateMetric(@Body() data: UpdateProjectMetricDto) {
    return this.projectService.updateProjectMetric(data);
  }

  @Delete('metric/:id')
  @UseGuards(JwtAuthGuard)
  async deleteMetric(@Param('id') id: string) {
    return this.projectService.deleteProjectMetric(id);
  }

  @Post('work')
  @UseGuards(JwtAuthGuard)
  async addWorkToProject(@Body() data: AddWorkToProjectDto) {
    return this.projectService.addWorkToProject(data);
  }

  @Delete(':projectId/work/:workId')
  @UseGuards(JwtAuthGuard)
  async removeWorkFromProject(
    @Param('projectId') projectId: string,
    @Param('workId') workId: string,
  ) {
    return this.projectService.removeWorkFromProject(projectId, workId);
  }

  @Post('note')
  @UseGuards(JwtAuthGuard)
  async createNote(@Body() data: CreateProjectNoteDto, @Request() req) {
    return this.projectService.createProjectNote(data, req.user.id);
  }

  @Delete('note/:id')
  @UseGuards(JwtAuthGuard)
  async deleteNote(@Param('id') id: string) {
    return this.projectService.deleteProjectNote(id);
  }
}
