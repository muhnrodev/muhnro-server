import {
  BadRequestException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import { passkeyAddedEmail } from '../../../infrastructure/email/email.template.js';
import type { UserCredentialWebAuthn } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';
import { getPasskeySettings } from '../passkey-settings.js';
import { describeDevice, type RequestContext } from '../request-context.js';

const ADD_PURPOSE = 'add-passkey';
const SIGN_IN_PURPOSE = 'passkey-sign-in';
const TOKEN_LIFETIME_MS = 5 * 60 * 1000;
const MAX_PASSKEYS = 20;

type ChallengeToken = { sub: string; purpose: string; challenge: string };

@Injectable()
export class PasskeyService {
  private readonly logger = new Logger(PasskeyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly emailService: EmailService,
    private readonly userService: UserService,
  ) {}

  async list(userId: string) {
    const passkeys = await this.prisma.userCredentialWebAuthn.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return passkeys.map((passkey) => this.shape(passkey));
  }

  async getOne(userId: string, id: string) {
    const passkey = await this.prisma.userCredentialWebAuthn.findFirst({
      where: { id, userId },
    });
    if (!passkey) throw this.notFound();
    return this.shape(passkey);
  }

  async createOptions(userId: string, currentPassword?: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { passkeys: true, credential: { select: { id: true } } },
    });
    if (user.credential) {
      if (!currentPassword) {
        throw new BadRequestException({
          statusCode: HttpStatus.BAD_REQUEST,
          code: 'CONFIRM_PASSWORD',
          message: 'Enter your password to add a passkey.',
        });
      }
      await this.userService.assertPassword(userId, currentPassword);
    }
    if (user.passkeys.length >= MAX_PASSKEYS) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'TOO_MANY_PASSKEYS',
        message: 'Remove a passkey you no longer use first.',
      });
    }

    const options = await generateRegistrationOptions({
      rpName: 'Muhnro',
      rpID: getPasskeySettings().domain,
      userID: new TextEncoder().encode(userId),
      userName: user.email,
      userDisplayName: user.displayName,
      attestationType: 'none',
      excludeCredentials: user.passkeys.map((passkey) => ({
        id: passkey.credentialId,
        transports: passkey.transports,
      })),
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
    });

    return {
      options,
      ...this.signChallenge({
        sub: userId,
        purpose: ADD_PURPOSE,
        challenge: options.challenge,
      }),
    };
  }

  async createSignInOptions() {
    const options = await generateAuthenticationOptions({
      rpID: getPasskeySettings().domain,
      userVerification: 'required',
    });

    return {
      options,
      ...this.signChallenge({
        sub: '',
        purpose: SIGN_IN_PURPOSE,
        challenge: options.challenge,
      }),
    };
  }

  async verifySignIn(
    token: string | undefined,
    response: AuthenticationResponseJSON,
    context: RequestContext,
  ) {
    const payload = await this.readChallenge(token);
    const passkey =
      typeof response.id === 'string'
        ? await this.prisma.userCredentialWebAuthn.findUnique({
            where: { credentialId: response.id },
          })
        : null;
    if (payload?.purpose !== SIGN_IN_PURPOSE || !passkey) {
      throw this.notRecognised();
    }

    const { origin, domain } = getPasskeySettings();
    const { verified, authenticationInfo } = await verifyAuthenticationResponse(
      {
        response,
        expectedChallenge: payload.challenge,
        expectedOrigin: origin,
        expectedRPID: domain,
        requireUserVerification: true,
        credential: {
          id: passkey.credentialId,
          publicKey: new Uint8Array(
            Buffer.from(passkey.publicKey, 'base64url'),
          ),
          counter: Number(passkey.signCount),
          transports: passkey.transports,
        },
      },
    ).catch((error: Error) => {
      this.logger.warn(`Passkey ${passkey.id} rejected: ${error.message}`);
      throw this.notRecognised();
    });
    if (!verified) throw this.notRecognised();

    await this.prisma.userCredentialWebAuthn.updateMany({
      where: { id: passkey.id },
      data: {
        signCount: authenticationInfo.newCounter,
        lastUsedAt: new Date(),
        lastUsedOn: describeDevice(context.userAgent).name,
      },
    });

    return passkey.userId;
  }

  async add(
    userId: string,
    token: string | undefined,
    response: RegistrationResponseJSON,
    context: RequestContext,
  ) {
    const payload = await this.readChallenge(token);
    if (payload?.purpose !== ADD_PURPOSE || payload.sub !== userId) {
      throw this.notCreated();
    }

    const { origin, domain } = getPasskeySettings();
    const { verified, registrationInfo } = await verifyRegistrationResponse({
      response,
      expectedChallenge: payload.challenge,
      expectedOrigin: origin,
      expectedRPID: domain,
      requireUserVerification: true,
    }).catch((error: Error) => {
      this.logger.warn(`Passkey rejected for ${userId}: ${error.message}`);
      throw this.notCreated();
    });
    if (!verified || !registrationInfo) throw this.notCreated();

    const { credential } = registrationInfo;
    const device = describeDevice(context.userAgent);
    const { count } = await this.prisma.userCredentialWebAuthn.createMany({
      data: {
        userId,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        signCount: credential.counter,
        transports: credential.transports ?? [],
        name:
          device.type === 'unknown'
            ? 'Passkey'
            : (device.name.split(' on ').pop() ?? 'Passkey'),
        deviceType: device.type,
      },
      skipDuplicates: true,
    });
    if (count === 0) throw this.notCreated();

    const passkey = await this.prisma.userCredentialWebAuthn.findUniqueOrThrow({
      where: { credentialId: credential.id },
      include: { user: { select: { email: true } } },
    });
    const { email } = passkey.user;
    this.emailService
      .send(email, passkeyAddedEmail({ email, device: device.name }))
      .catch((error) =>
        this.logger.error('Failed to send passkey notice', error),
      );

    return this.shape(passkey);
  }

  async rename(userId: string, id: string, name: string) {
    await this.prisma.userCredentialWebAuthn.updateMany({
      where: { id, userId },
      data: { name },
    });
    return this.getOne(userId, id);
  }

  async remove(userId: string, id: string) {
    const { count } = await this.prisma.userCredentialWebAuthn.deleteMany({
      where: { id, userId },
    });
    if (count === 0) throw this.notFound();
  }

  private signChallenge(payload: ChallengeToken) {
    return {
      token: this.jwtService.sign(payload, {
        expiresIn: TOKEN_LIFETIME_MS / 1000,
      }),
      expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
    };
  }

  private readChallenge(token: string | undefined) {
    return this.jwtService
      .verifyAsync<ChallengeToken>(token ?? '')
      .catch(() => null);
  }

  private shape(passkey: UserCredentialWebAuthn) {
    return {
      id: passkey.id,
      name: passkey.name,
      deviceType: passkey.deviceType,
      createdAt: passkey.createdAt,
      lastUsedAt: passkey.lastUsedAt,
      lastUsedOn: passkey.lastUsedOn,
    };
  }

  private notFound() {
    return new NotFoundException('Passkey not found');
  }

  private notRecognised() {
    return new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'PASSKEY_NOT_RECOGNISED',
      message: 'That passkey didn’t work. Try again or use your password.',
    });
  }

  private notCreated() {
    return new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'PASSKEY_NOT_CREATED',
      message: 'The passkey wasn’t created. You can try again.',
    });
  }
}
