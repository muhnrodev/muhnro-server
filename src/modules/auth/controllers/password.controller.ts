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
import {
  ForgotPasswordDto,
  ResetLinkDto,
  SetNewPasswordDto,
} from '../dto/password.dto';
import { getRequestContext } from '../request-context';
import { PasswordResetService } from '../services/password-reset.service';

@Controller('auth/password')
@Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
@UseGuards(ThrottlerGuard)
export class PasswordController {
  constructor(private readonly passwordResetService: PasswordResetService) {}

  @HttpCode(HttpStatus.OK)
  @Post('forgot')
  forgotPassword(@Body() body: ForgotPasswordDto, @Request() req) {
    this.passwordResetService.request(body.email, getRequestContext(req));
    return { success: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('reset/check')
  async checkLink(@Body() body: ResetLinkDto) {
    await this.passwordResetService.check(body.token);
    return { success: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('reset')
  async resetPassword(@Body() body: SetNewPasswordDto, @Request() req) {
    await this.passwordResetService.complete(
      body.token,
      body.password,
      getRequestContext(req),
    );
    return { success: true };
  }
}
