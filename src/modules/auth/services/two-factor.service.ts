import {
  BadRequestException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { randomInt } from 'node:crypto';
import { toDataURL } from 'qrcode';
import { AuthEventType, MFAMethod } from '../../../generated/prisma/enums.js';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import { twoFactorChangedEmail } from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';
import type { RequestContext } from '../request-context.js';
import { EventService } from './event.service.js';
import { SecretBoxService } from './secret-box.service.js';
import { findTotpStep, generateTotpSecret, totpUrl } from '../totp.js';

const SETUP_LIFETIME_MS = 60 * 60 * 1000;
const RECOVERY_CODE_COUNT = 8;
const RECOVERY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

@Injectable()
export class TwoFactorService {
  private readonly logger = new Logger(TwoFactorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UserService,
    private readonly secretBox: SecretBoxService,
    private readonly emailService: EmailService,
    private readonly eventService: EventService,
  ) {}

  async getStatus(userId: string) {
    const mfa = await this.findAuthenticator(userId);
    const recoveryCodesLeft = await this.prisma.recoveryCode.count({
      where: { userId, usedAt: null },
    });

    return {
      isEnabled: Boolean(mfa?.enabledAt),
      enabledAt: mfa?.enabledAt ?? null,
      recoveryCodesLeft,
    };
  }

  async startSetup(userId: string, currentPassword?: string) {
    const { isEnabled } = await this.getStatus(userId);
    if (isEnabled) {
      if (!currentPassword) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          code: 'CONFIRM_PASSWORD',
          message: 'Enter your password to move to a new phone.',
        });
      }
      await this.userService.assertPassword(userId, currentPassword);
    }
    const { email } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    await this.prisma.userMFA.createMany({
      data: { userId, method: MFAMethod.TOTP },
      skipDuplicates: true,
    });
    await this.prisma.userMFA.updateMany({
      where: {
        userId,
        method: MFAMethod.TOTP,
        OR: [
          { pendingSecret: null },
          { updatedAt: { lt: new Date(Date.now() - SETUP_LIFETIME_MS) } },
        ],
      },
      data: { pendingSecret: this.secretBox.encrypt(generateTotpSecret()) },
    });

    const mfa = await this.findAuthenticator(userId);
    if (!mfa?.pendingSecret) throw this.setupExpired();
    const secret = this.secretBox.decrypt(mfa.pendingSecret);

    return {
      secret,
      qrCode: await toDataURL(totpUrl(secret, email), { width: 400 }),
    };
  }

  async confirmSetup(userId: string, code: string, context: RequestContext) {
    const mfa = await this.findAuthenticator(userId);
    if (
      !mfa?.pendingSecret ||
      Date.now() - mfa.updatedAt.getTime() > SETUP_LIFETIME_MS
    ) {
      throw this.setupExpired();
    }

    const step = findTotpStep(this.secretBox.decrypt(mfa.pendingSecret), code);
    if (step === undefined) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'INVALID_CODE',
        message: "That code isn't right. Try the newest one in your app",
      });
    }

    const recoveryCodes = this.generateRecoveryCodes();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.userMFA.updateMany({
        where: { id: mfa.id, pendingSecret: mfa.pendingSecret },
        data: {
          secret: mfa.pendingSecret,
          pendingSecret: null,
          enabledAt: new Date(),
          lastUsedStep: step,
        },
      });
      if (count === 0) throw this.setupExpired();

      await tx.recoveryCode.deleteMany({ where: { userId } });
      await tx.recoveryCode.createMany({
        data: this.toRecoveryRows(userId, recoveryCodes),
      });
    });
    await this.recordChange(
      userId,
      AuthEventType.MFA_ENABLED,
      mfa.enabledAt ? 'Moved to a new phone' : 'Turned on',
      context,
    );

    return { recoveryCodes };
  }

  async replaceRecoveryCodes(userId: string, currentPassword: string) {
    await this.userService.assertPassword(userId, currentPassword);
    await this.assertEnabled(userId);

    const recoveryCodes = this.generateRecoveryCodes();
    await this.prisma.$transaction([
      this.prisma.recoveryCode.deleteMany({ where: { userId } }),
      this.prisma.recoveryCode.createMany({
        data: this.toRecoveryRows(userId, recoveryCodes),
      }),
    ]);
    await this.notify(userId, 'New recovery codes created');

    return { recoveryCodes };
  }

  async disable(
    userId: string,
    currentPassword: string,
    context: RequestContext,
  ) {
    await this.userService.assertPassword(userId, currentPassword);
    await this.assertEnabled(userId);

    await this.prisma.$transaction([
      this.prisma.userMFA.deleteMany({
        where: { userId, method: MFAMethod.TOTP },
      }),
      this.prisma.recoveryCode.deleteMany({ where: { userId } }),
    ]);
    await this.recordChange(
      userId,
      AuthEventType.MFA_DISABLED,
      'Turned off',
      context,
    );
  }

  async useCode(userId: string, code: string) {
    const mfa = await this.findAuthenticator(userId);
    if (!mfa?.enabledAt || !mfa.secret) return false;

    const step = findTotpStep(this.secretBox.decrypt(mfa.secret), code);
    if (step === undefined) return false;

    const { count } = await this.prisma.userMFA.updateMany({
      where: {
        id: mfa.id,
        secret: mfa.secret,
        OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }],
      },
      data: { lastUsedStep: step },
    });
    return count > 0;
  }

  async useRecoveryCode(userId: string, code: string) {
    const { count } = await this.prisma.recoveryCode.updateMany({
      where: { userId, codeHash: this.secretBox.hash(code), usedAt: null },
      data: { usedAt: new Date() },
    });
    return count > 0;
  }

  private findAuthenticator(userId: string) {
    return this.prisma.userMFA.findUnique({
      where: { userId_method: { userId, method: MFAMethod.TOTP } },
    });
  }

  private async assertEnabled(userId: string) {
    const mfa = await this.findAuthenticator(userId);
    if (!mfa?.enabledAt) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'TWO_FACTOR_OFF',
        message: 'Two-factor authentication is off.',
      });
    }
  }

  private generateRecoveryCodes() {
    return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
      const code = Array.from(
        { length: 8 },
        () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)],
      ).join('');
      return `${code.slice(0, 4)}-${code.slice(4)}`;
    });
  }

  private toRecoveryRows(userId: string, codes: string[]) {
    return codes.map((code) => ({
      userId,
      codeHash: this.secretBox.hash(code),
    }));
  }

  private async recordChange(
    userId: string,
    eventType: AuthEventType,
    change: string,
    context: RequestContext,
  ) {
    await this.eventService.createAuthEvent(
      userId,
      eventType,
      context.ipAddress,
      context.userAgent,
    );
    await this.notify(userId, change);
  }

  private async notify(userId: string, change: string) {
    const { email } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    this.emailService
      .send(email, twoFactorChangedEmail({ email, change }))
      .catch((error) =>
        this.logger.error('Failed to send two-factor notice', error),
      );
  }

  private setupExpired() {
    return new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'SETUP_EXPIRED',
      message: 'Go back and scan the code again.',
    });
  }
}
