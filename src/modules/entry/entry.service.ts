import { BadRequestException, Injectable } from '@nestjs/common';
import {
  entryPath,
  FEED_SOURCES,
  isEntryType,
  type EntryData,
  type EntryType,
  type FeedItem,
  type FeedSource,
} from '@muhnrodev/muhnro-ui/schema';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { TipTapNode } from '../content/content.util.js';
import {
  bodyImageUrls,
  canReadArticle,
  previewContent,
  type ArticleViewer,
} from '../content/article/article.access.js';
import { publicChart, withChartData } from '../content/report/report.chart.js';

export type PageTemplateValue =
  'PROJECT' | 'ARTICLE' | 'REPORT' | 'NEWS' | 'SERVICE';

export const TEMPLATE_BY_TYPE: Record<EntryType, PageTemplateValue> = {
  project: 'PROJECT',
  article: 'ARTICLE',
  report: 'REPORT',
  news: 'NEWS',
  service: 'SERVICE',
};

export const typeFromTemplate = (
  template: string | null | undefined,
): EntryType | undefined =>
  (Object.keys(TEMPLATE_BY_TYPE) as EntryType[]).find(
    (type) => TEMPLATE_BY_TYPE[type] === template,
  );

export type EntrySummary = {
  id: string;
  slug: string;
  title: string;
  published: boolean;
  updatedAt: Date;
};

const names = (list: string[]) => {
  const clean = list.map((name) => name.trim()).filter(Boolean);
  if (clean.length <= 1) return clean[0] ?? '';
  return `${clean.slice(0, -1).join(', ')} and ${clean[clean.length - 1]}`;
};

const image = (url?: string | null, alt?: string | null) =>
  url ? { imageUrl: url, ...(alt ? { altText: alt } : {}) } : undefined;

const minutes = (value: number) =>
  value > 0 ? `${value} min read` : undefined;

const iso = (value?: Date | null) => (value ? value.toISOString() : undefined);

const referenceText = (
  style: 'NONE' | 'REFERENCES' | 'ENDNOTES',
  rows: {
    title: string;
    publisher: string | null;
    locator: string | null;
    annotation: string | null;
    url: string | null;
  }[],
) => {
  if (style === 'NONE' || !rows.length) return undefined;
  return rows
    .map((row, index) => {
      const text = [
        row.publisher,
        row.title,
        row.locator,
        row.annotation,
        row.url,
      ]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(', ');
      return style === 'ENDNOTES' ? `${index + 1}. ${text}` : text;
    })
    .join('\n');
};

export type FeedQuery = {
  source: FeedSource;
  count: number;
  industryIds: string[];
  tagIds: string[];
  categoryIds: string[];
  pinned: string[];
};

const MAX_FEED = 24;

const idList = (value: unknown) =>
  (typeof value === 'string'
    ? value.split(',')
    : Array.isArray(value)
      ? value
      : []
  )
    .map((id) => String(id).trim())
    .filter(Boolean)
    .slice(0, 50);

const tagItems = (names: string[]) =>
  names.map((name) => ({
    label: name,
    value: name.toLowerCase().replace(/\s+/g, '-'),
  }));

@Injectable()
export class EntryService {
  constructor(private readonly prisma: PrismaService) {}

  parseType(value: string): EntryType {
    if (!isEntryType(value)) {
      throw new BadRequestException(
        'Type must be project, article, report, news or service',
      );
    }
    return value;
  }

  private liveContent() {
    const now = new Date();
    return {
      isDeleted: false,
      status: 'PUBLISHED' as const,
      AND: [
        { OR: [{ publishedAt: null }, { publishedAt: { lte: now } }] },
        { OR: [{ unpublishedAt: null }, { unpublishedAt: { gt: now } }] },
      ],
    };
  }

