import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AppService } from './app.service.js';
import { AppController } from './app.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { GeneratorModule } from './common/generator/generator.module.js';
import { UserModule } from './modules/user/user.module.js';
import { NotificationModule } from './modules/notification/notification.module.js';
import { APP_GUARD, RouterModule } from '@nestjs/core';
import { RolesGuard } from './modules/auth/guards/roles.guard.js';
import { WebsiteModule } from './modules/website/website.module.js';
import { ComponentModule } from './modules/component/component.module.js';
import { ObjectModule } from './modules/object/object.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { WebpageModule } from './modules/webpage/webpage.module.js';
import { PrivacyModule } from './modules/privacy/privacy.module.js';
import { DataModule } from './modules/data/data.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { ContentModule } from './modules/content/content.module.js';
import { MediaModule } from './modules/media/media.module';
import { AwsModule } from './infrastructure/aws.module.js';
import { OrganizationModule } from './modules/organization/organization.module.js';
import { WorkModule } from './modules/admin/work/work.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60 * 1000,
          limit: 100,
        },
      ],
    }),

    ScheduleModule.forRoot(),
    AwsModule,
    PrismaModule,
    GeneratorModule,
    HealthModule,

    AuthModule,

    UserModule,
    OrganizationModule,
    NotificationModule,
    WebsiteModule,
    ComponentModule,
    ObjectModule,
    WebpageModule,
    DataModule,
    PrivacyModule,
    AdminModule,
    ContentModule,
    MediaModule,

    RouterModule.register([
      {
        path: 'admin',
        module: AdminModule,
        children: [WorkModule],
      },
    ]),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
