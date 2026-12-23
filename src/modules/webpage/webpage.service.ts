import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ENTRY_DEFINITIONS,
  getBlockDefinition,
  validateBlockProps,
  type EntryType,
} from '@muhnrodev/muhnro-ui/schema';
import { Prisma } from 'src/generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  CreateWebpageComponentDto,
  CreateWebpageDto,
  EnsureTemplateDto,
  SavePageBlocksDto,
  UpdateWebpageDto,
} from './webpage.dto.js';

const MAX_PAGE_BYTES = 256 * 1024;
import { WebsiteService } from '../website/website.service.js';
import { GeneratorService } from '../../common/generator/generator.service.js';
import { TEMPLATE_BY_TYPE, typeFromTemplate } from '../entry/entry.service.js';

@Injectable()
export class WebpageService {
  private readonly logger = new Logger(WebpageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly websiteService: WebsiteService,
    private readonly generator: GeneratorService,
  ) {}

  async getAllWebpages() {
    try {
      const webpages = await this.prisma.webpage.findMany({
        include: {
          components: {
            include: {
              component: true,
              values: true,
            },
          },
        },
      });
      return webpages;
    } catch (error) {
      this.logger.error('Error fetching webpages', error);
      throw error;
    }
  }

  async getWebpageById(id: string) {
    try {
      const webpage = await this.prisma.webpage.findUnique({
        where: { id },
        include: {
          components: {
            include: {
              component: true,
              values: true,
            },
          },
          blocks: { orderBy: { order: 'asc' } },
        },
      });

      if (!webpage) {
        this.logger.warn(`Webpage with ID ${id} not found`);
        throw new NotFoundException(`Webpage with ID ${id} not found`);
      }

      return webpage;
    } catch (error) {
      this.logger.error(`Error fetching webpage with ID ${id}`, error);
      throw error;
    }
  }

  async createWebpage(data: CreateWebpageDto, createdBy: string) {
    try {
      const webpage = await this.prisma.webpage.create({
        data: {
          name: data.name,
          slug: data.slug,
          websiteId: data.websiteId,
          seoTitle: data.seoTitle || null,
          seoDescription: data.seoDescription || null,
          createdBy,
          updatedBy: createdBy,
        },
      });

      await this.websiteService.incrementWebsiteVersion(data.websiteId);

      const website = await this.websiteService.getWebsiteById(data.websiteId);

      return { message: 'Page created', webpage, website };
    } catch (error) {
      this.logger.error('Error creating webpage', error);
      this.rethrowSlugConflict(error);
      throw error;
    }
  }

  async ensureTemplate(data: EnsureTemplateDto, userId: string) {
    const type = data.template as EntryType;
    const template = TEMPLATE_BY_TYPE[type];

    const existing = await this.prisma.webpage.findFirst({
      where: { websiteId: data.websiteId, template },
    });
    if (existing) {
      return { message: 'Template ready', webpage: existing };
    }

    const webpage = await this.prisma.webpage.create({
      data: {
        websiteId: data.websiteId,
        name: `${ENTRY_DEFINITIONS[type].label} page`,
        slug: null,
        template,
        createdBy: userId,
        updatedBy: userId,
      },
    });

    await this.websiteService.incrementWebsiteVersion(data.websiteId);
    const website = await this.websiteService.getWebsiteById(data.websiteId);

    return { message: 'Template created', webpage, website };
  }

  async updateWebpage(data: UpdateWebpageDto, updatedBy: string) {
    try {
      const existing = await this.prisma.webpage.findUnique({
        where: { id: data.id },
        select: { template: true },
      });
      if (!existing) {
        throw new NotFoundException('Page not found');
      }

      const webpage = await this.prisma.webpage.update({
        where: { id: data.id },
        data: {
          name: data.name,
          slug: existing.template ? null : data.slug,
          websiteId: data.websiteId,
          seoTitle: data.seoTitle || null,
          seoDescription: data.seoDescription || null,
          updatedBy,
        },
      });

      await this.websiteService.incrementWebsiteVersion(data.websiteId);

      const website = await this.websiteService.getWebsiteById(data.websiteId);

      return { message: 'Page updated', webpage, website };
    } catch (error) {
      this.logger.error('Error updating webpage', error);
      this.rethrowSlugConflict(error);
      throw error;
    }
  }

  async deleteWebpage(id: string) {
    try {
      const webpage = await this.prisma.webpage.delete({
        where: { id },
      });

      await this.websiteService.incrementWebsiteVersion(webpage.websiteId);
      const website = await this.websiteService.getWebsiteById(
        webpage.websiteId,
      );

      return { message: 'Page deleted', website };
    } catch (error) {
      this.logger.error(`Error deleting webpage with ID ${id}`, error);
      throw error;
    }
  }

