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
import { ServiceLineService } from './service-line.service';
import {
  CreateServiceLineDto,
  ReorderServicesDto,
  UpdateServiceLineDto,
} from './service-line.dto';

@Controller('services')
export class ServiceLineController {
  constructor(private readonly services: ServiceLineService) {}

  @Get()
  getPublishedServices() {
    return this.services.getPublishedServices();
  }

  @Get('slug/:slug')
  getPublishedService(@Param('slug') slug: string) {
    return this.services.getPublishedServiceBySlug(slug);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard)
  getAllServices() {
    return this.services.getAllServices();
  }

  @Get('admin/:id')
  @UseGuards(JwtAuthGuard)
  getService(@Param('id') id: string) {
    return this.services.getServiceById(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  createService(@Body() data: CreateServiceLineDto) {
    return this.services.createService(data);
  }

  @Put('order')
  @UseGuards(JwtAuthGuard)
  reorderServices(@Body() data: ReorderServicesDto) {
    return this.services.reorderServices(data);
  }

  @Put()
  @UseGuards(JwtAuthGuard)
  updateService(@Body() data: UpdateServiceLineDto) {
    return this.services.updateService(data);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  deleteService(@Param('id') id: string) {
    return this.services.deleteService(id);
  }
}
