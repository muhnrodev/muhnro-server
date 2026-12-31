import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { GeneratorService } from 'src/common/generator/generator.service';
import type { Prisma } from 'src/generated/prisma/client';
import { UserRole, AuthEventType } from 'src/generated/prisma/enums';
import { EventService } from 'src/modules/auth/services/event.service';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  ListUsersQueryDto,
  CreateStaffUserDto,
  UpdateStaffUserDto,
} from '../dto/admin-user.dto';
import * as bcrypt from 'bcrypt';
import { generateTemporaryPassword } from '../temporary-password';
import { OrganizationOwnershipService } from 'src/modules/organization/services/organization-ownership.service';

const STAFF: UserRole[] = [UserRole.ADMIN, UserRole.EDITOR];

const USER_FIELDS = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  role: true,
  isActive: true,
  isLocked: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  credential: { select: { mustChangePassword: true } },
  organizations: {
    select: {
      role: true,
      organization: { select: { id: true, name: true } },
    },
    orderBy: { organization: { name: 'asc' } },
  },
} satisfies Prisma.UserSelect;

type UserRecord = Prisma.UserGetPayload<{ select: typeof USER_FIELDS }>;

type Actor = { id: string };

@Injectable()
export class UserAdminService {
  private readonly logger = new Logger(UserAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly generator: GeneratorService,
    private readonly eventService: EventService,
    private readonly ownership: OrganizationOwnershipService,
  ) {}

  private shape(user: UserRecord) {
    const { credential, organizations, ...rest } = user;
    return {
      ...rest,
      mustChangePassword: credential?.mustChangePassword ?? false,
      organizations: organizations.map(({ role, organization }) => ({
        ...organization,
        role,
      })),
    };
  }

  private async find(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: USER_FIELDS,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private async assertNotLastAdmin(userId: string) {
    const others = await this.prisma.user.count({
      where: {
        role: UserRole.ADMIN,
        isActive: true,
        deletedAt: null,
        id: { not: userId },
      },
    });
    if (others === 0) {
      throw new BadRequestException('There must be at least one active admin');
    }
  }

  private async revokeSessions(userId: string) {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  async list({ scope = 'staff', q }: ListUsersQueryDto) {
    const search = q?.trim();
    const users = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        role: scope === 'members' ? UserRole.USER : { in: STAFF },
        ...(search
          ? {
              OR: [
                { displayName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { username: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: USER_FIELDS,
      orderBy: [{ isActive: 'desc' }, { displayName: 'asc' }],
      take: 500,
    });

    const counts = await this.prisma.user.groupBy({
      by: ['role'],
      where: { deletedAt: null },
      _count: { _all: true },
    });
    const total = (roles: UserRole[]) =>
      counts
        .filter((c) => roles.includes(c.role))
        .reduce((sum, c) => sum + c._count._all, 0);

    return {
      users: users.map((user) => this.shape(user)),
      counts: { staff: total(STAFF), members: total([UserRole.USER]) },
    };
  }

  async create(data: CreateStaffUserDto, actor: Actor) {
    const email = data.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing)
      throw new ConflictException('An account with this email already exists');

    const temporaryPassword = data.password ?? generateTemporaryPassword();
    const username = await this.generator.generateUsername(
      data.firstName,
      data.lastName,
    );
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);

    const user = await this.prisma.user.create({
      data: {
        email,
        username,
        displayName: `${data.firstName.trim()} ${data.lastName.trim()}`,
        role: data.role,
        credential: {
          create: {
            passwordHash,
            passwordAlgo: 'bcrypt',
            mustChangePassword: true,
          },
        },
      },
      select: USER_FIELDS,
    });

    await this.eventService.createAuthEvent(
      user.id,
      AuthEventType.ACCOUNT_CREATED,
      undefined,
      undefined,
      {
        createdBy: actor.id,
        role: data.role,
      },
    );

    return { user: this.shape(user), temporaryPassword };
  }

  async update(id: string, data: UpdateStaffUserDto, actor: Actor) {
    const user = await this.find(id);
    if (!STAFF.includes(user.role))
      throw new BadRequestException('Only staff accounts can be edited here');

    if (data.role && data.role !== user.role) {
      if (id === actor.id)
        throw new BadRequestException("You can't change your own role");
      if (user.role === UserRole.ADMIN) await this.assertNotLastAdmin(id);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(data.displayName ? { displayName: data.displayName.trim() } : {}),
        ...(data.role ? { role: data.role } : {}),
      },
      select: USER_FIELDS,
    });
    return this.shape(updated);
  }

  async resetPassword(id: string, password: string | undefined, actor: Actor) {
    const user = await this.find(id);
    if (id === actor.id) {
      throw new BadRequestException(
        'Change your own password from your account instead',
      );
    }

    const temporaryPassword = password ?? generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, 10);

    await this.prisma.userCredential.upsert({
      where: { userId: id },
      update: {
        passwordHash,
        passwordAlgo: 'bcrypt',
        passwordUpdatedAt: new Date(),
        passwordVersion: { increment: 1 },
        mustChangePassword: true,
      },
      create: {
        userId: id,
        passwordHash,
        passwordAlgo: 'bcrypt',
        mustChangePassword: true,
      },
    });
    await this.revokeSessions(id);
    await this.eventService.createAuthEvent(
      id,
      AuthEventType.PASSWORD_RESET_COMPLETED,
      undefined,
      undefined,
      {
        resetBy: actor.id,
      },
    );

    return { user: this.shape(await this.find(user.id)), temporaryPassword };
  }

  async setActive(id: string, isActive: boolean, actor: Actor) {
    const user = await this.find(id);
    if (!isActive) {
      if (id === actor.id)
        throw new BadRequestException("You can't deactivate your own account");
      await this.ownership.assertOwnsNone(
        id,
        (names) => `They own ${names}. Change the owner first.`,
      );
      if (user.role === UserRole.ADMIN) await this.assertNotLastAdmin(id);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        isActive,
        deactivatedAt: null,
        ...(isActive ? { deletionScheduledAt: null } : {}),
      },
      select: USER_FIELDS,
    });
    if (!isActive) await this.revokeSessions(id);
    await this.eventService.createAuthEvent(
      id,
      isActive ? AuthEventType.ACCOUNT_ENABLED : AuthEventType.ACCOUNT_DISABLED,
      undefined,
      undefined,
      { by: actor.id },
    );
    return this.shape(updated);
  }

  async unlock(id: string, actor: Actor) {
    await this.find(id);
    const updated = await this.prisma.user.update({
      where: { id },
      data: { isLocked: false },
      select: USER_FIELDS,
    });
    await this.eventService.createAuthEvent(
      id,
      AuthEventType.ACCOUNT_UNLOCKED,
      undefined,
      undefined,
      {
        by: actor.id,
      },
    );
    return this.shape(updated);
  }
}