  async createWebpageComponent(data: CreateWebpageComponentDto) {
    try {
      const webpage = await this.prisma.webpage.findUnique({
        where: { id: data.webpageId },
      });

      if (!webpage) {
        this.logger.warn(`Webpage with ID ${data.webpageId} not found`);
        throw new NotFoundException(
          `Webpage with ID ${data.webpageId} not found`,
        );
      }

      const component = await this.prisma.component.findUnique({
        where: { id: data.componentId },
      });

      if (!component) {
        this.logger.warn(`Component with ID ${data.componentId} not found`);
        throw new NotFoundException(
          `Component with ID ${data.componentId} not found`,
        );
      }

      const webPageComponentKey = await this.generator.generatePageComponentKey(
        data.webpageId,
        data.componentId,
      );

      await this.prisma.$transaction(async (tx) => {
        const webpageComponent = await tx.pageComponent.create({
          data: {
            webpageId: data.webpageId,
            componentId: data.componentId,
            key: webPageComponentKey,
          },
        });

        for (const field of data.fields) {
          await tx.componentFieldValue.create({
            data: {
              pageComponentId: webpageComponent.id,
              fieldId: field.fieldId,
              value: field.value,
            },
          });
        }
      });

      const updatedWebpage = await this.getWebpageById(data.webpageId);

      await this.websiteService.incrementWebsiteVersion(
        updatedWebpage.websiteId,
      );

      return {
        message: 'Webpage component created successfully',
        updatedWebpage,
      };
    } catch (error) {
      this.logger.error('Error creating webpage component', error);
      throw error;
    }
  }

  private rethrowSlugConflict(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Another page on this website uses that URL');
    }
  }

  async getBlocks(webpageId: string) {
    const webpage = await this.prisma.webpage.findUnique({
      where: { id: webpageId },
      select: { id: true },
    });

    if (!webpage) {
      throw new NotFoundException('Page not found');
    }

    return this.prisma.pageBlock.findMany({
      where: { webpageId },
      orderBy: { order: 'asc' },
    });
  }

  async saveBlocks(webpageId: string, data: SavePageBlocksDto, userId: string) {
    const webpage = await this.prisma.webpage.findUnique({
      where: { id: webpageId },
      select: { id: true, websiteId: true, template: true },
    });

    if (!webpage) {
      throw new NotFoundException('Page not found');
    }

    const entryType = typeFromTemplate(webpage.template);

    const errors: {
      index: number;
      type: string;
      issues: { path: string; message: string }[];
    }[] = [];

    const cleaned = data.blocks.map((block, index) => {
      const definition = getBlockDefinition(block.type);

      if (!definition) {
        errors.push({
          index,
          type: block.type,
          issues: [{ path: '', message: `Unknown block type "${block.type}"` }],
        });
        return null;
      }

      const result = validateBlockProps(definition, block.props, { entryType });

      if (!result.valid) {
        errors.push({ index, type: block.type, issues: result.issues });
      }

      return {
        ...(block.id ? { id: block.id } : {}),
        webpageId,
        type: block.type,
        props: result.value as Prisma.InputJsonValue,
        order: index,
        hidden: block.hidden ?? false,
        createdBy: userId,
        updatedBy: userId,
      };
    });

    if (errors.length) {
      throw new BadRequestException({
        message:
          errors.length === 1
            ? '1 block needs attention before the page can be saved'
            : `${errors.length} blocks need attention before the page can be saved`,
        errors,
      });
    }

    const rows = cleaned.filter((row) => row !== null);

    if (Buffer.byteLength(JSON.stringify(rows)) > MAX_PAGE_BYTES) {
      throw new BadRequestException(
        'This page has too much content. Split it into more pages.',
      );
    }

    const ids = rows.map((row) => row.id).filter(Boolean);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('Two blocks share the same id');
    }

    const blocks = await this.prisma.$transaction(async (tx) => {
      await tx.pageBlock.deleteMany({ where: { webpageId } });
      if (rows.length) {
        await tx.pageBlock.createMany({ data: rows });
      }
      await tx.webpage.update({
        where: { id: webpageId },
        data: { updatedBy: userId },
      });
      return tx.pageBlock.findMany({
        where: { webpageId },
        orderBy: { order: 'asc' },
      });
    });

    await this.websiteService.incrementWebsiteVersion(webpage.websiteId);

    return { message: 'Page saved', blocks };
  }
}
