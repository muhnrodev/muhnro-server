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
  CreateWorkCategoryDto,
  CreateWorkDto,
  UpdateWorkCategoryDto,
  UpdateWorkDto,
} from './work.dto';

const toSlug = (text: string) => slugify(text, { lower: true, strict: true });

const isPrismaError = (error: unknown, code: string) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

@Injectable()
export class WorkService {
  private readonly logger = new Logger(WorkService.name);

  constructor(private readonly prisma: PrismaService) {}

  getWorkCategories() {
    return this.prisma.workCategory.findMany({
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  }

  getAllWork() {
    return this.prisma.work.findMany({
      include: { _count: { select: { projects: true } } },
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  }

  async getWorkAndCategories() {
    const [works, categories] = await Promise.all([
      this.getAllWork(),
      this.getWorkCategories(),
    ]);
    return { works, categories };
  }

  private async uniqueWorkSlug(name: string, excludeId?: string) {
    const base = toSlug(name);
    let slug = base;
    for (let i = 2; ; i++) {
      const taken = await this.prisma.work.findUnique({ where: { slug } });
      if (!taken || taken.id === excludeId) return slug;
      slug = `${base}-${i}`;
    }
  }

  private async assertCategory(categoryId?: string) {
    if (!categoryId) return null;
    const category = await this.prisma.workCategory.findUnique({
      where: { id: categoryId },
    });
    if (!category) throw new NotFoundException('Category not found');
    return category.id;
  }

  private rethrow(error: unknown, duplicateMessage: string): never {
    if (isPrismaError(error, 'P2002')) {
      throw new ConflictException(duplicateMessage);
    }
    throw error;
  }

  async createWork(data: CreateWorkDto) {
    const categoryId = await this.assertCategory(data.categoryId);
    try {
      const work = await this.prisma.work.create({
        data: {
          name: data.name.trim(),
          slug: await this.uniqueWorkSlug(data.name),
          description: data.description?.trim() || null,
          categoryId,
        },
      });
      return {
        message: 'Work added',
        work,
        ...(await this.getWorkAndCategories()),
      };
    } catch (error) {
      this.logger.error('Error creating work', error);
      this.rethrow(error, `${data.name} already exists in this category`);
    }
  }

  async updateWork(data: UpdateWorkDto) {
    const existing = await this.prisma.work.findUnique({
      where: { id: data.id },
    });
    if (!existing) throw new NotFoundException('Work not found');
    const categoryId = await this.assertCategory(data.categoryId);

    try {
      const work = await this.prisma.work.update({
        where: { id: data.id },
        data: {
          name: data.name.trim(),
          slug:
            data.name.trim() === existing.name
              ? undefined
              : await this.uniqueWorkSlug(data.name, data.id),
          description: data.description?.trim() || null,
          categoryId,
        },
      });
      return {
        message: 'Work saved',
        work,
        ...(await this.getWorkAndCategories()),
      };
    } catch (error) {
      this.logger.error('Error updating work', error);
      this.rethrow(error, `${data.name} already exists in this category`);
    }
  }

  async deleteWork(id: string) {
    const work = await this.prisma.work.findUnique({
      where: { id },
      include: { _count: { select: { projects: true } } },
    });
    if (!work) throw new NotFoundException('Work not found');

    if (work._count.projects > 0) {
      const n = work._count.projects;
      throw new ConflictException(
        `${work.name} is used on ${n} ${n === 1 ? 'project' : 'projects'}. Remove it from ${n === 1 ? 'that project' : 'those projects'} first.`,
      );
    }

    await this.prisma.work.delete({ where: { id } });
    return { message: 'Work deleted', ...(await this.getWorkAndCategories()) };
  }

  async createWorkCategory(data: CreateWorkCategoryDto) {
    try {
      const category = await this.prisma.workCategory.create({
        data: {
          name: data.name.trim(),
          slug: toSlug(data.name),
          description: data.description?.trim() || null,
        },
      });
      return {
        message: 'Category added',
        category,
        ...(await this.getWorkAndCategories()),
      };
    } catch (error) {
      this.logger.error('Error creating work category', error);
      this.rethrow(error, `A category called ${data.name} already exists`);
    }
  }

  async updateWorkCategory(data: UpdateWorkCategoryDto) {
    const existing = await this.prisma.workCategory.findUnique({
      where: { id: data.id },
    });
    if (!existing) throw new NotFoundException('Category not found');

    try {
      const category = await this.prisma.workCategory.update({
        where: { id: data.id },
        data: {
          name: data.name.trim(),
          slug: toSlug(data.name),
          description: data.description?.trim() || null,
        },
      });
      return {
        message: 'Category saved',
        category,
        ...(await this.getWorkAndCategories()),
      };
    } catch (error) {
      this.logger.error('Error updating work category', error);
      this.rethrow(error, `A category called ${data.name} already exists`);
    }
  }

  async deleteWorkCategory(id: string) {
    const category = await this.prisma.workCategory.findUnique({
      where: { id },
      include: { _count: { select: { projects: true } } },
    });
    if (!category) throw new NotFoundException('Category not found');

    if (category._count.projects > 0) {
      const n = category._count.projects;
      throw new ConflictException(
        `${category.name} is the category of ${n} ${n === 1 ? 'project' : 'projects'}. Change ${n === 1 ? 'its' : 'their'} category first.`,
      );
    }

    await this.prisma.workCategory.delete({ where: { id } });
    return {
      message: 'Category deleted. Its work is now uncategorised.',
      ...(await this.getWorkAndCategories()),
    };
  }
}
