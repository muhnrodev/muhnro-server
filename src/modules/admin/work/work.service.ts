import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CreateWorkCategoryDto, CreateWorkDto } from './work.dto';
import slugify from 'slugify';

@Injectable()
export class WorkService {
  private readonly logger = new Logger(WorkService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getWorkCategories() {
    return this.prisma.workCategory.findMany({});
  }

  async getWorkCategory(id: string) {
    return this.prisma.workCategory.findUnique({ where: { id } });
  }

  async getAllWork() {
    return this.prisma.work.findMany({});
  }

  async createWork(data: CreateWorkDto) {
    try {
      if (data.categoryId) {
        const existingCategory = await this.getWorkCategory(data.categoryId);

        if (!existingCategory) {
          throw new NotFoundException('Category not found');
        }
      }

      const slug = slugify(data.name, { lower: true, strict: true });

      const created = await this.prisma.work.create({
        data: {
          name: data.name,
          slug,
          description: data.description || '',
          categoryId: data.categoryId || '',
        },
      });

      return {
        message: 'Work discipline created successfully',
        work: created,
        works: await this.getAllWork(),
      };
    } catch (error) {
      this.logger.error('Error creating work discipline');
      throw error;
    }
  }

  async createWorkCategory(data: CreateWorkCategoryDto) {
    try {
      const slug = slugify(data.name, { lower: true, strict: true });

      const createdCategory = await this.prisma.workCategory.create({
        data: {
          name: data.name,
          description: data.description || '',
          slug,
        },
      });

      return {
        message: 'Work category created successfully',
        category: createdCategory,
        categories: await this.getWorkCategories(),
      };
    } catch (error) {
      this.logger.error('Error creating work category', error);
      throw error;
    }
  }
}
