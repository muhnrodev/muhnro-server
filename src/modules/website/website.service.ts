import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ENTRY_DEFINITIONS,
  resolveEntryBindings,
} from '@muhnrodev/muhnro-ui/schema';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ArticleViewer } from '../content/article/article.access.js';
import { EntryService, TEMPLATE_BY_TYPE } from '../entry/entry.service.js';
import {
  CreateWebsiteDto,
  UpdateWebsiteDto,
} from './dto/create-website.dto.js';

const normaliseDomain = (input: string) => {
  const raw = input.trim();
  const withProtocol = /^https?:\/\//i.test(raw)
    ? raw
    : `${/^(localhost|127\.0\.0\.1)(:|$)/i.test(raw) ? 'http' : 'https'}://${raw}`;

  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new BadRequestException('Enter a domain like muhnro.com');
  }

  if (!url.hostname.includes('.') && url.hostname !== 'localhost') {
    throw new BadRequestException('Enter a domain like muhnro.com');
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new BadRequestException('Enter just the domain, without a page path');
  }

  return url.origin;
};

@Injectable()
export class WebsiteService {
  private readonly logger = new Logger(WebsiteService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly entries: EntryService,
  ) {}

  async getAllWebsites() {
    try {
      const websites = await this.prisma.website.findMany({
        include: {
          pages: true,
        },
        orderBy: { name: 'asc' },
      });
      return websites;
    } catch (error) {
      this.logger.error('Error fetching websites', error);
      throw error;
    }
  }

  async getWebsiteById(id: string) {
    try {
      const website = await this.prisma.website.findUnique({
        where: { id },
        include: {
          pages: {
            orderBy: { name: 'asc' },
            include: { _count: { select: { blocks: true, components: true } } },
          },
        },
      });

      if (!website) {
        this.logger.warn(`Website with ID ${id} not found`);
        throw new NotFoundException(`Website with ID ${id} not found`);
      }

      return website;
    } catch (error) {
      this.logger.error(`Error fetching website with ID ${id}`, error);
      throw error;
    }
  }

  async createWebsite(data: CreateWebsiteDto, createdBy: string) {
    try {
      const domain = normaliseDomain(data.domain);
      const taken = await this.prisma.website.findFirst({ where: { domain } });
      if (taken) {
        throw new ConflictException(`${taken.name} already uses ${domain}`);
      }

      const website = await this.prisma.website.create({
        data: {
          name: data.name.trim(),
          description: data.description?.trim() ?? '',
          domain,
          createdBy,
          updatedBy: createdBy,
        },
      });

      const websites = await this.getAllWebsites();

      return { message: 'Website created', website, websites };
    } catch (error) {
      this.logger.error('Error creating website', error);
      throw error;
    }
  }