  async list(type: EntryType, search = ''): Promise<EntrySummary[]> {
    const q = search.trim();
    const take = 50;

    switch (type) {
      case 'project': {
        const rows = await this.prisma.project.findMany({
          where: {
            isDeleted: false,
            ...(q
              ? { title: { contains: q, mode: 'insensitive' as const } }
              : {}),
          },
          select: {
            id: true,
            slug: true,
            title: true,
            publishStatus: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: 'desc' },
          take,
        });
        return rows.map((row) => ({
          id: row.id,
          slug: row.slug,
          title: row.title,
          published: row.publishStatus === 'PUBLISHED',
          updatedAt: row.updatedAt,
        }));
      }
      case 'article': {
        const rows = await this.prisma.article.findMany({
          where: {
            isDeleted: false,
            ...(q
              ? { title: { contains: q, mode: 'insensitive' as const } }
              : {}),
          },
          select: {
            articleId: true,
            slug: true,
            title: true,
            status: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: 'desc' },
          take,
        });
        return rows.map((row) => ({
          id: row.articleId,
          slug: row.slug,
          title: row.title,
          published: row.status === 'PUBLISHED',
          updatedAt: row.updatedAt,
        }));
      }
      case 'report': {
        const rows = await this.prisma.report.findMany({
          where: {
            isDeleted: false,
            ...(q
              ? { title: { contains: q, mode: 'insensitive' as const } }
              : {}),
          },
          select: {
            reportId: true,
            slug: true,
            title: true,
            status: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: 'desc' },
          take,
        });
        return rows.map((row) => ({
          id: row.reportId,
          slug: row.slug,
          title: row.title,
          published: row.status === 'PUBLISHED',
          updatedAt: row.updatedAt,
        }));
      }
      case 'news': {
        const rows = await this.prisma.news.findMany({
          where: {
            isDeleted: false,
            ...(q
              ? { title: { contains: q, mode: 'insensitive' as const } }
              : {}),
          },
          select: {
            newsId: true,
            slug: true,
            title: true,
            status: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: 'desc' },
          take,
        });
        return rows.map((row) => ({
          id: row.newsId,
          slug: row.slug,
          title: row.title,
          published: row.status === 'PUBLISHED',
          updatedAt: row.updatedAt,
        }));
      }
      case 'service': {
        const rows = await this.prisma.service.findMany({
          where: {
            isDeleted: false,
            ...(q
              ? { name: { contains: q, mode: 'insensitive' as const } }
              : {}),
          },
          select: {
            id: true,
            slug: true,
            name: true,
            publishStatus: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: 'desc' },
          take,
        });
        return rows.map((row) => ({
          id: row.id,
          slug: row.slug,
          title: row.name,
          published: row.publishStatus === 'PUBLISHED',
          updatedAt: row.updatedAt,
        }));
      }
    }
  }

  parseFeedQuery(query: Record<string, unknown>): FeedQuery {
    const source = String(query.source ?? '');
    if (!(FEED_SOURCES as readonly string[]).includes(source)) {
      throw new BadRequestException(
        `Source must be one of ${FEED_SOURCES.join(', ')}`,
      );
    }
    const count = Math.min(Math.max(Number(query.count) || 6, 1), MAX_FEED);
    return {
      source: source as FeedSource,
      count,
      industryIds: idList(query.industryIds),
      tagIds: idList(query.tagIds),
      categoryIds: idList(query.categoryIds),
      pinned: idList(query.pinned),
    };
  }

  async feed(query: FeedQuery): Promise<FeedItem[]> {
    switch (query.source) {
      case 'projects':
        return this.projectFeed(query);
      case 'articles':
        return this.articleFeed(query);
      case 'reports':
        return this.reportFeed(query);
      default:
        return [];
    }
  }

  private async projectFeed(query: FeedQuery): Promise<FeedItem[]> {
    const base = { isDeleted: false, publishStatus: 'PUBLISHED' as const };
    const filters = {
      ...(query.industryIds.length
        ? { industries: { some: { industryId: { in: query.industryIds } } } }
        : {}),
      ...(query.tagIds.length
        ? { tags: { some: { tagId: { in: query.tagIds } } } }
        : {}),
      ...(query.categoryIds.length
        ? { categoryId: { in: query.categoryIds } }
        : {}),
    };
    const include = {
      client: { select: { name: true } },
      category: { select: { name: true } },
      tags: { include: { tag: { select: { name: true } } } },
    };
    const [pinned, latest] = await Promise.all([
      this.prisma.project.findMany({
        where: { ...base, id: { in: query.pinned } },
        include,
      }),
      this.prisma.project.findMany({
        where: { ...base, ...filters, id: { notIn: query.pinned } },
        include,
        orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
        take: query.count,
      }),
    ]);
    const ordered = [
      ...query.pinned.flatMap((id) => pinned.filter((row) => row.id === id)),
      ...latest,
    ];
    return ordered.slice(0, query.count).map((row) => ({
      id: row.id,
      title: row.title,
      caption: row.heroDescription ?? undefined,
      href: entryPath('project', row.slug),
      image: image(row.heroImageUrl, row.heroImageAlt ?? row.title),
      date: iso(row.publishedAt),
      tags: tagItems(row.tags.map((item) => item.tag.name)),
      category: row.category?.name,
      meta: row.client?.name,
    }));
  }

