import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import sharp from 'sharp';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  MediaType,
  OrganizationEventType,
} from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { MediaService } from '../../media/media.service.js';
import type { UpdateOrganizationDto } from '../dto/organization.dto.js';
import { OrganizationAccessService } from './organization-access.service.js';
import { OrganizationEventService } from './organization-event.service.js';
import { OrganizationService } from './organization.service.js';

const LOGO_SIZE = 256;
const LOGO_MAX_PIXELS = 50_000_000;
const LOGO_FORMATS = ['png', 'jpeg', 'webp'];
const SUMMARY = { id: true, name: true, username: true, logo: true } as const;

@Injectable()
export class OrganizationDetailsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: OrganizationAccessService,
    private readonly organizations: OrganizationService,
    private readonly events: OrganizationEventService,
    private readonly media: MediaService,
  ) {}

  async update(username: string, data: UpdateOrganizationDto, userId: string) {
    const organization = await this.access.getDirectlyManaged(username, userId);
    const isRenamed = data.username !== organization.username;
    if (isRenamed && (await this.organizations.isTaken(data.username))) {
      throw this.usernameTaken();
    }

    try {
      return await this.save(
        organization.id,
        { name: data.name, username: data.username },
        userId,
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw this.usernameTaken();
      }
      throw error;
    }
  }

  async setLogo(
    username: string,
    file: Express.Multer.File | undefined,
    userId: string,
  ) {
    const organization = await this.access.getDirectlyManaged(username, userId);
    if (!file) throw this.badLogo();

    const buffer = await this.toLogo(file.buffer);
    const { media } = await this.media.createMedia(
      {
        folderPath: 'organizations/logos',
        type: MediaType.IMAGE,
        altText: `${organization.name} logo`,
      },
      {
        ...file,
        buffer,
        size: buffer.length,
        mimetype: 'image/webp',
        originalname: `${organization.username}.webp`,
      },
      userId,
    );

    const updated = await this.save(
      organization.id,
      { logo: media.url },
      userId,
    );
    await this.discard(organization.logo);
    return updated;
  }

  async removeLogo(username: string, userId: string) {
    const organization = await this.access.getDirectlyManaged(username, userId);
    const updated = await this.save(organization.id, { logo: null }, userId);
    await this.discard(organization.logo);
    return updated;
  }

  private async save(
    organizationId: string,
    data: Prisma.OrganizationUpdateInput,
    userId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.organization.update({
        where: { id: organizationId },
        data,
        select: SUMMARY,
      });
      await this.events.record(
        {
          organizationId,
          actorId: userId,
          eventType: OrganizationEventType.DETAILS_UPDATED,
        },
        tx,
      );
      return updated;
    });
  }

  private async toLogo(buffer: Buffer) {
    try {
      const image = sharp(buffer, { limitInputPixels: LOGO_MAX_PIXELS });
      const { format } = await image.metadata();
      if (!LOGO_FORMATS.includes(format)) throw this.badLogo();

      return await image
        .rotate()
        .resize(LOGO_SIZE, LOGO_SIZE, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .webp({ quality: 90 })
        .toBuffer();
    } catch {
      throw this.badLogo();
    }
  }

  private async discard(url: string | null) {
    if (!url) return;
    await this.prisma.media.updateMany({
      where: { url },
      data: { isDeleted: true, deletedAt: new Date() },
    });
  }

  private badLogo() {
    return new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'BAD_LOGO',
      message: 'Use a PNG, JPG or WebP image.',
    });
  }

  private usernameTaken() {
    return new ConflictException({
      statusCode: HttpStatus.CONFLICT,
      code: 'USERNAME_TAKEN',
      message: 'That username is taken. Try another.',
    });
  }
}
