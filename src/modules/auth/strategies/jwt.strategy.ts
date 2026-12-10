import type { ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import jwtConfig from '../config/jwt.config.js';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(jwtConfig.KEY) private config: ConfigType<typeof jwtConfig>,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([JwtStrategy.cookieExtractor]),
      secretOrKey: config.secret as string,
      ignoreExpiration: false,
    });
  }

  async validate(payload: any) {
    if (!payload?.sessionId) throw new UnauthorizedException('Invalid session');

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sessionId },
      select: {
        userId: true,
        expiresAt: true,
        user: {
          select: {
            role: true,
            isActive: true,
            isLocked: true,
            deletedAt: true,
          },
        },
      },
    });

    if (
      !session ||
      session.userId !== payload.sub ||
      session.expiresAt < new Date() ||
      !session.user.isActive ||
      session.user.isLocked ||
      session.user.deletedAt
    ) {
      throw new UnauthorizedException('Invalid session');
    }

    return {
      id: payload.sub,
      role: session.user.role,
      sessionId: payload.sessionId,
    };
  }

  static cookieExtractor = (req: any): string | null => {
    return req?.cookies?.access_token || null;
  };
}
