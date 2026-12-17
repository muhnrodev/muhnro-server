import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ArticleReferenceStyle,
  ContentStatus,
} from 'src/generated/prisma/enums';

export class ArticleReferenceInput {
  @IsString()
  key: string;

  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  publisher?: string;

  @IsString()
  @IsOptional()
  annotation?: string;

  @ValidateIf((_, value) => !!value)
  @IsUrl({ require_protocol: true })
  @IsOptional()
  url?: string;

  @IsString()
  @IsOptional()
  locator?: string;

  @IsDateString()
  @IsOptional()
  publishedAt?: string | null;

  @IsDateString()
  @IsOptional()
  accessedAt?: string | null;
}

export class ArticleAuthorInput {
  @IsString()
  authorId: string;

  @IsString()
  @IsOptional()
  role?: string;
}

export class CreateArticleDto {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  slug?: string;
}

export class UpdateArticleDto {
  @IsString()
  id: string;

  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsString()
  @IsOptional()
  subtitle?: string;

  @IsString()
  @IsOptional()
  summary?: string;

  @IsObject()
  @IsOptional()
  content?: Record<string, unknown>;

  @IsEnum(ArticleReferenceStyle)
  @IsOptional()
  referenceStyle?: ArticleReferenceStyle;

  @IsEnum(ContentStatus)
  @IsOptional()
  status?: ContentStatus;

  @IsDateString()
  @IsOptional()
  scheduledPublish?: string | null;

  @IsString()
  @IsOptional()
  featuredImage?: string;

  @IsString()
  @IsOptional()
  featuredImageAlt?: string;

  @IsString()
  @IsOptional()
  seoTitle?: string;

  @IsString()
  @IsOptional()
  seoDescription?: string;

  @IsString()
  @IsOptional()
  industryId?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  topicIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tagIds?: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ArticleAuthorInput)
  @IsOptional()
  authors?: ArticleAuthorInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ArticleReferenceInput)
  @IsOptional()
  references?: ArticleReferenceInput[];
}

export class CreateTopicDto {
  @IsString()
  name: string;
}

export class CreateAuthorDto {
  @IsString()
  fullName: string;

  @IsString()
  @IsOptional()
  jobTitle?: string;

  @IsString()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  bio?: string;

  @IsString()
  @IsOptional()
  avatarImage?: string;

  @IsString()
  @IsOptional()
  teamMemberId?: string;
}
