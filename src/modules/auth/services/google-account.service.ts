import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma, type User } from '../../../generated/prisma/client.js';
import {
  IdentityProviderCode,
  UserRole,
} from '../../../generated/prisma/enums.js';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import { googleConnectedEmail } from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';

export type GoogleProfile = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
};

@Injectable()
export class GoogleAccountService {
  private readonly logger = new Logger(GoogleAccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UserService,
    private readonly emailService: EmailService,
  ) {}

  async signIn(profile: GoogleProfile): Promise<User> {
    const providerId = await this.getProviderId();
    const linked = await this.findIdentity(providerId, profile.id);
    if (linked) return linked.user;

    let user = await this.userService.findByEmail(profile.email);
    if (!user) {
      await this.userService.createUser({
        ...profile,
        password: '',
        role: UserRole.USER,
      });
      user = await this.userService.findByEmail(profile.email);
    }
    if (!user) throw new UnauthorizedException();

    await this.link(user.id, providerId, profile);
    return user.emailVerifiedAt ? user : this.verifyEmail(user);
  }

  async connect(userId: string, profile: GoogleProfile): Promise<User> {
    const providerId = await this.getProviderId();
    const linked = await this.findIdentity(providerId, profile.id);
    if (linked && linked.userId !== userId) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'GOOGLE_IN_USE',
        message: 'That Google account is connected to another Muhnro account.',
      });
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (linked) return user;

    await this.link(userId, providerId, profile);
    this.emailService
      .send(
        user.email,
        googleConnectedEmail({
          email: user.email,
          googleEmail: profile.email,
        }),
      )
      .catch((error) =>
        this.logger.error('Failed to send Google connected notice', error),
      );

    return user;
  }

  async list(userId: string) {
    const identities = await this.prisma.userIdentity.findMany({
      where: { userId },
      include: { provider: true },
      orderBy: { createdAt: 'desc' },
    });

    return identities.map((identity) => ({
      provider: identity.provider.code,
      email: identity.emailAtProvider,
      connectedAt: identity.createdAt,
    }));
  }

  async disconnect(userId: string) {
    const credential = await this.userService.getUserCredentials(userId);
    if (!credential) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'PASSWORD_REQUIRED',
        message: 'Create a password first, then try again.',
      });
    }

    await this.prisma.userIdentity.deleteMany({
      where: { userId, provider: { code: IdentityProviderCode.GOOGLE } },
    });
  }

  private async getProviderId() {
    const { id } = await this.prisma.identityProvider.upsert({
      where: { code: IdentityProviderCode.GOOGLE },
      update: {},
      create: { code: IdentityProviderCode.GOOGLE, displayName: 'Google' },
    });
    return id;
  }

  private findIdentity(providerId: number, providerUserId: string) {
    return this.prisma.userIdentity.findUnique({
      where: { providerId_providerUserId: { providerId, providerUserId } },
      include: { user: true },
    });
  }

  private async link(
    userId: string,
    providerId: number,
    profile: GoogleProfile,
  ) {
    try {
      await this.prisma.userIdentity.create({
        data: {
          userId,
          providerId,
          providerUserId: profile.id,
          emailAtProvider: profile.email,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          code: 'GOOGLE_ALREADY_CONNECTED',
          message:
            'A different Google account is already connected. Disconnect it first.',
        });
      }
      throw error;
    }
  }

  private async verifyEmail({ id: userId, role }: User) {
    const [user] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: new Date() },
      }),
      ...(role === UserRole.USER
        ? [
            this.prisma.userCredential.deleteMany({ where: { userId } }),
            this.prisma.session.deleteMany({ where: { userId } }),
          ]
        : []),
    ]);
    return user;
  }
}