  private async articleFeed(query: FeedQuery): Promise<FeedItem[]> {
    const base = this.liveContent();
    const filters = {
      ...(query.industryIds.length
        ? { industryId: { in: query.industryIds } }
        : {}),
      ...(query.tagIds.length
        ? { tags: { some: { tagId: { in: query.tagIds } } } }
        : {}),
    };
    const include = {
      industry: { select: { name: true } },
      topics: { include: { topic: { select: { name: true } } } },
      tags: { include: { tag: { select: { name: true } } } },
      authors: {
        orderBy: { order: 'asc' as const },
        include: { author: { select: { fullName: true, avatarImage: true } } },
      },
    };
    const [pinned, latest] = await Promise.all([
      this.prisma.article.findMany({
        where: { ...base, articleId: { in: query.pinned } },
        include,
      }),
      this.prisma.article.findMany({
        where: { ...base, ...filters, articleId: { notIn: query.pinned } },
        include,
        orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
        take: query.count,
      }),
    ]);
    const ordered = [
      ...query.pinned.flatMap((id) =>
        pinned.filter((row) => row.articleId === id),
      ),
      ...latest,
    ];
    return ordered.slice(0, query.count).map((row) => ({
      id: row.articleId,
      title: row.title,
      caption: row.summary ?? row.subtitle ?? undefined,
      href: entryPath('article', row.slug),
      image: image(row.featuredImage, row.featuredImageAlt ?? row.title),
      date: iso(row.publishedAt ?? row.updatedAt),
      tags: tagItems(row.tags.map((item) => item.tag.name)),
      category: row.industry?.name ?? row.topics[0]?.topic.name,
      author:
        names(row.authors.map((item) => item.author.fullName)) || undefined,
      authorImage: row.authors[0]?.author.avatarImage ?? undefined,
      readingTime: row.readingTime > 0 ? row.readingTime : undefined,
    }));
  }

  private async reportFeed(query: FeedQuery): Promise<FeedItem[]> {
    const base = this.liveContent();
    const filters = {
      ...(query.industryIds.length
        ? { industries: { some: { industryId: { in: query.industryIds } } } }
        : {}),
      ...(query.tagIds.length
        ? { tags: { some: { tagId: { in: query.tagIds } } } }
        : {}),
    };
    const include = {
      industries: { include: { industry: { select: { name: true } } } },
      topics: { include: { topic: { select: { name: true } } } },
      tags: { include: { tag: { select: { name: true } } } },
      authors: {
        orderBy: { order: 'asc' as const },
        include: { author: { select: { fullName: true, avatarImage: true } } },
      },
    };
    const [pinned, latest] = await Promise.all([
      this.prisma.report.findMany({
        where: { ...base, reportId: { in: query.pinned } },
        include,
      }),
      this.prisma.report.findMany({
        where: { ...base, ...filters, reportId: { notIn: query.pinned } },
        include,
        orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
        take: query.count,
      }),
    ]);
    const ordered = [
      ...query.pinned.flatMap((id) =>
        pinned.filter((row) => row.reportId === id),
      ),
      ...latest,
    ];
    return ordered.slice(0, query.count).map((row) => ({
      id: row.reportId,
      title: row.title,
      caption: row.abstract ?? row.subtitle ?? undefined,
      href: entryPath('report', row.slug),
      image: image(row.featuredImage, row.featuredImageAlt ?? row.title),
      date: iso(row.publishedAt ?? row.updatedAt),
      tags: tagItems(row.tags.map((item) => item.tag.name)),
      category: row.industries[0]?.industry.name ?? row.topics[0]?.topic.name,
      author:
        names(row.authors.map((item) => item.author.fullName)) || undefined,
      authorImage: row.authors[0]?.author.avatarImage ?? undefined,
      readingTime: row.readingTime > 0 ? row.readingTime : undefined,
    }));
  }

