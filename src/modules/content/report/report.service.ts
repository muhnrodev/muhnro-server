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
  ReportChartInput,
  ReportImageInput,
  ReportFileInput,
  CreateReportDto,
  UpdateReportDto,
} from './report.dto';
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
} from '../article/article.access';
import { bodyChartKeys, cleanChart, publicChart } from './report.chart';

const ADMIN_INCLUDE = {
  industries: { include: { industry: true } },
  topics: { include: { topic: true } },
  tags: { include: { tag: true } },
  authors: { include: { author: true }, orderBy: { order: 'asc' } },
  references: { orderBy: { order: 'asc' } },
  images: { orderBy: { sequence: 'asc' } },
  files: { orderBy: { order: 'asc' } },
  charts: { orderBy: { order: 'asc' } },
} satisfies Prisma.ReportInclude;

const PUBLIC_SELECT = {
  reportId: true,
  slug: true,
  title: true,
  subtitle: true,
  abstract: true,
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
  files: {
    select: {
      fileId: true,
      title: true,
      url: true,
      mimeType: true,
      size: true,
    },
    orderBy: { order: 'asc' },
  },
  charts: {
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
    orderBy: { order: 'asc' },
  },
  industries: { select: { industry: { select: { name: true, code: true } } } },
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
} satisfies Prisma.ReportSelect;

const LIST_SELECT = {
  reportId: true,
  slug: true,
  title: true,
  abstract: true,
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
  industries: { select: { industry: { select: { name: true } } } },
  authors: {
    select: { author: { select: { authorId: true, fullName: true } } },
    orderBy: { order: 'asc' },
  },
  _count: { select: { references: true, charts: true } },
} satisfies Prisma.ReportSelect;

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
export class ReportService {
  private readonly logger = new Logger(ReportService.name);

  constructor(private readonly prisma: PrismaService) {}

