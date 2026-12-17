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
import { NewsService } from './news.service';
import { CreateNewsDto, UpdateNewsDto } from './news.dto';

type AuthedRequest = { user: { id: string; role: string } };

@Controller('news')
export class NewsController {
  constructor(private readonly news: NewsService) {}

  @Get('published')
  getPublishedNews() {
    return this.news.getPublishedNews();
  }

  @Get('slug/:slug')
  getPublishedNewsPost(@Param('slug') slug: string) {
    return this.news.getPublishedNewsBySlug(slug);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  getNews(@Request() req: AuthedRequest) {
    const { role, id } = req.user;
    return this.news.getNews(id, role);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  getNewsPost(@Param('id') id: string) {
    return this.news.getNewsById(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  createNews(@Body() data: CreateNewsDto, @Request() req: AuthedRequest) {
    return this.news.createNews(data, req.user.id);
  }

  @Put()
  @UseGuards(JwtAuthGuard)
  updateNews(@Body() data: UpdateNewsDto) {
    return this.news.updateNews(data);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  deleteNews(@Param('id') id: string) {
    return this.news.deleteNews(id);
  }
}
