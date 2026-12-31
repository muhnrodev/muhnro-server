import {
  BadRequestException,
  ForbiddenException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AuthEventType,
  SignInMethod,
  UserRole,
} from '../../../generated/prisma/enums.js';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import { accountDeletionEmail } from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';
import type { DeleteAccountDto } from '../dto/account-status.dto.js';
import type { RequestContext } from '../request-context.js';
import { EventService } from './event.service.js';
import { OrganizationOwnershipService } from 'src/modules/organization/services/organization-ownership.service.js';

const TOKEN_PURPOSE = 'reactivate-account';
const TOKEN_LIFETIME_MS = 15 * 60 * 1000;
const DELETION_WAIT_MS = 30 * 24 * 60 * 60 * 1000;

type ReactivationToken = {
  sub: string;
  purpose: string;
  signInMethod: SignInMethod;
};

@Injectable()
export class AccountStatusService {
  private readonly logger = new Logger(AccountStatusService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly userService: UserService,
    private readonly eventService: EventService,
    private readonly emailService: EmailService,
    private readonly ownership: OrganizationOwnershipService,
  ) {}

  async deactivate(
    userId: string,
    currentPassword: string,
    context: RequestContext,
  ) {
    await this.getMember(userId);
    await this.assertOwnsNone(userId, 'deactivate');
    await this.userService.assertPassword(userId, currentPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { isActive: false, deactivatedAt: new Date() },
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);
    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.ACCOUNT_DISABLED,
      context.ipAddress,
      context.userAgent,
      { by: userId },
    );
  }

  async scheduleDeletion(
    userId: string,
    { username, currentPassword }: DeleteAccountDto,
    context: RequestContext,
  ) {
    const user = await this.getMember(userId);
    if (username.trim().toLowerCase() !== user.username.toLowerCase()) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'WRONG_USERNAME',
        message: 'That isn’t your username.',
      });
    }
    await this.userService.assertPassword(userId, currentPassword);

    await this.assertOwnsNone(userId, 'delete');

    const deletionDate = new Date(Date.now() + DELETION_WAIT_MS);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: {
          isActive: false,
          deactivatedAt: new Date(),
          deletionScheduledAt: deletionDate,
        },
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);
    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.ACCOUNT_DISABLED,
      context.ipAddress,
      context.userAgent,
      { by: userId, deletionDate: deletionDate.toISOString() },
    );
    this.emailService
      .send(
        user.email,
        accountDeletionEmail({ email: user.email, date: deletionDate }),
      )
      .catch((error) =>
        this.logger.error('Failed to send account deletion notice', error),
      );

    return { deletionDate };
  }

  createReactivationToken(userId: string, signInMethod: SignInMethod) {
    return {
      token: this.jwtService.sign(
        {
          sub: userId,
          purpose: TOKEN_PURPOSE,
          signInMethod,
        } satisfies ReactivationToken,
        { expiresIn: TOKEN_LIFETIME_MS / 1000 },
      ),
      expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
    };
  }

  async getDeactivatedUser(token: string | undefined) {
    const payload = await this.jwtService
      .verifyAsync<ReactivationToken>(token ?? '')
      .catch(() => null);
    if (payload?.purpose !== TOKEN_PURPOSE) throw this.signInAgain();

    const user = await this.prisma.user.findFirst({
      where: {
        id: payload.sub,
        isActive: false,
        isLocked: false,
        deactivatedAt: { not: null },
        deletedAt: null,
      },
    });
    if (!user) throw this.signInAgain();

    return {
      id: user.id,
      displayName: user.displayName,
      deletionDate: user.deletionScheduledAt,
      signInMethod: payload.signInMethod,
    };
  }

  async reactivate(token: string | undefined, context: RequestContext) {
    const { id, signInMethod } = await this.getDeactivatedUser(token);

    const { count } = await this.prisma.user.updateMany({
      where: {
        id,
        isActive: false,
        deactivatedAt: { not: null },
        deletedAt: null,
      },
      data: { isActive: true, deactivatedAt: null, deletionScheduledAt: null },
    });
    if (count === 0) throw this.signInAgain();

    await this.eventService.createAuthEvent(
      id,
      AuthEventType.ACCOUNT_ENABLED,
      context.ipAddress,
      context.userAgent,
      { by: id },
    );

    return { id, signInMethod };
  }

  private assertOwnsNone(userId: string, action: 'deactivate' | 'delete') {
    return this.ownership.assertOwnsNone(
      userId,
      (names) =>
        `You own ${names}. The owner has to be changed before you can ${action} your account.`,
    );
  }

  private async getMember(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.role !== UserRole.USER) {
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        code: 'STAFF_ACCOUNT',
        message: 'Only an admin can close a staff account.',
      });
    }
    return user;
  }

  private signInAgain() {
    return new UnauthorizedException({
      statusCode: HttpStatus.UNAUTHORIZED,
      code: 'REACTIVATION_EXPIRED',
      message: 'Sign in again to reactivate your account',
    });
  }
}
