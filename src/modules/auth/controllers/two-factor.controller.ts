import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { getRequestContext } from '../request-context.js';
import { TwoFactorService } from '../services/two-factor.service.js';
import {
  TwoFactorCodeDto,
  ConfirmPasswordDto,
  StartSetupDto,
} from '../dto/two-factor.dto.js';

@Controller('auth/two-factor')
@Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
@UseGuards(ThrottlerGuard, JwtAuthGuard)
export class TwoFactorController {
  constructor(private readonly twoFactorService: TwoFactorService) {}

  @Get()
  async getStatus(@Request() req) {
    return this.twoFactorService.getStatus(req.user.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('setup')
  async startSetup(@Body() body: StartSetupDto, @Request() req) {
    return this.twoFactorService.startSetup(req.user.id, body.currentPassword);
  }

  @HttpCode(HttpStatus.OK)
  @Post('verify')
  async confirmSetup(@Body() body: TwoFactorCodeDto, @Request() req) {
    return this.twoFactorService.confirmSetup(
      req.user.id,
      body.code,
      getRequestContext(req),
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('recovery-codes')
  async replaceRecoveryCodes(@Body() body: ConfirmPasswordDto, @Request() req) {
    return this.twoFactorService.replaceRecoveryCodes(
      req.user.id,
      body.currentPassword,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('disable')
  async disable(@Body() body: ConfirmPasswordDto, @Request() req) {
    await this.twoFactorService.disable(
      req.user.id,
      body.currentPassword,
      getRequestContext(req),
    );
    return { success: true };
  }
}
