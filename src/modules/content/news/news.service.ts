import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import {
  toSlug,
  toContentSlug,
  EMPTY_DOC,
  isUniqueViolation,
  TipTapNode,
  countWords,
  readingMinutes,
  toDate,
} from '../content.util';
import { CreateNewsDto, UpdateNewsDto } from './news.dto';

const RELATED_ARTICLE = {
  select: { articleId: true, slug: true, title: true, status: true },
} as const;

const ADMIN_INCLUDE = {
  industry: true,
  relatedArticle: RELATED_ARTICLE,
  topics: { include: { topic: true } },
  tags: { include: { tag: true } },
  authors: { include: { author: true }, orderBy: { order: 'asc' } },
} satisfies Prisma.NewsInclude;

const LIST_SELECT = {
  newsId: true,
  slug: true,
  title: true,
  summary: true,
  status: true,
  publishedAt: true,
  scheduledPublish: true,
  readingTime: true,
  wordCount: true,
  featuredImage: true,
  featuredImageAlt: true,
  updatedAt: true,
  industry: { select: { name: true } },
  relatedArticle: RELATED_ARTICLE,
  tags: { select: { tag: { select: { tagId: true, name: true } } } },
  authors: {
    select: { author: { select: { authorId: true, fullName: true } } },
    orderBy: { order: 'asc' },
  },
} satisfies Prisma.NewsSelect;

const PUBLIC_SELECT = {
  newsId: true,
  slug: true,
  title: true,
  summary: true,
  content: true,
  publishedAt: true,
  readingTime: true,
  wordCount: true,
  featuredImage: true,
  featuredImageAlt: true,
  seoTitle: true,
  seoDescription: true,
  industry: { select: { name: true, code: true } },
  relatedArticle: { select: { slug: true, title: true, status: true } },
  topics: { select: { topic: { select: { name: true } } } },
  tags: { select: { tag: { select: { name: true } } } },
  authors: {
    select: {
      role: true,
      author: {
        select: { fullName: true, jobTitle: true, avatarImage: true },
      },
    },
    orderBy: { order: 'asc' },
  },
} satisfies Prisma.NewsSelect;

const published = () => ({
  isDeleted: false,
  status: 'PUBLISHED' as const,
  publishedAt: { lte: new Date() },
});

@Injectable()
export class NewsService {
  private readonly logger = new Logger(NewsService.name);

  constructor(private readonly prisma: PrismaService) {}

  getNews(userId: string, role: string) {
    return this.prisma.news.findMany({
      where: {
        isDeleted: false,
        ...(role === 'ADMIN' ? {} : { createdById: userId }),
      },
      select: LIST_SELECT,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getNewsById(newsId: string) {
    const news = await this.prisma.news.findFirst({
      where: { newsId, isDeleted: false },
      include: ADMIN_INCLUDE,
    });
    if (!news) throw new NotFoundException('News post not found');
    return news;
  }

  getPublishedNews() {
    return this.prisma.news.findMany({
      where: published(),
      select: LIST_SELECT,
      orderBy: { publishedAt: 'desc' },
    });
  }

  async getPublishedNewsBySlug(slug: string) {
    const news = await this.prisma.news.findFirst({
      where: { slug, ...published() },
      select: PUBLIC_SELECT,
    });
    if (!news) throw new NotFoundException('News post not found');
    return {
      ...news,
      relatedArticle:
        news.relatedArticle?.status === 'PUBLISHED'
          ? news.relatedArticle
          : null,
    };
  }

  async createNews(data: CreateNewsDto, userId: string) {
    try {
      const news = await this.prisma.news.create({
        data: {
          title: data.title.trim(),
          slug: data.slug ? toSlug(data.slug) : toContentSlug(data.title),
          content: EMPTY_DOC,
          createdById: userId,
        },
        include: ADMIN_INCLUDE,
      });
      return { message: 'News post created', news };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A news post with this URL already exists');
      }
      this.logger.error('Error creating news post', error);
      throw error;
    }
  }

  async updateNews(data: UpdateNewsDto) {
    const existing = await this.getNewsById(data.id);
    const id = data.id;

    const content = (data.content ?? existing.content) as TipTapNode;
    const status = data.status ?? existing.status;
    const wordCount = countWords(content);

    if (status === 'PUBLISHED') {
      this.checkPublishable({
        title: data.title ?? existing.title,
        featuredImage:
          data.featuredImage === undefined
            ? existing.featuredImage
            : data.featuredImage,
        featuredImageAlt:
          data.featuredImageAlt === undefined
            ? existing.featuredImageAlt
            : data.featuredImageAlt,
        wordCount,
      });
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.news.update({
          where: { newsId: id },
          data: {
            title: data.title?.trim() || undefined,
            slug: data.slug ? toSlug(data.slug) : undefined,
            summary: data.summary,
            content: data.content as Prisma.InputJsonValue | undefined,
            wordCount,
            readingTime: readingMinutes(wordCount),
            status: data.status,
            scheduledPublish: toDate(data.scheduledPublish),
            publishedAt:
              data.status === 'PUBLISHED' && !existing.publishedAt
                ? new Date()
                : undefined,
            unpublishedAt:
              data.status === 'PUBLISHED'
                ? null
                : data.status && existing.status === 'PUBLISHED'
                  ? new Date()
                  : undefined,
            featuredImage:
              data.featuredImage === undefined
                ? undefined
                : data.featuredImage.trim() || null,
            featuredImageAlt:
              data.featuredImageAlt === undefined
                ? undefined
                : data.featuredImageAlt.trim() || null,
            seoTitle: data.seoTitle,
            seoDescription: data.seoDescription,
            industryId:
              data.industryId === undefined
                ? undefined
                : data.industryId || null,
            relatedArticleId:
              data.relatedArticleId === undefined
                ? undefined
                : data.relatedArticleId || null,
          },
        });

        if (data.topicIds) {
          await tx.newsTopic.deleteMany({ where: { newsId: id } });
          await tx.newsTopic.createMany({
            data: [...new Set(data.topicIds)].map((topicId) => ({
              newsId: id,
              topicId,
            })),
          });
        }

        if (data.tagIds) {
          await tx.newsTag.deleteMany({ where: { newsId: id } });
          await tx.newsTag.createMany({
            data: [...new Set(data.tagIds)].map((tagId) => ({
              newsId: id,
              tagId,
            })),
          });
        }

        if (data.authors) {
          await tx.newsAuthor.deleteMany({ where: { newsId: id } });
          await tx.newsAuthor.createMany({
            data: data.authors.map((a, order) => ({
              newsId: id,
              authorId: a.authorId,
              role: a.role?.trim() || null,
              order,
            })),
          });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A news post with this URL already exists');
      }
      this.logger.error('Error updating news post', error);
      throw error;
    }

    return { message: 'News post saved', news: await this.getNewsById(id) };
  }

  async deleteNews(newsId: string) {
    await this.getNewsById(newsId);
    await this.prisma.news.update({
      where: { newsId },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        slug: `${newsId}-deleted`,
      },
    });
    return { message: 'News post deleted' };
  }

  private checkPublishable(news: {
    title: string;
    featuredImage?: string | null;
    featuredImageAlt?: string | null;
    wordCount: number;
  }) {
    const problems = [
      !news.title.trim() && 'a title',
      !news.featuredImage && 'a featured image',
      news.featuredImage &&
        !news.featuredImageAlt?.trim() &&
        'alt text for the featured image',
      !news.wordCount && 'body text',
    ].filter(Boolean);
    if (problems.length) {
      throw new BadRequestException(
        `Add ${problems.join(', ')} before publishing`,
      );
    }
  }
}
