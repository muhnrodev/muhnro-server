import {
  Controller,
  Get,
  Post,
  UseGuards,
  Request,
  HttpStatus,
  HttpCode,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { SignInMethod } from '../../generated/prisma/enums.js';
import { GoogleAuthGuard } from './guards/google-auth.guard.js';
import { LocalAuthGuard } from './guards/local-auth.guard.js';
import { AuthService } from './auth.service.js';
import { RefreshAuthGuard } from './guards/refresh-auth.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { getRequestContext } from './request-context.js';
import {
  setAuthCookies,
  clearAuthCookies,
  setAccessCookie,
} from './auth.cookies.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @HttpCode(HttpStatus.OK)
  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, LocalAuthGuard)
  async login(@Request() req, @Res({ passthrough: true }) res: Response) {
    const { id, accessToken, refreshToken, expiresAt, user } =
      await this.authService.login(
        req.user.id,
        SignInMethod.PASSWORD,
        getRequestContext(req),
      );

    setAuthCookies(res, { accessToken, refreshToken, expiresAt });

    return { id, accessToken, refreshToken, user, success: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('logout')
  @UseGuards(JwtAuthGuard)
  async logout(@Request() req, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(
      req.user.id,
      req.user.sessionId,
      getRequestContext(req),
    );
    clearAuthCookies(res);

    return { success: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  @UseGuards(RefreshAuthGuard)
  async refreshToken(
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { accessToken, expiresAt } = await this.authService.refreshToken(
      req.user.sessionId,
      req.user.refreshToken,
      getRequestContext(req),
    );
    setAccessCookie(res, accessToken, expiresAt);

    return { accessToken };
  }

  @Get('google/login')
  @UseGuards(GoogleAuthGuard)
  async googleLogin() {}

  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(@Request() req, @Res() res: Response) {
    const tokens = await this.authService.login(
      req.user.id,
      SignInMethod.GOOGLE,
      getRequestContext(req),
    );
    setAuthCookies(res, tokens);

    res.redirect(process.env.FRONTEND_URL || 'http://localhost:3000');
  }
}