  getReports(userId: string, role: string) {
    return this.prisma.report.findMany({
      where: {
        isDeleted: false,
        ...(role === 'ADMIN' ? {} : { createdById: userId }),
      },
      select: LIST_SELECT,
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getReportById(reportId: string) {
    const report = await this.prisma.report.findFirst({
      where: { reportId, isDeleted: false },
      include: ADMIN_INCLUDE,
    });
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  getPublishedReports() {
    return this.prisma.report.findMany({
      where: {
        isDeleted: false,
        status: 'PUBLISHED',
        publishedAt: { lte: new Date() },
      },
      select: LIST_SELECT,
      orderBy: { publishedAt: 'desc' },
    });
  }

  async getPublishedReportBySlug(slug: string, viewer?: ArticleViewer) {
    const report = await this.prisma.report.findFirst({
      where: {
        slug,
        isDeleted: false,
        status: 'PUBLISHED',
        publishedAt: { lte: new Date() },
      },
      select: PUBLIC_SELECT,
    });
    if (!report) throw new NotFoundException('Report not found');
    const charts = report.charts.map(publicChart);
    if (canReadArticle(report, viewer)) {
      return { ...report, charts, locked: false };
    }

    const content = previewContent(
      report.content as TipTapNode,
      report.previewParagraphs,
    );
    const shown = bodyImageUrls(content);
    const shownCharts = bodyChartKeys(content);
    return {
      ...report,
      locked: true,
      content: content as Prisma.JsonValue,
      images: report.images.filter((image) => shown.has(image.url)),
      charts: charts.filter((chart) => shownCharts.has(chart.key)),
      files: report.files.map((file) => ({ ...file, url: null })),
    };
  }

  async createReport(data: CreateReportDto, userId: string) {
    try {
      const report = await this.prisma.report.create({
        data: {
          title: data.title.trim(),
          slug: data.slug ? toSlug(data.slug) : toContentSlug(data.title),
          content: EMPTY_DOC,
          createdById: userId,
        },
        include: ADMIN_INCLUDE,
      });
      return { message: 'Report created', report };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A report with this URL already exists');
      }
      this.logger.error('Error creating report', error);
      throw error;
    }
  }

  async updateReport(data: UpdateReportDto) {
    const existing = await this.getReportById(data.id);
    const id = data.id;

    const images = data.images ?? existing.images;
    const content = withImageDetails(
      (data.content ?? existing.content) as TipTapNode,
      new Map(
        images.map((image): [string, ImageDetails] => [image.url, image]),
      ),
    );
    const charts = data.charts ?? existing.charts;
    const references = data.references ?? existing.references;
    const referenceStyle = data.referenceStyle ?? existing.referenceStyle;
    const status = data.status ?? existing.status;
    const wordCount = countWords(content);

    this.checkCitations(content, references, referenceStyle);
    this.checkBodyImages(content, images);
    this.checkBodyCharts(content, charts);

    const imageRows = data.images && (await this.imageRows(id, data.images));
    const fileRows = data.files && (await this.fileRows(id, data.files));
    const chartRows = data.charts && this.chartRows(id, data.charts);

    if (status === 'PUBLISHED') {
      this.checkPublishable({
        title: data.title ?? existing.title,
        abstract: data.abstract ?? existing.abstract,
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
        chartsMissingDescription: charts.filter(
          (chart) => !chart.description?.trim(),
        ).length,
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
        await tx.report.update({
          where: { reportId: id },
          data: {
            title: data.title?.trim() || undefined,
            slug: data.slug ? toSlug(data.slug) : undefined,
            subtitle: data.subtitle,
            abstract: data.abstract,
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
          },
        });

        if (data.industryIds) {
          await tx.reportIndustry.deleteMany({ where: { reportId: id } });
          await tx.reportIndustry.createMany({
            data: [...new Set(data.industryIds)].map((industryId) => ({
              reportId: id,
              industryId,
            })),
          });
        }

        if (data.topicIds) {
          await tx.reportTopic.deleteMany({ where: { reportId: id } });
          await tx.reportTopic.createMany({
            data: [...new Set(data.topicIds)].map((topicId) => ({
              reportId: id,
              topicId,
            })),
          });
        }

        if (data.tagIds) {
          await tx.reportTag.deleteMany({ where: { reportId: id } });
          await tx.reportTag.createMany({
            data: [...new Set(data.tagIds)].map((tagId) => ({
              reportId: id,
              tagId,
            })),
          });
        }

        if (data.authors) {
          await tx.reportAuthor.deleteMany({ where: { reportId: id } });
          await tx.reportAuthor.createMany({
            data: data.authors.map((a, order) => ({
              reportId: id,
              authorId: a.authorId,
              role: a.role?.trim() || null,
              order,
            })),
          });
        }

        if (data.references) {
          await tx.reportReference.deleteMany({ where: { reportId: id } });
          await tx.reportReference.createMany({
            data: data.references.map((r, order) => ({
              reportId: id,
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
          await tx.reportImage.deleteMany({ where: { reportId: id } });
          await tx.reportImage.createMany({ data: imageRows });
        }

        if (fileRows) {
          await tx.reportFile.deleteMany({ where: { reportId: id } });
          await tx.reportFile.createMany({ data: fileRows });
        }

        if (chartRows) {
          await tx.reportChart.deleteMany({ where: { reportId: id } });
          await tx.reportChart.createMany({ data: chartRows });
        }
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'A report with this URL already exists, or two sources share a key',
        );
      }
      this.logger.error('Error updating report', error);
      throw error;
    }

    return {
      message: 'Report saved',
      report: await this.getReportById(id),
    };
  }

  async deleteReport(reportId: string) {
    await this.getReportById(reportId);

    await this.prisma.report.update({
      where: { reportId },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        slug: `${reportId}-deleted`,
      },
    });

    return { message: 'Report deleted' };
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
          'A file on this report is no longer in Media. Upload it again.',
        );
      }
      return media;
    };
  }

  private async imageRows(reportId: string, images: ReportImageInput[]) {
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
        reportId,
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

  private async fileRows(reportId: string, files: ReportFileInput[]) {
    const media = await this.mediaByUrl(files.map((file) => file.url));
    return files.map((input, order) => {
      const file = media(input.url);
      if (file.mimeType !== 'application/pdf') {
        throw new BadRequestException(`${file.originalName} isn’t a PDF`);
      }
      const title = input.title.trim();
      if (!title) {
        throw new BadRequestException('Give every file a title');
      }
      return {
        reportId,
        title,
        fileName: file.originalName,
        url: input.url,
        path: file.path,
        mimeType: file.mimeType,
        size: file.size,
        order,
      };
    });
  }

  private chartRows(reportId: string, charts: ReportChartInput[]) {
    if (new Set(charts.map((chart) => chart.key)).size !== charts.length) {
      throw new BadRequestException('Two charts share a key');
    }
    return charts.map((chart, order) => {
      const { columns, rows } = cleanChart(chart);
      return {
        reportId,
        key: chart.key,
        kind: chart.kind,
        interactive: chart.interactive ?? true,
        title: chart.title.trim(),
        subtitle: chart.subtitle?.trim() || null,
        description: chart.description?.trim() || null,
        source: chart.source?.trim() || null,
        columns,
        rows,
        order,
      };
    });
  }

  private checkBodyCharts(content: TipTapNode, charts: { key: string }[]) {
    const listed = new Set(charts.map((chart) => chart.key));
    const missing = [...bodyChartKeys(content)].filter(
      (key) => !listed.has(key),
    );
    if (missing.length) {
      throw new BadRequestException(
        `${missing.length} chart(s) in the body no longer exist. Remove them or add them again.`,
      );
    }
  }

  private checkBodyImages(content: TipTapNode, images: { url: string }[]) {
    const listed = new Set(images.map((image) => image.url));
    const missing = [...bodyImageUrls(content)].filter(
      (url) => !listed.has(url),
    );
    if (missing.length) {
      throw new BadRequestException(
        `${missing.length} image(s) in the body aren’t in this report’s images`,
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

  private checkPublishable(report: {
    title: string;
    abstract?: string | null;
    featuredImage?: string | null;
    featuredImageAlt?: string | null;
    authorCount: number;
    wordCount: number;
    imagesMissingAlt: number;
    chartsMissingDescription: number;
    access: string;
    includedInMembership: boolean;
    allowOneTimeRead: boolean;
    oneTimePrice: number;
  }) {
    const paid = report.access === 'PAID';
    const problems = [
      !report.title.trim() && 'a title',
      !report.abstract?.trim() && 'an abstract',
      !report.featuredImage && 'a featured image',
      report.featuredImage &&
        !report.featuredImageAlt?.trim() &&
        'alt text for the featured image',
      !report.authorCount && 'an author',
      !report.wordCount && 'body text',
      report.imagesMissingAlt > 0 &&
        `alt text for ${report.imagesMissingAlt} image(s)`,
      report.chartsMissingDescription > 0 &&
        `a description for ${report.chartsMissingDescription} chart(s)`,
      paid &&
        !report.includedInMembership &&
        !report.allowOneTimeRead &&
        'a way to unlock the report',
      paid &&
        report.allowOneTimeRead &&
        !(report.oneTimePrice > 0) &&
        'a one-time price',
    ].filter(Boolean);
    if (problems.length) {
      throw new BadRequestException(
        `Add ${problems.join(', ')} before publishing`,
      );
    }
  }
}
