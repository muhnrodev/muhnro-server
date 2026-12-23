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
  ArticleImageInput,
  ArticleResourceInput,
  CreateArticleDto,
  CreateAuthorDto,
  CreateTopicDto,
  UpdateArticleDto,
  UpdateAuthorDto,
} from './article.dto';
import {
  TipTapNode,
  walk,
  toSlug,
  toContentSlug,
  EMPTY_DOC,
  isUniqueViolation,
  countWords,
  readingMinutes,
  toDate,
} from '../content.util';
import {
  ArticleViewer,
  ImageDetails,
  bodyImageUrls,
  canReadArticle,
  previewContent,
  withImageDetails,
} from './article.access';

const ADMIN_INCLUDE = {
  industry: true,
  topics: { include: { topic: true } },
  tags: { include: { tag: true } },
  authors: { include: { author: true }, orderBy: { order: 'asc' } },
  references: { orderBy: { order: 'asc' } },
  images: { orderBy: { sequence: 'asc' } },
  resources: { orderBy: { order: 'asc' } },
} satisfies Prisma.ArticleInclude;

const PUBLIC_SELECT = {
  articleId: true,
  slug: true,
  title: true,
  subtitle: true,
  summary: true,
  content: true,
  referenceStyle: true,
  publishedAt: true,
  readingTime: true,
  wordCount: true,
  seoTitle: true,
  seoDescription: true,
  featuredImage: true,
  featuredImageAlt: true,
  backgroundColor: true,
  accentColor: true,
  access: true,
  includedInMembership: true,
  allowOneTimeRead: true,
  oneTimePrice: true,
  currency: true,
  previewParagraphs: true,
  images: {
    select: { url: true, altText: true, caption: true, credit: true },
    orderBy: { sequence: 'asc' },
  },
  resources: {
    select: {
      resourceId: true,
      title: true,
      url: true,
      mimeType: true,
      size: true,
    },
    orderBy: { order: 'asc' },
  },
  industry: { select: { name: true, code: true } },
  topics: { select: { topic: { select: { name: true } } } },
  tags: { select: { tag: { select: { name: true } } } },
  authors: {
    select: {
      role: true,
      author: {
        select: {
          fullName: true,
          jobTitle: true,
          bio: true,
          avatarImage: true,
        },
      },
    },
    orderBy: { order: 'asc' },
  },
  references: {
    select: {
      key: true,
      title: true,
      publisher: true,
      annotation: true,
      url: true,
      locator: true,
      publishedAt: true,
      accessedAt: true,
    },
    orderBy: { order: 'asc' },
  },
} satisfies Prisma.ArticleSelect;

const LIST_SELECT = {
  articleId: true,
  slug: true,
  title: true,
  summary: true,
  status: true,
  access: true,
  publishedAt: true,
  scheduledPublish: true,
  readingTime: true,
  wordCount: true,
  referenceStyle: true,
  updatedAt: true,
  featuredImage: true,
  featuredImageAlt: true,
  industry: { select: { name: true } },
  authors: {
    select: { author: { select: { authorId: true, fullName: true } } },
    orderBy: { order: 'asc' },
  },
  _count: { select: { references: true } },
} satisfies Prisma.ArticleSelect;

