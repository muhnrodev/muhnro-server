import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  UseGuards,
  Request,
  HttpStatus,
  HttpCode,
  Res,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { SignInMethod } from 'src/generated/prisma/enums';
import {
  setVerificationCookie,
  setAuthCookies,
  clearAuthCookies,
  setAccessCookie,
  setReactivationCookie,
} from '../auth.cookies';
import { AuthService } from '../auth.service';
import { GoogleAuthGuard } from '../guards/google-auth.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { LocalAuthGuard } from '../guards/local-auth.guard';
import { RefreshAuthGuard } from '../guards/refresh-auth.guard';
import { getRequestContext } from '../request-context';
import { AccountStatusService } from '../services/account-status.service';
import { RegistrationService } from '../services/registration.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly registrationService: RegistrationService,
    private readonly accountStatusService: AccountStatusService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, LocalAuthGuard)
  async login(@Request() req, @Res({ passthrough: true }) res: Response) {
    const context = getRequestContext(req);

    if (req.user.needsReactivation) {
      const { token, expiresAt } =
        this.accountStatusService.createReactivationToken(
          req.user.id,
          SignInMethod.PASSWORD,
        );
      setReactivationCookie(res, token, expiresAt);

      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        code: 'REACTIVATE_ACCOUNT',
        message: 'Reactivate your account to continue',
      });
    }

    if (req.user.needsVerification) {
      const { email, token, expiresAt } =
        await this.registrationService.startVerification(req.user.id, context);
      setVerificationCookie(res, token, expiresAt);

      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Verify your e-mail to continue',
        email,
      });
    }

    const { id, accessToken, refreshToken, expiresAt, user } =
      await this.authService.login(req.user.id, SignInMethod.PASSWORD, context);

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
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

    if (this.authService.canReactivate(req.user)) {
      const { token, expiresAt } =
        this.accountStatusService.createReactivationToken(
          req.user.id,
          SignInMethod.GOOGLE,
        );
      setReactivationCookie(res, token, expiresAt);
      return res.redirect(`${frontendUrl}/reactivate`);
    }

    const tokens = await this.authService.login(
      req.user.id,
      SignInMethod.GOOGLE,
      getRequestContext(req),
    );
    setAuthCookies(res, tokens);

    res.redirect(frontendUrl);
  }
}
