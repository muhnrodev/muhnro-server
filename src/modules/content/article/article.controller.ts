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
import { ArticleService } from './article.service';
import {
  CreateArticleDto,
  CreateAuthorDto,
  CreateTopicDto,
  UpdateArticleDto,
} from './article.dto';

@Controller('article')
export class ArticleController {
  constructor(private readonly articles: ArticleService) {}

  @Get('published')
  getPublishedArticles() {
    return this.articles.getPublishedArticles();
  }

  @Get('slug/:slug')
  getPublishedArticle(@Param('slug') slug: string) {
    return this.articles.getPublishedArticleBySlug(slug);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  getArticles(@Request() req) {
    const { role, id } = req.user;
    return this.articles.getArticles(id, role);
  }

  @Get('topics')
  @UseGuards(JwtAuthGuard)
  getTopics() {
    return this.articles.getTopics();
  }

  @Post('topics')
  @UseGuards(JwtAuthGuard)
  createTopic(@Body() data: CreateTopicDto) {
    return this.articles.createTopic(data);
  }

  @Get('authors')
  @UseGuards(JwtAuthGuard)
  getAuthors() {
    return this.articles.getAuthors();
  }

  @Post('authors')
  @UseGuards(JwtAuthGuard)
  createAuthor(@Body() data: CreateAuthorDto) {
    return this.articles.createAuthor(data);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  getArticle(@Param('id') id: string) {
    return this.articles.getArticleById(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  createArticle(@Body() data: CreateArticleDto, @Request() req) {
    return this.articles.createArticle(data, req.user.id);
  }

  @Put()
  @UseGuards(JwtAuthGuard)
  updateArticle(@Body() data: UpdateArticleDto) {
    return this.articles.updateArticle(data);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  deleteArticle(@Param('id') id: string) {
    return this.articles.deleteArticle(id);
  }
}
