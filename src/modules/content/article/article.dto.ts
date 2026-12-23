import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ArticleAccess,
  ArticleReferenceStyle,
  ContentStatus,
} from 'src/generated/prisma/enums';

export const ARTICLE_CURRENCIES = ['USD', 'XCD'];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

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

export class ArticleImageInput {
  @IsString()
  url: string;

  @IsString()
  @MaxLength(250)
  @IsOptional()
  altText?: string;

  @IsString()
  @MaxLength(300)
  @IsOptional()
  caption?: string;

  @IsString()
  @MaxLength(150)
  @IsOptional()
  credit?: string;
}

export class ArticleResourceInput {
  @IsString()
  url: string;

  @IsString()
  @MaxLength(150)
  title: string;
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

  @Matches(HEX_COLOR, { message: 'Use a 6-digit hex background color' })
  @IsOptional()
  backgroundColor?: string | null;

  @Matches(HEX_COLOR, { message: 'Use a 6-digit hex accent color' })
  @IsOptional()
  accentColor?: string | null;

  @IsEnum(ArticleAccess)
  @IsOptional()
  access?: ArticleAccess;

  @IsBoolean()
  @IsOptional()
  includedInMembership?: boolean;

  @IsBoolean()
  @IsOptional()
  allowOneTimeRead?: boolean;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99999)
  @IsOptional()
  oneTimePrice?: number | null;

  @IsIn(ARTICLE_CURRENCIES)
  @IsOptional()
  currency?: string;

  @IsInt()
  @Min(0)
  @Max(10)
  @IsOptional()
  previewParagraphs?: number;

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

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ArticleImageInput)
  @IsOptional()
  images?: ArticleImageInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ArticleResourceInput)
  @IsOptional()
  resources?: ArticleResourceInput[];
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

export class UpdateAuthorDto extends CreateAuthorDto {
  @IsString()
  id: string;
}
