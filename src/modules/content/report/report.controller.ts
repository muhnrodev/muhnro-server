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
import { JwtAuthGuard } from 'src/modules/auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from 'src/modules/auth/guards/optional-jwt-auth.guard';
import { Roles } from 'src/modules/auth/decorator/role.decorator';
import type { ArticleViewer } from '../article/article.access';
import { ReportService } from './report.service';
import { CreateReportDto, UpdateReportDto } from './report.dto';

type AuthedRequest = { user: { id: string; role: string } };

@Controller('report')
export class ReportController {
  constructor(private readonly reports: ReportService) {}

  @Get('published')
  getPublishedReports() {
    return this.reports.getPublishedReports();
  }

  @Get('slug/:slug')
  @UseGuards(OptionalJwtAuthGuard)
  getPublishedReport(
    @Param('slug') slug: string,
    @Request() req: { user: ArticleViewer },
  ) {
    return this.reports.getPublishedReportBySlug(slug, req.user);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  getReports(@Request() req: AuthedRequest) {
    const { role, id } = req.user;
    return this.reports.getReports(id, role);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  getReport(@Param('id') id: string) {
    return this.reports.getReportById(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  createReport(@Body() data: CreateReportDto, @Request() req: AuthedRequest) {
    return this.reports.createReport(data, req.user.id);
  }

  @Put()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  updateReport(@Body() data: UpdateReportDto) {
    return this.reports.updateReport(data);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  deleteReport(@Param('id') id: string) {
    return this.reports.deleteReport(id);
  }
}
