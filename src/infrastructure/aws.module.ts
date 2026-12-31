import { Global, Module } from '@nestjs/common';
import { AwsService } from './aws.service';
import { EmailService } from './email/email.service';

@Global()
@Module({
  providers: [AwsService, EmailService],
  exports: [AwsService, EmailService],
})
export class AwsModule {}
