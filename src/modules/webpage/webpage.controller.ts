import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Delete,
  NotFoundException,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { WebpageService } from './webpage.service.js';
import {
  CreateWebpageComponentDto,
  CreateWebpageDto,
  EnsureTemplateDto,
  SavePageBlocksDto,
  UpdateWebpageDto,
} from './webpage.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Roles } from '../auth/decorator/role.decorator.js';
import { EntryService } from '../entry/entry.service.js';

@Controller('webpage')
@UseGuards(JwtAuthGuard)
export class WebpageController {
  constructor(
    private readonly webpageService: WebpageService,
    private readonly entryService: EntryService,
  ) {}

  @Get()
  async getAllWebpages() {
    return this.webpageService.getAllWebpages();
  }

  @Post('template')
  async ensureTemplate(@Body() data: EnsureTemplateDto, @Request() req) {
    return this.webpageService.ensureTemplate(data, req.user.id);
  }

  @Get('entries/:type')
  async listEntries(@Param('type') type: string, @Query('q') q?: string) {
    return this.entryService.list(this.entryService.parseType(type), q ?? '');
  }

  @Get('entries/:type/:slug')
  @Roles('EDITOR', 'ADMIN')
  async getEntry(@Param('type') type: string, @Param('slug') slug: string) {
    const entry = await this.entryService.get(
      this.entryService.parseType(type),
      slug,
      { publishedOnly: false },
    );
    if (!entry) throw new NotFoundException('Not found');
    return entry;
  }

  @Get('id/:id')
  async getWebpageById(@Param('id') id: string) {
    return this.webpageService.getWebpageById(id);
  }

  @Post()
  async createWebpage(@Body() data: CreateWebpageDto, @Request() req) {
    const createdBy = req.user.id;
    return this.webpageService.createWebpage(data, createdBy);
  }

  @Put()
  async updateWebpage(@Body() data: UpdateWebpageDto, @Request() req) {
    const updatedBy = req.user.id;
    return this.webpageService.updateWebpage(data, updatedBy);
  }

  @Delete(':id')
  async deleteWebpage(@Param('id') id: string) {
    return this.webpageService.deleteWebpage(id);
  }

  @Get(':id/blocks')
  async getBlocks(@Param('id') id: string) {
    return this.webpageService.getBlocks(id);
  }

  @Put(':id/blocks')
  async saveBlocks(
    @Param('id') id: string,
    @Body() data: SavePageBlocksDto,
    @Request() req,
  ) {
    return this.webpageService.saveBlocks(id, data, req.user.id);
  }

  @Post('component')
  async createWebpageComponent(@Body() data: CreateWebpageComponentDto) {
    return this.webpageService.createWebpageComponent(data);
  }
}
