import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { DataDeletionService } from './data-deletion.service.js';
import { DeleteDataDto } from './dto/data-deletion.dto.js';

@Controller('user/data-deletion')
@Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
@UseGuards(ThrottlerGuard, JwtAuthGuard)
export class DataDeletionController {
  constructor(private readonly dataDeletionService: DataDeletionService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async deleteData(@Body() body: DeleteDataDto, @Request() req) {
    await this.dataDeletionService.deleteData(
      req.user.id,
      body.currentPassword,
    );
    return { success: true };
  }
}
