import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { WebsiteService } from './website.service.js';
import { Roles } from '../auth/decorator/role.decorator.js';
import {
  CreateWebsiteDto,
  UpdateWebsiteDto,
} from './dto/create-website.dto.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';

@Controller('website')
export class WebsiteController {
  constructor(private readonly websiteService: WebsiteService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  async getAllWebsites() {
    return this.websiteService.getAllWebsites();
  }

  @Get('/id/:id')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  async getWebsiteById(@Param('id') id: string) {
    return this.websiteService.getWebsiteById(id);
  }

  @Get('/content/:id')
  async getWebsiteContentById(@Param('id') id: string) {
    return this.websiteService.getWebsiteContentById(id);
  }

  @Get(':websiteId/pages')
  async getPublishedPages(@Param('websiteId') websiteId: string) {
    return this.websiteService.getPublishedPages(websiteId);
  }

  @Get(':websiteId/pages/:slug')
  async getPublishedPage(
    @Param('websiteId') websiteId: string,
    @Param('slug') slug: string,
  ) {
    return this.websiteService.getPublishedPage(websiteId, slug);
  }

  @Get(':websiteId/feed')
  async getFeed(@Query() query: Record<string, unknown>) {
    return this.websiteService.getFeed(query);
  }

  @Get(':websiteId/entries/:type')
  async getEntrySlugs(
    @Param('websiteId') websiteId: string,
    @Param('type') type: string,
  ) {
    return this.websiteService.getEntrySlugs(websiteId, type);
  }

  @Get(':websiteId/entries/:type/:slug')
  @UseGuards(OptionalJwtAuthGuard)
  async getEntryPage(
    @Param('websiteId') websiteId: string,
    @Param('type') type: string,
    @Param('slug') slug: string,
    @Request() req,
  ) {
    return this.websiteService.getEntryPage(websiteId, type, slug, req.user);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  async createWebsite(@Request() req, @Body() data: CreateWebsiteDto) {
    return this.websiteService.createWebsite(data, req.user.id);
  }

  @Put()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  async updateWebsite(@Request() req, @Body() data: UpdateWebsiteDto) {
    return this.websiteService.updateWebsite(data, req.user.id);
  }
}