  async getWebsiteContentById(id: string) {
    try {
      const website = await this.prisma.website.findUnique({
        where: { id },
        include: {
          pages: {
            include: {
              components: {
                include: {
                  component: true,
                  values: {
                    include: {
                      field: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (!website) {
        this.logger.warn(`Website with ID ${id} not found`);
        throw new NotFoundException(`Website with ID ${id} not found`);
      }

      const data = {
        name: website.name,
        domain: website.domain,
        id: website.id,
        version: website.version,
        pages: website.pages.map((page) => ({
          id: page.id,
          name: page.name,
          slug: page.slug,
          components: page.components.map((component) => ({
            id: component.id,
            key: component.key,
            active: component.active,
            componentId: component.componentId,
            fields: component.values.map((value) => ({
              fieldId: value.fieldId,
              label: value.field.label,
              value: value.value,
            })),
          })),
        })),
      };

      return data;
    } catch (error) {
      this.logger.error(`Error fetching website content with ID ${id}`, error);
      throw error;
    }
  }

  async incrementWebsiteVersion(id: string) {
    try {
      const website = await this.prisma.website.findUnique({
        where: { id },
      });

      if (!website) {
        this.logger.warn(`Website with ID ${id} not found`);
        throw new NotFoundException(`Website with ID ${id} not found`);
      }

      const updatedWebsite = await this.prisma.website.update({
        where: { id },
        data: {
          version: website.version + 1,
        },
      });

      return updatedWebsite;
    } catch (error) {
      this.logger.error(
        `Error incrementing version for website with ID ${id}`,
        error,
      );
      throw error;
    }
  }

  async getPublishedPages(websiteId: string) {
    return this.prisma.webpage.findMany({
      where: { websiteId, slug: { not: null }, template: null },
      select: { slug: true, name: true, updatedAt: true },
      orderBy: { name: 'asc' },
    });
  }

  async getPublishedPage(websiteId: string, slug: string) {
    const page = await this.prisma.webpage.findFirst({
      where: { websiteId, slug, template: null },
      select: {
        id: true,
        name: true,
        slug: true,
        seoTitle: true,
        seoDescription: true,
        updatedAt: true,
        blocks: {
          where: { hidden: false },
          orderBy: { order: 'asc' },
          select: { id: true, type: true, props: true },
        },
      },
    });

    if (!page) {
      throw new NotFoundException('Page not found');
    }

    return page;
  }

  async getFeed(query: Record<string, unknown>) {
    return this.entries.feed(this.entries.parseFeedQuery(query));
  }

  async getEntrySlugs(websiteId: string, typeParam: string) {
    const type = this.entries.parseType(typeParam);
    const template = await this.prisma.webpage.findFirst({
      where: { websiteId, template: TEMPLATE_BY_TYPE[type] },
      select: { id: true },
    });
    if (!template) return [];
    return this.entries.publishedSlugs(type);
  }

  async getEntryPage(
    websiteId: string,
    typeParam: string,
    slug: string,
    viewer?: ArticleViewer,
  ) {
    const type = this.entries.parseType(typeParam);
    const label = ENTRY_DEFINITIONS[type].label;

    const page = await this.prisma.webpage.findFirst({
      where: { websiteId, template: TEMPLATE_BY_TYPE[type] },
      select: {
        id: true,
        name: true,
        updatedAt: true,
        blocks: {
          where: { hidden: false },
          orderBy: { order: 'asc' },
          select: { id: true, type: true, props: true },
        },
      },
    });
    if (!page) {
      throw new NotFoundException(
        `This website has no ${label.toLowerCase()} page yet`,
      );
    }

    const entry = await this.entries.get(type, slug, {
      publishedOnly: true,
      viewer,
    });
    if (!entry) {
      throw new NotFoundException(`${label} not found`);
    }

    const blocks = resolveEntryBindings(
      page.blocks.map((block) => ({
        id: block.id,
        type: block.type,
        props: (block.props ?? {}) as Record<string, unknown>,
      })),
      entry,
    );

    return {
      page: { id: page.id, name: page.name, updatedAt: page.updatedAt },
      seo: {
        title: entry.seoTitle ?? entry.title,
        description: entry.seoDescription ?? null,
      },
      entry,
      blocks,
    };
  }

  async updateWebsite(data: UpdateWebsiteDto, updatedBy: string) {
    const existing = await this.prisma.website.findUnique({
      where: { id: data.id },
    });
    if (!existing) {
      throw new NotFoundException('Website not found');
    }

    const domain = normaliseDomain(data.domain);
    const taken = await this.prisma.website.findFirst({
      where: { domain, id: { not: data.id } },
    });
    if (taken) {
      throw new ConflictException(`${taken.name} already uses ${domain}`);
    }

    await this.prisma.website.update({
      where: { id: data.id },
      data: {
        name: data.name.trim(),
        description: data.description?.trim() ?? '',
        domain,
        updatedBy,
        version: { increment: 1 },
      },
    });

    const website = await this.getWebsiteById(data.id);

    const websites = await this.getAllWebsites();

    return { message: 'Website updated', website, websites };
  }
}
