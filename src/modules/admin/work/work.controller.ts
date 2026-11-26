import { Body, Controller, Post } from '@nestjs/common';
import { WorkService } from './work.service';
import { CreateWorkCategoryDto, CreateWorkDto } from './work.dto';

@Controller('work')
export class WorkController {
  constructor(private readonly workService: WorkService) {}

  @Post()
  async createWork(@Body() data: CreateWorkDto) {
    return await this.workService.createWork(data);
  }

  @Post('/category')
  async createWorkCategory(@Body() data: CreateWorkCategoryDto) {
    return await this.workService.createWorkCategory(data);
  }
}
