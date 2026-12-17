import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { ContentStatus } from 'src/generated/prisma/enums';

export class NewsAuthorInput {
  @IsString()
  authorId: string;

  @IsString()
  @IsOptional()
  role?: string;
}

export class CreateNewsDto {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  slug?: string;
}

export class UpdateNewsDto {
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
  summary?: string;

  @IsObject()
  @IsOptional()
  content?: Record<string, unknown>;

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

  @IsString()
  @IsOptional()
  relatedArticleId?: string;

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
  @Type(() => NewsAuthorInput)
  @IsOptional()
  authors?: NewsAuthorInput[];
}
