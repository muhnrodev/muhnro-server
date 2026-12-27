import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { SignInMethod } from 'src/generated/prisma/enums';
import {
  setVerificationCookie,
  clearVerificationCookie,
  setAuthCookies,
} from '../auth.cookies';
import { AuthService } from '../auth.service';
import { RegisterDto, VerifyEmailDto } from '../dto/registration.dto';
import { getRequestContext } from '../request-context';
import { RegistrationService } from '../services/registration.service';

@Controller('auth/register')
@Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
@UseGuards(ThrottlerGuard)
export class RegistrationController {
  constructor(
    private readonly registrationService: RegistrationService,
    private readonly authService: AuthService,
  ) {}

  @Post()
  async register(
    @Body() body: RegisterDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { email, token, expiresAt } = await this.registrationService.register(
      body,
      getRequestContext(req),
    );
    setVerificationCookie(res, token, expiresAt);

    return { success: true, email };
  }

  @HttpCode(HttpStatus.OK)
  @Post('resend')
  async resendCode(@Request() req) {
    await this.registrationService.resendCode(
      req.cookies?.verify_token,
      getRequestContext(req),
    );

    return { success: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('verify')
  async verify(
    @Body() body: VerifyEmailDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const context = getRequestContext(req);
    const userId = await this.registrationService.verify(
      req.cookies?.verify_token,
      body.code,
      context,
    );
    const { user, ...tokens } = await this.authService.login(
      userId,
      SignInMethod.PASSWORD,
      context,
    );

    clearVerificationCookie(res);
    setAuthCookies(res, tokens);

    return { success: true, user };
  }
}