  async publishedSlugs(type: EntryType) {
    switch (type) {
      case 'project':
        return this.prisma.project.findMany({
          where: { isDeleted: false, publishStatus: 'PUBLISHED' },
          select: { slug: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
        });
      case 'article':
        return this.prisma.article.findMany({
          where: this.liveContent(),
          select: { slug: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
        });
      case 'report':
        return this.prisma.report.findMany({
          where: this.liveContent(),
          select: { slug: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
        });
      case 'news':
        return this.prisma.news.findMany({
          where: this.liveContent(),
          select: { slug: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
        });
      case 'service':
        return this.prisma.service.findMany({
          where: { isDeleted: false, publishStatus: 'PUBLISHED' },
          select: { slug: true, updatedAt: true },
          orderBy: { updatedAt: 'desc' },
        });
    }
  }

  async get(
    type: EntryType,
    slug: string,
    options: { publishedOnly: boolean; viewer?: ArticleViewer },
  ): Promise<EntryData | null> {
    switch (type) {
      case 'project':
        return this.project(slug, options.publishedOnly);
      case 'article':
        return this.article(slug, options.publishedOnly, options.viewer);
      case 'report':
        return this.report(slug, options.publishedOnly, options.viewer);
      case 'news':
        return this.news(slug, options.publishedOnly);
      case 'service':
        return this.service(slug, options.publishedOnly);
    }
  }

  private async project(
    slug: string,
    publishedOnly: boolean,
  ): Promise<EntryData | null> {
    const row = await this.prisma.project.findFirst({
      where: {
        slug,
        isDeleted: false,
        ...(publishedOnly ? { publishStatus: 'PUBLISHED' as const } : {}),
      },
      include: {
        client: { select: { name: true } },
        category: { select: { name: true } },
        industries: {
          orderBy: { order: 'asc' },
          include: { industry: { select: { name: true } } },
        },
        locations: {
          orderBy: { order: 'asc' },
          include: { location: { select: { name: true } } },
        },
        tags: { include: { tag: { select: { name: true } } } },
        images: {
          where: { slot: 'GALLERY' },
          orderBy: { order: 'asc' },
          include: { media: { select: { url: true } } },
        },
      },
    });
    if (!row) return null;

    return {
      type: 'project',
      id: row.id,
      slug: row.slug,
      title: row.title,
      seoTitle: row.seoTitle ?? undefined,
      seoDescription: row.seoDescription ?? row.heroDescription ?? undefined,
      fields: {
        title: row.title,
        summary: row.heroDescription ?? undefined,
        heroImage: image(row.heroImageUrl, row.heroImageAlt ?? row.title),
        introLead: row.introLead ?? undefined,
        introBody: row.introBody ?? undefined,
        story: row.story ?? undefined,
        clientContext: row.clientContext ?? undefined,
        client: row.client?.name,
        category: row.category?.name,
        industries: row.industries.map((item) => item.industry.name),
        locations: row.locations.map((item) => item.location.name),
        tags: row.tags.map((item) => item.tag.name),
        startDate: iso(row.startDate),
        endDate: iso(row.endDate),
        url: entryPath('project', row.slug),
        images: row.images
          .filter((item) => item.media?.url)
          .map((item) => ({
            imageUrl: item.media.url,
            altText: item.altText ?? undefined,
            caption: item.caption ?? undefined,
          })),
      },
    };
  }

  private async article(
    slug: string,
    publishedOnly: boolean,
    viewer?: ArticleViewer,
  ): Promise<EntryData | null> {
    const row = await this.prisma.article.findFirst({
      where: publishedOnly
        ? { slug, ...this.liveContent() }
        : { slug, isDeleted: false },
      include: {
        industry: { select: { name: true } },
        tags: { include: { tag: { select: { name: true } } } },
        topics: { include: { topic: { select: { name: true } } } },
        authors: {
          orderBy: { order: 'asc' },
          include: {
            author: {
              select: {
                fullName: true,
                jobTitle: true,
                avatarImage: true,
                bio: true,
              },
            },
          },
        },
        images: { orderBy: { sequence: 'asc' } },
        resources: { orderBy: { order: 'asc' } },
        references: { orderBy: { order: 'asc' } },
      },
    });
    if (!row) return null;

    const locked = publishedOnly && !canReadArticle(row, viewer);
    const body = locked
      ? previewContent(row.content as TipTapNode, row.previewParagraphs)
      : (row.content as TipTapNode);
    const shown = bodyImageUrls(body);
    const images = locked
      ? row.images.filter((item) => shown.has(item.url))
      : row.images;
    const lead = row.authors[0]?.author;

    return {
      type: 'article',
      id: row.articleId,
      slug: row.slug,
      title: row.title,
      seoTitle: row.seoTitle ?? undefined,
      seoDescription: row.seoDescription ?? row.summary ?? undefined,
      fields: {
        title: row.title,
        subtitle: row.subtitle ?? undefined,
        summary: row.summary ?? undefined,
        featuredImage: image(
          row.featuredImage,
          row.featuredImageAlt ?? row.title,
        ),
        authors:
          names(row.authors.map((item) => item.author.fullName)) || undefined,
        author: lead?.fullName,
        authorRole: lead?.jobTitle ?? undefined,
        authorImage: image(lead?.avatarImage, lead?.fullName),
        authorBio: lead?.bio ?? undefined,
        references: locked
          ? undefined
          : referenceText(row.referenceStyle, row.references),
        color: row.backgroundColor ?? undefined,
        publishedAt: iso(row.publishedAt),
        readingTime: minutes(row.readingTime),
        industry: row.industry?.name,
        topics: row.topics.map((item) => item.topic.name),
        tags: row.tags.map((item) => item.tag.name),
        body,
        url: entryPath('article', row.slug),
        images: images.map((item) => ({
          imageUrl: item.url,
          altText: item.altText ?? undefined,
          caption: item.caption ?? undefined,
          credit: item.credit ?? undefined,
        })),
        resources: locked
          ? []
          : row.resources.map((item) => ({
              resourceId: item.resourceId,
              fileName: item.fileName,
              title: item.title,
              size: item.size,
              mimeType: item.mimeType,
              url: item.url,
            })),
        backgroundColor: row.backgroundColor ?? undefined,
        accentColor: row.accentColor ?? undefined,
        access: row.access,
        locked,
        includedInMembership: row.includedInMembership,
        oneTimePrice:
          row.allowOneTimeRead && row.oneTimePrice
            ? Number(row.oneTimePrice)
            : undefined,
        currency: row.currency,
      },
    };
  }

  private async report(
    slug: string,
    publishedOnly: boolean,
    viewer?: ArticleViewer,
  ): Promise<EntryData | null> {
    const row = await this.prisma.report.findFirst({
      where: publishedOnly
        ? { slug, ...this.liveContent() }
        : { slug, isDeleted: false },
      include: {
        industries: { include: { industry: { select: { name: true } } } },
        tags: { include: { tag: { select: { name: true } } } },
        topics: { include: { topic: { select: { name: true } } } },
        authors: {
          orderBy: { order: 'asc' },
          include: {
            author: {
              select: {
                fullName: true,
                jobTitle: true,
                avatarImage: true,
                bio: true,
              },
            },
          },
        },
        images: { orderBy: { sequence: 'asc' } },
        files: { orderBy: { order: 'asc' } },
        references: { orderBy: { order: 'asc' } },
        charts: {
          orderBy: { order: 'asc' },
          select: {
            key: true,
            kind: true,
            interactive: true,
            title: true,
            subtitle: true,
            description: true,
            source: true,
            columns: true,
            rows: true,
          },
        },
      },
    });
    if (!row) return null;

    const locked = publishedOnly && !canReadArticle(row, viewer);
    const content = locked
      ? previewContent(row.content as TipTapNode, row.previewParagraphs)
      : (row.content as TipTapNode);
    const body = withChartData(
      content,
      new Map(row.charts.map((chart) => [chart.key, publicChart(chart)])),
    );
    const shown = bodyImageUrls(body);
    const images = locked
      ? row.images.filter((item) => shown.has(item.url))
      : row.images;
    const lead = row.authors[0]?.author;

    return {
      type: 'report',
      id: row.reportId,
      slug: row.slug,
      title: row.title,
      seoTitle: row.seoTitle ?? undefined,
      seoDescription: row.seoDescription ?? row.abstract ?? undefined,
      fields: {
        title: row.title,
        subtitle: row.subtitle ?? undefined,
        summary: row.abstract ?? undefined,
        featuredImage: image(
          row.featuredImage,
          row.featuredImageAlt ?? row.title,
        ),
        authors:
          names(row.authors.map((item) => item.author.fullName)) || undefined,
        author: lead?.fullName,
        authorRole: lead?.jobTitle ?? undefined,
        authorImage: image(lead?.avatarImage, lead?.fullName),
        authorBio: lead?.bio ?? undefined,
        references: locked
          ? undefined
          : referenceText(row.referenceStyle, row.references),
        color: row.backgroundColor ?? undefined,
        publishedAt: iso(row.publishedAt),
        readingTime: minutes(row.readingTime),
        industry:
          names(row.industries.map((item) => item.industry.name)) || undefined,
        topics: row.topics.map((item) => item.topic.name),
        tags: row.tags.map((item) => item.tag.name),
        body,
        url: entryPath('report', row.slug),
        images: images.map((item) => ({
          imageUrl: item.url,
          altText: item.altText ?? undefined,
          caption: item.caption ?? undefined,
          credit: item.credit ?? undefined,
        })),
        resources: locked
          ? []
          : row.files.map((item) => ({
              resourceId: item.fileId,
              fileName: item.fileName,
              title: item.title,
              size: item.size,
              mimeType: item.mimeType,
              url: item.url,
            })),
        backgroundColor: row.backgroundColor ?? undefined,
        accentColor: row.accentColor ?? undefined,
        access: row.access,
        locked,
        includedInMembership: row.includedInMembership,
        oneTimePrice:
          row.allowOneTimeRead && row.oneTimePrice
            ? Number(row.oneTimePrice)
            : undefined,
        currency: row.currency,
      },
    };
  }

  private async news(
    slug: string,
    publishedOnly: boolean,
  ): Promise<EntryData | null> {
    const row = await this.prisma.news.findFirst({
      where: publishedOnly
        ? { slug, ...this.liveContent() }
        : { slug, isDeleted: false },
      include: {
        industry: { select: { name: true } },
        tags: { include: { tag: { select: { name: true } } } },
        topics: { include: { topic: { select: { name: true } } } },
        authors: {
          orderBy: { order: 'asc' },
          include: { author: { select: { fullName: true } } },
        },
      },
    });
    if (!row) return null;

    return {
      type: 'news',
      id: row.newsId,
      slug: row.slug,
      title: row.title,
      seoTitle: row.seoTitle ?? undefined,
      seoDescription: row.seoDescription ?? row.summary ?? undefined,
      fields: {
        title: row.title,
        summary: row.summary ?? undefined,
        featuredImage: image(
          row.featuredImage,
          row.featuredImageAlt ?? row.title,
        ),
        authors:
          names(row.authors.map((item) => item.author.fullName)) || undefined,
        publishedAt: iso(row.publishedAt),
        readingTime: minutes(row.readingTime),
        industry: row.industry?.name,
        topics: row.topics.map((item) => item.topic.name),
        tags: row.tags.map((item) => item.tag.name),
        body: row.content,
        url: entryPath('news', row.slug),
      },
    };
  }

  private async service(
    slug: string,
    publishedOnly: boolean,
  ): Promise<EntryData | null> {
    const row = await this.prisma.service.findFirst({
      where: {
        slug,
        isDeleted: false,
        ...(publishedOnly ? { publishStatus: 'PUBLISHED' as const } : {}),
      },
    });
    if (!row) return null;

    return {
      type: 'service',
      id: row.id,
      slug: row.slug,
      title: row.name,
      seoTitle: row.seoTitle ?? undefined,
      seoDescription: row.seoDescription ?? row.summary ?? undefined,
      fields: {
        title: row.name,
        tagline: row.tagline ?? undefined,
        summary: row.summary ?? undefined,
        description: row.description ?? undefined,
        audience: row.audience ?? undefined,
        heroImage: image(row.heroImageUrl, row.heroImageAlt ?? row.name),
        url: entryPath('service', row.slug),
      },
    };
  }
}
