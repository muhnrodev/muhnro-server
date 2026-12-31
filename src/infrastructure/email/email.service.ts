import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SendEmailCommand } from '@aws-sdk/client-ses';
import { AwsService } from '../aws.service.js';
import { EmailContent } from './email.template.js';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly aws: AwsService,
    private readonly config: ConfigService,
  ) {}

  async send(to: string, content: EmailContent) {
    const from = this.config.get<string>('EMAIL_FROM');

    if (!from && this.config.get<string>('NODE_ENV') !== 'production') {
      this.logger.log(`E-mail to ${to}: ${content.subject}\n${content.text}`);
      return;
    }

    try {
      await this.aws.sesClient.send(
        new SendEmailCommand({
          Source: from,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: content.subject, Charset: 'UTF-8' },
            Body: {
              Text: { Data: content.text, Charset: 'UTF-8' },
              Html: { Data: content.html, Charset: 'UTF-8' },
            },
          },
        }),
      );
    } catch (error) {
      this.logger.error('Failed to send e-mail', error);
      throw new ServiceUnavailableException(
        "We couldn't send the e-mail. Please try again.",
      );
    }
  }
}
