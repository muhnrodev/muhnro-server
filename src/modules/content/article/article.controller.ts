import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/modules/auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from 'src/modules/auth/guards/optional-jwt-auth.guard';
import { Roles } from 'src/modules/auth/decorator/role.decorator';
import { ArticleService } from './article.service';
import {
  CreateArticleDto,
  CreateAuthorDto,
  CreateTopicDto,
  UpdateArticleDto,
  UpdateAuthorDto,
} from './article.dto';

@Controller('article')
export class ArticleController {
  constructor(private readonly articles: ArticleService) {}

  @Get('published')
  getPublishedArticles() {
    return this.articles.getPublishedArticles();
  }

  @Get('slug/:slug')
  @UseGuards(OptionalJwtAuthGuard)
  getPublishedArticle(@Param('slug') slug: string, @Request() req) {
    return this.articles.getPublishedArticleBySlug(slug, req.user);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  getArticles(@Request() req) {
    const { role, id } = req.user;
    return this.articles.getArticles(id, role);
  }

  @Get('topics')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  getTopics() {
    return this.articles.getTopics();
  }

  @Post('topics')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  createTopic(@Body() data: CreateTopicDto) {
    return this.articles.createTopic(data);
  }

  @Get('authors')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  getAuthors() {
    return this.articles.getAuthors();
  }

  @Post('authors')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  createAuthor(@Body() data: CreateAuthorDto) {
    return this.articles.createAuthor(data);
  }

  @Put('authors')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  updateAuthor(@Body() data: UpdateAuthorDto) {
    return this.articles.updateAuthor(data);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  getArticle(@Param('id') id: string) {
    return this.articles.getArticleById(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  createArticle(@Body() data: CreateArticleDto, @Request() req) {
    return this.articles.createArticle(data, req.user.id);
  }

  @Put()
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  updateArticle(@Body() data: UpdateArticleDto) {
    return this.articles.updateArticle(data);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @Roles('EDITOR', 'ADMIN')
  deleteArticle(@Param('id') id: string) {
    return this.articles.deleteArticle(id);
  }
}
