import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/modules/auth/guards/jwt-auth.guard';
import { WorkService } from './work.service';
import {
  CreateWorkCategoryDto,
  CreateWorkDto,
  UpdateWorkCategoryDto,
  UpdateWorkDto,
} from './work.dto';

@Controller('work')
@UseGuards(JwtAuthGuard)
export class WorkController {
  constructor(private readonly workService: WorkService) {}

  @Get()
  async getWork() {
    return this.workService.getWorkAndCategories();
  }

  @Post('category')
  async createWorkCategory(@Body() data: CreateWorkCategoryDto) {
    return this.workService.createWorkCategory(data);
  }

  @Put('category')
  async updateWorkCategory(@Body() data: UpdateWorkCategoryDto) {
    return this.workService.updateWorkCategory(data);
  }

  @Delete('category/:id')
  async deleteWorkCategory(@Param('id') id: string) {
    return this.workService.deleteWorkCategory(id);
  }

  @Post()
  async createWork(@Body() data: CreateWorkDto) {
    return this.workService.createWork(data);
  }

  @Put()
  async updateWork(@Body() data: UpdateWorkDto) {
    return this.workService.updateWork(data);
  }

  @Delete(':id')
  async deleteWork(@Param('id') id: string) {
    return this.workService.deleteWork(id);
  }
}
