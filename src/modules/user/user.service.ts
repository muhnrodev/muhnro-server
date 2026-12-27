import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { AuthEventType, UserRole } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { GeneratorService } from '../../common/generator/generator.service.js';
import * as bcrypt from 'bcrypt';
import { NotificationPreferenceDto } from './dto/notification_preference.dto.js';
import { PrivacySettingsDto } from './dto/privacy_settings.dto.js';
import { EventService } from '../auth/services/event.service.js';
import type { RequestContext } from '../auth/request-context.js';
import { EmailService } from '../../infrastructure/email/email.service.js';
import { passwordChangedEmail } from '../../infrastructure/email/email.template.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import { Prisma } from '../../generated/prisma/client.js';

const RESERVED_USERNAMES = ['admin', 'help', 'muhnro', 'silban', 'support'];
@Injectable()
export class UserService {
  private readonly logger = new Logger(UserService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: GeneratorService,
    private readonly eventService: EventService,
    private readonly emailService: EmailService,
  ) {}

  async getUserById(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        notification: true,
        privacy: true,
        promotionalNotification: true,
        insightsNotification: true,
        credential: { select: { mustChangePassword: true } },
      },
    });
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
  }

  async getUserCredentials(userId: string) {
    return this.prisma.userCredential.findUnique({
      where: { userId },
    });
  }

  async createUser(data: CreateUserDto, req?: any) {
    try {
      const existingUser = await this.findByEmail(data.email);

      if (existingUser) {
        this.logger.warn(
          `Attempt to register with existing email: ${data.email}`,
        );
        throw new ConflictException('Email already in use');
      }

      const username = await this.generator.generateUsername(
        data.firstName,
        data.lastName,
      );

      const user = await this.prisma.user.create({
        data: {
          email: data.email.trim().toLowerCase(),
          displayName: `${data.firstName} ${data.lastName}`.trim(),
          username,
          role: data.role ?? UserRole.USER,
        },
      });

      const ipAddress = req?.ip || req?.headers['x-forwarded-for'] || 'unknown';
      const userAgent = req?.headers['user-agent'] || 'unknown';
      const metadata = { email: data.email, role: data.role };

      await this.eventService.createAuthEvent(
        user.id,
        'ACCOUNT_CREATED',
        ipAddress,
        userAgent,
        metadata,
      );

      if (data.password) {
        await this.createUserCredentials(user.id, data.password);
      }

      return {
        message: 'User created successfully',
      };
    } catch (error) {
      this.logger.error('Failed to create user', error);
      throw error;
    }
  }

  async updateName(userId: string, displayName: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { displayName },
    });

    return { message: 'Name updated', user: await this.getUserById(userId) };
  }

  async updateUsername(userId: string, username: string) {
    if (RESERVED_USERNAMES.includes(username)) throw this.usernameTaken();

    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { username },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw this.usernameTaken();
      }
      throw error;
    }

    return {
      message: 'Username updated',
      user: await this.getUserById(userId),
    };
  }

  private usernameTaken() {
    return new ConflictException({
      statusCode: 409,
      code: 'USERNAME_TAKEN',
      message: 'That username is taken. Try another.',
    });
  }

  async updateNotificationPreferences(
    userId: string,
    data: NotificationPreferenceDto,
  ) {
    try {
      // await this.prisma.notificationPreference.upsert({
      //   where: { userId },
      //   update: {
      //     pushNotifications: data.pushNotifications,
      //     monthlyNewsletter: data.monthlyNewsletter,
      //     vacancies: data.vacancies,
      //     dataInsights: data.dataInsights,
      //     productAnnouncements: data.productAnnouncements,
      //     specialOffers: data.specialOffers,
      //     eventInvitations: data.eventInvitations,
      //     projectUpdates: data.projectUpdates,
      //     subscriptionReminders: data.subscriptionReminders,
      //   },
      //   create: {
      //     id: data.id,
      //     userId,
      //     pushNotifications: data.pushNotifications,
      //     monthlyNewsletter: data.monthlyNewsletter,
      //     vacancies: data.vacancies,
      //     dataInsights: data.dataInsights,
      //     productAnnouncements: data.productAnnouncements,
      //     specialOffers: data.specialOffers,
      //     eventInvitations: data.eventInvitations,
      //     projectUpdates: data.projectUpdates,
      //     subscriptionReminders: data.subscriptionReminders,
      //   },
      // });

      const user = await this.getUserById(userId);
      return {
        message: 'Notification preferences updated successfully',
        user: user,
      };
    } catch (error) {}
  }

  async updatePrivacySettings(userId: string, data: PrivacySettingsDto) {
    try {
      await this.prisma.privacySettings.upsert({
        where: { userId },
        update: {
          trackUserBehavior: data.trackUserBehavior,
          essentialCookies: data.essentialCookies,
          performanceCookies: data.performanceCookies,
          functionalCookies: data.functionalCookies,
          advertisingCookies: data.advertisingCookies,
          thirdPartyCookies: data.thirdPartyCookies,
          socialMediaCookies: data.socialMediaCookies,
          preferenceCookies: data.preferenceCookies,
        },
        create: {
          id: data.id,
          userId,
          trackUserBehavior: data.trackUserBehavior,
          essentialCookies: data.essentialCookies,
          performanceCookies: data.performanceCookies,
          functionalCookies: data.functionalCookies,
          advertisingCookies: data.advertisingCookies,
          thirdPartyCookies: data.thirdPartyCookies,
          socialMediaCookies: data.socialMediaCookies,
          preferenceCookies: data.preferenceCookies,
        },
      });

      const user = await this.getUserById(userId);
      return {
        message: 'Privacy Settings updated successfully',
        user: user,
      };
    } catch (error) {
      throw new Error('Failed to update privacy settings');
    }
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    {
      currentPassword,
      newPassword,
      signOutOtherDevices = true,
    }: ChangePasswordDto,
    context: RequestContext,
  ) {
    await this.assertPassword(userId, currentPassword);
    if (currentPassword === newPassword) {
      throw new BadRequestException(
        'Choose a password different from your current one',
      );
    }

    await this.prisma.userCredential.update({
      where: { userId },
      data: {
        passwordHash: await this.hashPassword(newPassword),
        passwordAlgo: 'bcrypt',
        passwordUpdatedAt: new Date(),
        passwordVersion: { increment: 1 },
        mustChangePassword: false,
      },
    });
    if (signOutOtherDevices) {
      await this.prisma.session.deleteMany({
        where: { userId, id: { not: currentSessionId } },
      });
    }
    await this.recordPasswordChange(userId, context);

    return { message: 'Password changed' };
  }

  async createPassword(
    userId: string,
    newPassword: string,
    context: RequestContext,
  ) {
    const { count } = await this.prisma.userCredential.createMany({
      data: {
        userId,
        passwordHash: await this.hashPassword(newPassword),
        passwordAlgo: 'bcrypt',
      },
      skipDuplicates: true,
    });
    if (count === 0) {
      throw new ConflictException({
        statusCode: 409,
        code: 'PASSWORD_EXISTS',
        message: 'You already have a password. Change it instead.',
      });
    }
    await this.recordPasswordChange(userId, context);

    return {
      message: 'Password created',
      user: await this.getUserById(userId),
    };
  }

  private async recordPasswordChange(userId: string, context: RequestContext) {
    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.PASSWORD_CHANGED,
      context.ipAddress,
      context.userAgent,
    );

    const { email } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    this.emailService
      .send(email, passwordChangedEmail({ email }))
      .catch((error) =>
        this.logger.error('Failed to send password change notice', error),
      );
  }

  async assertPassword(userId: string, password: string) {
    const credential = await this.getUserCredentials(userId);

    if (!credential) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'PASSWORD_REQUIRED',
        message: 'Create a password first, then try again.',
      });
    }
    if (!(await bcrypt.compare(password, credential.passwordHash))) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'WRONG_PASSWORD',
        message: 'Your current password is incorrect',
      });
    }
  }

  async createUserCredentials(userId: string, password: string) {
    try {
      const hashedPassword = await this.hashPassword(password);
      await this.prisma.userCredential.create({
        data: {
          userId,
          passwordHash: hashedPassword,
          passwordAlgo: 'bcrypt',
        },
      });
    } catch (error) {
      throw new Error('Failed to create user credentials');
    }
  }

  async hashPassword(password: string) {
    const saltRounds = 10;
    return bcrypt.hash(password, saltRounds);
  }
}
