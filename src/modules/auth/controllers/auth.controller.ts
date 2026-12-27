import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  UseGuards,
  Request,
  HttpStatus,
  HttpCode,
  Res,
  UseFilters,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { SignInMethod } from 'src/generated/prisma/enums';
import {
  setVerificationCookie,
  setAuthCookies,
  clearAuthCookies,
  clearGoogleCookie,
  clearPasskeyCookie,
  clearTwoFactorCookie,
  setAccessCookie,
  setPasskeyCookie,
  setReactivationCookie,
  setTrustedDeviceCookie,
  setTwoFactorCookie,
} from '../auth.cookies';
import { AuthService } from '../auth.service';
import { PasskeySignInDto } from '../dto/passkey.dto';
import { RecoveryCodeDto, SignInCodeDto } from '../dto/two-factor.dto';
import { GoogleErrorFilter } from '../google-error.filter';
import {
  GoogleCallbackGuard,
  GoogleStartGuard,
} from '../guards/google-auth.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { LocalAuthGuard } from '../guards/local-auth.guard';
import { RefreshAuthGuard } from '../guards/refresh-auth.guard';
import { getRequestContext } from '../request-context';
import { PasskeyService } from '../services/passkey.service';
import { SignInService, type SignInResult } from '../services/sign-in.service';

const SIGN_IN_LIMIT = { default: { limit: 10, ttl: 60 * 1000 } };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly signInService: SignInService,
    private readonly passkeyService: PasskeyService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('login')
  @Throttle(SIGN_IN_LIMIT)
  @UseGuards(ThrottlerGuard, LocalAuthGuard)
  async login(@Request() req, @Res({ passthrough: true }) res: Response) {
    const result = await this.signInService.start(
      req.user.id,
      SignInMethod.PASSWORD,
      req.cookies?.trusted_device,
      getRequestContext(req),
    );
    return this.respond(res, result);
  }

  @HttpCode(HttpStatus.OK)
  @Post('login/two-factor')
  @Throttle(SIGN_IN_LIMIT)
  @UseGuards(ThrottlerGuard)
  async loginWithCode(
    @Body() body: SignInCodeDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { result, trustedDevice } = await this.signInService.finishWithCode(
      req.cookies?.two_factor_token,
      body.code,
      body.trustDevice ?? false,
      getRequestContext(req),
    );
    clearTwoFactorCookie(res);
    if (trustedDevice) {
      setTrustedDeviceCookie(res, trustedDevice.token, trustedDevice.expiresAt);
    }
    return this.respond(res, result);
  }

  @HttpCode(HttpStatus.OK)
  @Post('login/recovery-code')
  @Throttle(SIGN_IN_LIMIT)
  @UseGuards(ThrottlerGuard)
  async loginWithRecoveryCode(
    @Body() body: RecoveryCodeDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.signInService.finishWithRecoveryCode(
      req.cookies?.two_factor_token,
      body.code,
      getRequestContext(req),
    );
    clearTwoFactorCookie(res);
    return this.respond(res, result);
  }

  @HttpCode(HttpStatus.OK)
  @Post('login/passkey/options')
  @Throttle(SIGN_IN_LIMIT)
  @UseGuards(ThrottlerGuard)
  async createPasskeyOptions(@Res({ passthrough: true }) res: Response) {
    const { options, token, expiresAt } =
      await this.passkeyService.createSignInOptions();
    setPasskeyCookie(res, token, expiresAt);

    return options;
  }

  @HttpCode(HttpStatus.OK)
  @Post('login/passkey')
  @Throttle(SIGN_IN_LIMIT)
  @UseGuards(ThrottlerGuard)
  async loginWithPasskey(
    @Body() body: PasskeySignInDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.signInService.finishWithPasskey(
      req.cookies?.passkey_token,
      body.credential,
      getRequestContext(req),
    );
    clearPasskeyCookie(res);
    return this.respond(res, result);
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
  @UseGuards(GoogleStartGuard)
  async googleLogin() {}

  @Get('google/connect')
  @UseGuards(JwtAuthGuard, GoogleStartGuard)
  async googleConnect() {}

  @Get('google/callback')
  @UseFilters(GoogleErrorFilter)
  @UseGuards(GoogleCallbackGuard)
  async googleCallback(@Request() req, @Res() res: Response) {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    clearGoogleCookie(res);

    if (req.googleConnectTo) {
      return res.redirect(`${frontendUrl}/app/services/google`);
    }

    const result = await this.signInService.start(
      req.user.id,
      SignInMethod.GOOGLE,
      req.cookies?.trusted_device,
      getRequestContext(req),
    );
    const paths = {
      TWO_FACTOR: '/login/two-factor',
      REACTIVATE: '/reactivate',
      VERIFY_EMAIL: '/register/verify',
      DONE: '',
    };

    this.setCookies(res, result);
    res.redirect(`${frontendUrl}${paths[result.next]}`);
  }

  private setCookies(res: Response, result: SignInResult) {
    switch (result.next) {
      case 'TWO_FACTOR':
        return setTwoFactorCookie(res, result.token, result.expiresAt);
      case 'REACTIVATE':
        return setReactivationCookie(res, result.token, result.expiresAt);
      case 'VERIFY_EMAIL':
        return setVerificationCookie(res, result.token, result.expiresAt);
      case 'DONE':
        return setAuthCookies(res, result.session);
    }
  }

  private respond(res: Response, result: SignInResult) {
    this.setCookies(res, result);

    switch (result.next) {
      case 'TWO_FACTOR':
        return { success: false, twoFactorRequired: true };
      case 'REACTIVATE':
        throw new ForbiddenException({
          statusCode: HttpStatus.FORBIDDEN,
          code: 'REACTIVATE_ACCOUNT',
          message: 'Reactivate your account to continue',
        });
      case 'VERIFY_EMAIL':
        throw new ForbiddenException({
          statusCode: HttpStatus.FORBIDDEN,
          code: 'EMAIL_NOT_VERIFIED',
          message: 'Verify your e-mail to continue',
          email: result.email,
        });
      case 'DONE': {
        const { id, accessToken, refreshToken, user } = result.session;
        return { id, accessToken, refreshToken, user, success: true };
      }
    }
  }
}
