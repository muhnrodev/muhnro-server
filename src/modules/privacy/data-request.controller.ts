import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request as HttpRequest, Response } from 'express';
import type { DataRequest } from '../../generated/prisma/client.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { DataRequestService } from './data-request.service.js';
import { CreateDataRequestDto } from './dto/data-request.dto.js';

@Controller('user/data-request')
@UseGuards(JwtAuthGuard)
export class DataRequestController {
  constructor(private readonly dataRequestService: DataRequestService) {}

  @Get()
  async getCurrent(@Request() req) {
    const request = await this.dataRequestService.getCurrent(req.user.id);
    return { request: request && this.shape(request, req) };
  }

  @HttpCode(HttpStatus.OK)
  @Post()
  async create(@Body() body: CreateDataRequestDto, @Request() req) {
    const request = await this.dataRequestService.create(
      req.user.id,
      body.sections,
    );
    return { request: this.shape(request, req) };
  }

  @Delete()
  async cancel(@Request() req) {
    await this.dataRequestService.cancel(req.user.id);
    return { success: true };
  }

  @Get('download')
  async download(@Request() req, @Res() res: Response) {
    const data = await this.dataRequestService.download(req.user.id);

    res
      .attachment('muhnro-data.json')
      .set('Cache-Control', 'no-store')
      .send(JSON.stringify(data, null, 2));
  }

  private shape(request: DataRequest, req: HttpRequest) {
    return {
      id: request.id,
      status: request.status,
      requestedAt: request.requestedAt,
      availableUntil: request.availableUntil,
      downloadUrl:
        request.status === 'READY'
          ? `${req.protocol}://${req.get('host')}/api/v1/user/data-request/download`
          : null,
    };
  }
}
