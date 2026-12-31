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
import { ChangeEmailDto } from '../dto/email-change.dto.js';
import { VerifyEmailDto } from '../dto/registration.dto.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { getRequestContext } from '../request-context.js';
import { EmailChangeService } from '../services/email-change.service.js';

@Controller('user/email')
@Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
@UseGuards(ThrottlerGuard, JwtAuthGuard)
export class EmailChangeController {
  constructor(private readonly emailChangeService: EmailChangeService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async requestChange(@Body() body: ChangeEmailDto, @Request() req) {
    await this.emailChangeService.request(req.user.id, body);
    return { success: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('resend')
  async resendCode(@Request() req) {
    await this.emailChangeService.resend(req.user.id);
    return { success: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('verify')
  async confirmChange(@Body() body: VerifyEmailDto, @Request() req) {
    return this.emailChangeService.confirm(
      req.user.id,
      body.code,
      getRequestContext(req),
    );
  }
}
