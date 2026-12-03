import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import slugify from 'slugify';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import {
  CreateServiceLineDto,
  ReorderServicesDto,
  UpdateServiceLineDto,
} from './service-line.dto';

const ADMIN_INCLUDE = {
  pillars: { orderBy: { order: 'asc' } },
  offerings: { orderBy: { order: 'asc' } },
} satisfies Prisma.ServiceInclude;

const PUBLIC_SELECT = {
  id: true,
  slug: true,
  name: true,
  tagline: true,
  summary: true,
  description: true,
  audience: true,
  heroImageUrl: true,
  heroImageAlt: true,
  seoTitle: true,
  seoDescription: true,
  pillars: {
    select: { title: true, description: true },
    orderBy: { order: 'asc' },
  },
  offerings: {
    select: {
      group: true,
      name: true,
      summary: true,
      description: true,
      activities: true,
    },
    orderBy: { order: 'asc' },
  },
} satisfies Prisma.ServiceSelect;

const toSlug = (text: string) => slugify(text, { lower: true, strict: true });

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

@Injectable()
export class ServiceLineService {
  private readonly logger = new Logger(ServiceLineService.name);

  constructor(private readonly prisma: PrismaService) {}

  getPublishedServices() {
    return this.prisma.service.findMany({
      where: { isDeleted: false, publishStatus: 'PUBLISHED' },
      select: PUBLIC_SELECT,
      orderBy: { order: 'asc' },
    });
  }

  async getPublishedServiceBySlug(slug: string) {
    const service = await this.prisma.service.findFirst({
      where: { slug, isDeleted: false, publishStatus: 'PUBLISHED' },
      select: PUBLIC_SELECT,
    });
    if (!service) throw new NotFoundException('Service not found');
    return service;
  }

  getAllServices() {
    return this.prisma.service.findMany({
      where: { isDeleted: false },
      include: ADMIN_INCLUDE,
      orderBy: { order: 'asc' },
    });
  }

  async getServiceById(id: string) {
    const service = await this.prisma.service.findFirst({
      where: { id, isDeleted: false },
      include: ADMIN_INCLUDE,
    });
    if (!service) throw new NotFoundException('Service not found');
    return service;
  }

  async createService(data: CreateServiceLineDto) {
    const order = await this.prisma.service.count({
      where: { isDeleted: false },
    });

    try {
      const service = await this.prisma.service.create({
        data: {
          name: data.name.trim(),
          slug: toSlug(data.slug || data.name),
          order,
        },
        include: ADMIN_INCLUDE,
      });

      return {
        message: 'Service created',
        service,
        services: await this.getAllServices(),
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A service with this URL already exists');
      }
      this.logger.error('Error creating service', error);
      throw error;
    }
  }

  async updateService(data: UpdateServiceLineDto) {
    const existing = await this.getServiceById(data.id);
    const id = data.id;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.service.update({
          where: { id },
          data: {
            name: data.name?.trim() || undefined,
            slug: data.slug ? toSlug(data.slug) : undefined,
            tagline: data.tagline,
            summary: data.summary,
            description: data.description,
            audience: data.audience,
            heroImageUrl:
              data.heroImageUrl === undefined
                ? undefined
                : data.heroImageUrl || null,
            heroImageAlt: data.heroImageAlt,
            seoTitle: data.seoTitle,
            seoDescription: data.seoDescription,
            publishStatus: data.publishStatus,
            publishedAt:
              data.publishStatus === 'PUBLISHED' && !existing.publishedAt
                ? new Date()
                : undefined,
          },
        });

        if (data.pillars) {
          await tx.servicePillar.deleteMany({ where: { serviceId: id } });
          await tx.servicePillar.createMany({
            data: data.pillars.map((p, order) => ({
              serviceId: id,
              title: p.title.trim(),
              description: p.description || null,
              order,
            })),
          });
        }

        if (data.offerings) {
          await tx.serviceOffering.deleteMany({ where: { serviceId: id } });
          await tx.serviceOffering.createMany({
            data: data.offerings.map((o, order) => ({
              serviceId: id,
              group: o.group?.trim() || null,
              name: o.name.trim(),
              summary: o.summary || null,
              description: o.description || null,
              activities: (o.activities ?? [])
                .map((a) => a.trim())
                .filter(Boolean),
              order,
            })),
          });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A service with this URL already exists');
      }
      this.logger.error('Error updating service', error);
      throw error;
    }

    return {
      message: 'Service saved',
      service: await this.getServiceById(id),
      services: await this.getAllServices(),
    };
  }

  async reorderServices(data: ReorderServicesDto) {
    await this.prisma.$transaction(
      data.ids.map((id, order) =>
        this.prisma.service.update({ where: { id }, data: { order } }),
      ),
    );
    return { message: 'Order saved', services: await this.getAllServices() };
  }

  async deleteService(id: string) {
    await this.getServiceById(id);

    await this.prisma.service.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date(), slug: `${id}-deleted` },
    });

    return {
      message: 'Service deleted',
      services: await this.getAllServices(),
    };
  }
}
