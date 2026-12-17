import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import slugify from 'slugify';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client';
import {
  CreateArticleDto,
  CreateAuthorDto,
  CreateTopicDto,
  UpdateArticleDto,
} from './article.dto';

type TipTapNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
};

const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] };

const WORDS_PER_MINUTE = 220;

const ADMIN_INCLUDE = {
  industry: true,
  topics: { include: { topic: true } },
  tags: { include: { tag: true } },
  authors: { include: { author: true }, orderBy: { order: 'asc' } },
  references: { orderBy: { order: 'asc' } },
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

const toSlug = (text: string) => slugify(text, { lower: true, strict: true });

const SLUG_MAX_LENGTH = 60;

const SLUG_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'but',
  'by',
  'can',
  'do',
  'for',
  'from',
  'has',
  'have',
  'how',
  'in',
  'into',
  'is',
  'it',
  'its',
  'may',
  'more',
  'most',
  'need',
  'needs',
  'now',
  'of',
  'on',
  'or',
  'our',
  'should',
  'so',
  'than',
  'that',
  'the',
  'their',
  'this',
  'to',
  'up',
  'was',
  'we',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'will',
  'with',
  'you',
  'your',
]);

const toArticleSlug = (title: string) => {
  const words = toSlug(title).split('-').filter(Boolean);
  const kept = words.filter((w) => !SLUG_STOP_WORDS.has(w));
  const source = kept.length ? kept : words;
  let slug = '';
  for (const word of source) {
    const next = slug ? `${slug}-${word}` : word;
    if (next.length > SLUG_MAX_LENGTH) break;
    slug = next;
  }
  return slug || source[0]?.slice(0, SLUG_MAX_LENGTH) || 'article';
};

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

const walk = (node: TipTapNode, visit: (node: TipTapNode) => void) => {
  visit(node);
  node.content?.forEach((child) => walk(child, visit));
};

const textOf = (doc: TipTapNode) => {
  const parts: string[] = [];
  walk(doc, (node) => {
    if (node.type === 'text' && node.text) parts.push(node.text);
    if (node.type === 'paragraph' || node.type === 'heading') parts.push(' ');
  });
  return parts.join(' ');
};

const countWords = (doc: TipTapNode) =>
  textOf(doc).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;

const citationKeys = (doc: TipTapNode) => {
  const keys = new Set<string>();
  walk(doc, (node) => {
    if (node.type === 'citation' && typeof node.attrs?.key === 'string') {
      keys.add(node.attrs.key);
    }
  });
  return keys;
};

const toDate = (value?: string | null) =>
  value === undefined ? undefined : value ? new Date(value) : null;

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

  async getPublishedArticleBySlug(slug: string) {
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
    return article;
  }

  async createArticle(data: CreateArticleDto, userId: string) {
    try {
      const article = await this.prisma.article.create({
        data: {
          title: data.title.trim(),
          slug: data.slug ? toSlug(data.slug) : toArticleSlug(data.title),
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

    const content = (data.content ?? existing.content) as TipTapNode;
    const references = data.references ?? existing.references;
    const referenceStyle = data.referenceStyle ?? existing.referenceStyle;
    const status = data.status ?? existing.status;
    const wordCount = countWords(content);

    this.checkCitations(content, references, referenceStyle);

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
            content: data.content as Prisma.InputJsonValue | undefined,
            wordCount,
            readingTime: wordCount
              ? Math.max(1, Math.round(wordCount / WORDS_PER_MINUTE))
              : 0,
            referenceStyle: data.referenceStyle,
            status: data.status,
            scheduledPublish: toDate(data.scheduledPublish),
            publishedAt:
              data.status === 'PUBLISHED' && !existing.publishedAt
                ? new Date()
                : undefined,
            unpublishedAt:
              data.status &&
              data.status !== 'PUBLISHED' &&
              existing.status === 'PUBLISHED'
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
  }) {
    const problems = [
      !article.title.trim() && 'a title',
      !article.summary?.trim() && 'a summary',
      !article.featuredImage && 'a featured image',
      article.featuredImage &&
        !article.featuredImageAlt?.trim() &&
        'alt text for the featured image',
      !article.authorCount && 'an author',
      !article.wordCount && 'body text',
    ].filter(Boolean);
    if (problems.length) {
      throw new BadRequestException(
        `Add ${problems.join(', ')} before publishing`,
      );
    }
  }
}