const MEDIA_ID = /\/media\/([^/?#]+)/;

const citationKeys = (doc: TipTapNode) => {
  const keys = new Set<string>();
  walk(doc, (node) => {
    if (node.type === 'citation' && typeof node.attrs?.key === 'string') {
      keys.add(node.attrs.key);
    }
  });
  return keys;
};

@Injectable()
export class ArticleService {
  private readonly logger = new Logger(ArticleService.name);

  constructor(private readonly prisma: PrismaService) {}

  getArticles(userId: string, role: string) {
    return this.prisma.article.findMany({
      where: {
        isDeleted: false,
        ...(role === 'ADMIN' ? {} : { createdById: userId }),
      },
      select: LIST_SELECT,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getArticleById(articleId: string) {
    const article = await this.prisma.article.findFirst({
      where: { articleId, isDeleted: false },
      include: ADMIN_INCLUDE,
    });
    if (!article) throw new NotFoundException('Article not found');
    return article;
  }

  getPublishedArticles() {
    return this.prisma.article.findMany({
      where: {
        isDeleted: false,
        status: 'PUBLISHED',
        publishedAt: { lte: new Date() },
      },
      select: LIST_SELECT,
      orderBy: { publishedAt: 'desc' },
    });
  }

  async getPublishedArticleBySlug(slug: string, viewer?: ArticleViewer) {
    const article = await this.prisma.article.findFirst({
      where: {
        slug,
        isDeleted: false,
        status: 'PUBLISHED',
        publishedAt: { lte: new Date() },
      },
      select: PUBLIC_SELECT,
    });
    if (!article) throw new NotFoundException('Article not found');
    if (canReadArticle(article, viewer)) return { ...article, locked: false };

    const content = previewContent(
      article.content as TipTapNode,
      article.previewParagraphs,
    );
    const shown = bodyImageUrls(content);
    return {
      ...article,
      locked: true,
      content: content as Prisma.JsonValue,
      images: article.images.filter((image) => shown.has(image.url)),
      resources: article.resources.map((file) => ({ ...file, url: null })),
    };
  }

  async createArticle(data: CreateArticleDto, userId: string) {
    try {
      const article = await this.prisma.article.create({
        data: {
          title: data.title.trim(),
          slug: data.slug ? toSlug(data.slug) : toContentSlug(data.title),
          content: EMPTY_DOC,
          createdById: userId,
        },
        include: ADMIN_INCLUDE,
      });
      return { message: 'Article created', article };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An article with this URL already exists');
      }
      this.logger.error('Error creating article', error);
      throw error;
    }
  }

  async updateArticle(data: UpdateArticleDto) {
    const existing = await this.getArticleById(data.id);
    const id = data.id;

    const images = data.images ?? existing.images;
    const content = withImageDetails(
      (data.content ?? existing.content) as TipTapNode,
      new Map(
        images.map((image): [string, ImageDetails] => [image.url, image]),
      ),
    );
    const references = data.references ?? existing.references;
    const referenceStyle = data.referenceStyle ?? existing.referenceStyle;
    const status = data.status ?? existing.status;
    const wordCount = countWords(content);

    this.checkCitations(content, references, referenceStyle);
    this.checkBodyImages(content, images);

    const imageRows = data.images && (await this.imageRows(id, data.images));
    const resourceRows =
      data.resources && (await this.resourceRows(id, data.resources));

    if (status === 'PUBLISHED') {
      this.checkPublishable({
        title: data.title ?? existing.title,
        summary: data.summary ?? existing.summary,
        featuredImage:
          data.featuredImage === undefined
            ? existing.featuredImage
            : data.featuredImage,
        featuredImageAlt:
          data.featuredImageAlt === undefined
            ? existing.featuredImageAlt
            : data.featuredImageAlt,
        authorCount: (data.authors ?? existing.authors).length,
        wordCount,
        imagesMissingAlt: images.filter((image) => !image.altText?.trim())
          .length,
        access: data.access ?? existing.access,
        includedInMembership:
          data.includedInMembership ?? existing.includedInMembership,
        allowOneTimeRead: data.allowOneTimeRead ?? existing.allowOneTimeRead,
        oneTimePrice: Number(
          data.oneTimePrice === undefined
            ? existing.oneTimePrice
            : data.oneTimePrice,
        ),
      });
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.article.update({
          where: { articleId: id },
          data: {
            title: data.title?.trim() || undefined,
            slug: data.slug ? toSlug(data.slug) : undefined,
            subtitle: data.subtitle,
            summary: data.summary,
            content:
              data.content || data.images
                ? (content as Prisma.InputJsonValue)
                : undefined,
            wordCount,
            readingTime: readingMinutes(wordCount),
            referenceStyle: data.referenceStyle,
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
            backgroundColor: data.backgroundColor,
            accentColor: data.accentColor,
            access: data.access,
            includedInMembership: data.includedInMembership,
            allowOneTimeRead: data.allowOneTimeRead,
            oneTimePrice: data.oneTimePrice,
            currency: data.currency,
            previewParagraphs: data.previewParagraphs,
            seoTitle: data.seoTitle,
            seoDescription: data.seoDescription,
            industryId:
              data.industryId === undefined
                ? undefined
                : data.industryId || null,
          },
        });

        if (data.topicIds) {
          await tx.articleTopic.deleteMany({ where: { articleId: id } });
          await tx.articleTopic.createMany({
            data: [...new Set(data.topicIds)].map((topicId) => ({
              articleId: id,
              topicId,
            })),
          });
        }

        if (data.tagIds) {
          await tx.articleTag.deleteMany({ where: { articleId: id } });
          await tx.articleTag.createMany({
            data: [...new Set(data.tagIds)].map((tagId) => ({
              articleId: id,
              tagId,
            })),
          });
        }

        if (data.authors) {
          await tx.articleAuthor.deleteMany({ where: { articleId: id } });
          await tx.articleAuthor.createMany({
            data: data.authors.map((a, order) => ({
              articleId: id,
              authorId: a.authorId,
              role: a.role?.trim() || null,
              order,
            })),
          });
        }

        if (data.references) {
          await tx.articleReference.deleteMany({ where: { articleId: id } });
          await tx.articleReference.createMany({
            data: data.references.map((r, order) => ({
              articleId: id,
              key: r.key,
              title: r.title.trim(),
              publisher: r.publisher?.trim() || null,
              annotation: r.annotation?.trim() || null,
              url: r.url?.trim() || null,
              locator: r.locator?.trim() || null,
              publishedAt: toDate(r.publishedAt) ?? null,
              accessedAt: toDate(r.accessedAt) ?? null,
              order,
            })),
          });
        }

        if (imageRows) {
          await tx.articleImage.deleteMany({ where: { articleId: id } });
          await tx.articleImage.createMany({ data: imageRows });
        }

        if (resourceRows) {
          await tx.articleResource.deleteMany({ where: { articleId: id } });
          await tx.articleResource.createMany({ data: resourceRows });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'An article with this URL already exists, or two sources share a key',
        );
      }
      this.logger.error('Error updating article', error);
      throw error;
    }

    return {
      message: 'Article saved',
      article: await this.getArticleById(id),
    };
  }

  async deleteArticle(articleId: string) {
    await this.getArticleById(articleId);

    await this.prisma.article.update({
      where: { articleId },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        slug: `${articleId}-deleted`,
      },
    });

    return { message: 'Article deleted' };
  }

  getTopics() {
    return this.prisma.topic.findMany({
      select: { topicId: true, name: true, description: true },
      orderBy: { name: 'asc' },
    });
  }

  async createTopic(data: CreateTopicDto) {
    const name = data.name.trim();
    if (!name) throw new BadRequestException('Give the topic a name');
    const existing = await this.prisma.topic.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { topicId: true, name: true, description: true },
    });
    if (existing) return existing;
    return this.prisma.topic.create({
      data: { name },
      select: { topicId: true, name: true, description: true },
    });
  }

  getAuthors() {
    return this.prisma.author.findMany({
      select: {
        authorId: true,
        fullName: true,
        email: true,
        jobTitle: true,
        bio: true,
        avatarImage: true,
        teamMemberId: true,
      },
      orderBy: { fullName: 'asc' },
    });
  }

  async createAuthor(data: CreateAuthorDto) {
    const fullName = data.fullName.trim();
    if (!fullName) throw new BadRequestException('Add the author’s name');

    if (data.teamMemberId) {
      const linked = await this.prisma.author.findUnique({
        where: { teamMemberId: data.teamMemberId },
      });
      if (linked) return linked;
    }

    try {
      return await this.prisma.author.create({
        data: {
          fullName,
          jobTitle: data.jobTitle?.trim() || null,
          email: data.email?.trim().toLowerCase() || null,
          bio: data.bio?.trim() || null,
          avatarImage: data.avatarImage?.trim() || null,
          teamMemberId: data.teamMemberId || null,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An author with this email already exists');
      }
      throw error;
    }
  }

  async updateAuthor(data: UpdateAuthorDto) {
    const fullName = data.fullName.trim();
    if (!fullName) throw new BadRequestException('Add the author’s name');

    const existing = await this.prisma.author.findUnique({
      where: { authorId: data.id },
    });
    if (!existing) throw new NotFoundException('Author not found');

    try {
      return await this.prisma.author.update({
        where: { authorId: data.id },
        data: {
          fullName,
          jobTitle: data.jobTitle?.trim() || null,
          email: data.email?.trim().toLowerCase() || null,
          bio: data.bio?.trim() || null,
          avatarImage: data.avatarImage?.trim() || null,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An author with this email already exists');
      }
      throw error;
    }
  }

  private async mediaByUrl(urls: string[]) {
    const ids = new Map(urls.map((url) => [url, MEDIA_ID.exec(url)?.[1]]));
    const rows = await this.prisma.media.findMany({
      where: {
        id: { in: [...ids.values()].filter((id) => id !== undefined) },
        isDeleted: false,
      },
      select: {
        id: true,
        url: true,
        path: true,
        size: true,
        mimeType: true,
        originalName: true,
      },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return (url: string) => {
      const media = byId.get(ids.get(url) ?? '');
      if (!media) {
        throw new BadRequestException(
          'A file on this article is no longer in Media. Upload it again.',
        );
      }
      return media;
    };
  }

  private async imageRows(articleId: string, images: ArticleImageInput[]) {
    if (new Set(images.map((image) => image.url)).size !== images.length) {
      throw new BadRequestException('The same image is listed twice');
    }
    const media = await this.mediaByUrl(images.map((image) => image.url));
    return images.map((image, sequence) => {
      const file = media(image.url);
      if (!file.mimeType.startsWith('image/')) {
        throw new BadRequestException(`${file.originalName} isn’t an image`);
      }
      return {
        articleId,
        url: image.url,
        path: file.path,
        size: file.size,
        mimeType: file.mimeType,
        altText: image.altText?.trim() || null,
        caption: image.caption?.trim() || null,
        credit: image.credit?.trim() || null,
        sequence,
      };
    });
  }

  private async resourceRows(
    articleId: string,
    resources: ArticleResourceInput[],
  ) {
    const media = await this.mediaByUrl(resources.map((file) => file.url));
    return resources.map((resource, order) => {
      const file = media(resource.url);
      if (file.mimeType !== 'application/pdf') {
        throw new BadRequestException(`${file.originalName} isn’t a PDF`);
      }
      const title = resource.title.trim();
      if (!title) {
        throw new BadRequestException('Give every resource a title');
      }
      return {
        articleId,
        title,
        fileName: file.originalName,
        url: resource.url,
        path: file.path,
        mimeType: file.mimeType,
        size: file.size,
        order,
      };
    });
  }

  private checkBodyImages(content: TipTapNode, images: { url: string }[]) {
    const listed = new Set(images.map((image) => image.url));
    const missing = [...bodyImageUrls(content)].filter(
      (url) => !listed.has(url),
    );
    if (missing.length) {
      throw new BadRequestException(
        `${missing.length} image(s) in the body aren’t in this article’s images`,
      );
    }
  }

  private checkCitations(
    content: TipTapNode,
    references: { key: string }[],
    referenceStyle: string,
  ) {
    const cited = citationKeys(content);
    if (cited.size && referenceStyle !== 'ENDNOTES') {
      throw new BadRequestException(
        'Numbered citations need the sources to be listed as endnotes',
      );
    }
    if (references.length && referenceStyle === 'NONE') {
      throw new BadRequestException(
        'Choose how the sources are listed, or remove them',
      );
    }
    const keys = new Set(references.map((r) => r.key));
    const missing = [...cited].filter((key) => !keys.has(key));
    if (missing.length) {
      throw new BadRequestException(
        `${missing.length} citation(s) point to a source that no longer exists`,
      );
    }
  }

  private checkPublishable(article: {
    title: string;
    summary?: string | null;
    featuredImage?: string | null;
    featuredImageAlt?: string | null;
    authorCount: number;
    wordCount: number;
    imagesMissingAlt: number;
    access: string;
    includedInMembership: boolean;
    allowOneTimeRead: boolean;
    oneTimePrice: number;
  }) {
    const paid = article.access === 'PAID';
    const problems = [
      !article.title.trim() && 'a title',
      !article.summary?.trim() && 'a summary',
      !article.featuredImage && 'a featured image',
      article.featuredImage &&
        !article.featuredImageAlt?.trim() &&
        'alt text for the featured image',
      !article.authorCount && 'an author',
      !article.wordCount && 'body text',
      article.imagesMissingAlt > 0 &&
        `alt text for ${article.imagesMissingAlt} image(s)`,
      paid &&
        !article.includedInMembership &&
        !article.allowOneTimeRead &&
        'a way to unlock the article',
      paid &&
        article.allowOneTimeRead &&
        !(article.oneTimePrice > 0) &&
        'a one-time price',
    ].filter(Boolean);
    if (problems.length) {
      throw new BadRequestException(
        `Add ${problems.join(', ')} before publishing`,
      );
    }
  }
}
