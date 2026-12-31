import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard } from '@nestjs/passport';
import { randomUUID } from 'node:crypto';
import { setGoogleCookie } from '../auth.cookies.js';

const TOKEN_PURPOSE = 'google';
const TOKEN_LIFETIME_MS = 10 * 60 * 1000;

type GoogleToken = { purpose: string; state: string; connectTo?: string };

@Injectable()
export class GoogleStartGuard extends AuthGuard('google') {
  constructor(private readonly jwtService: JwtService) {
    super();
  }

  getAuthenticateOptions(context: ExecutionContext) {
    const http = context.switchToHttp();
    const state = randomUUID();
    const token = this.jwtService.sign(
      {
        purpose: TOKEN_PURPOSE,
        state,
        connectTo: http.getRequest().user?.id,
      } satisfies GoogleToken,
      { expiresIn: TOKEN_LIFETIME_MS / 1000 },
    );
    setGoogleCookie(
      http.getResponse(),
      token,
      new Date(Date.now() + TOKEN_LIFETIME_MS),
    );

    return { state };
  }
}

@Injectable()
export class GoogleCallbackGuard extends AuthGuard('google') {
  constructor(private readonly jwtService: JwtService) {
    super();
  }

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest();
    const payload = await this.jwtService
      .verifyAsync<GoogleToken>(request.cookies?.google_token ?? '')
      .catch(() => null);

    request.googleConnectTo = payload?.connectTo;
    if (
      payload?.purpose !== TOKEN_PURPOSE ||
      payload.state !== request.query.state
    ) {
      throw new UnauthorizedException({
        statusCode: 401,
        code: 'GOOGLE_EXPIRED',
        message: 'That took too long. Try again',
      });
    }

    return (await super.canActivate(context)) as boolean;
  }
}
