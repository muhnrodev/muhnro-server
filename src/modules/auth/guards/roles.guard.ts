import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ROLES_KEY } from '../decorator/role.decorator.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly jwt = new JwtService({
    secret: process.env.JWT_SECRET || 'defaultSecret',
  });

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  private async roleFromToken(request: any): Promise<string | null> {
    const token = request?.cookies?.access_token;
    if (!token) return null;

    try {
      const payload = await this.jwt.verifyAsync<{
        sub: string;
        sessionId?: string;
      }>(token);
      if (!payload?.sessionId) return null;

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
        return null;
      }

      return session.user.role;
    } catch {
      return null;
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) return true;

    const request = context.switchToHttp().getRequest();
    const role =
      request?.user?.role ??
      request?.context?.user?.role ??
      (await this.roleFromToken(request));

    return role !== null && requiredRoles.includes(role);
  }
}
