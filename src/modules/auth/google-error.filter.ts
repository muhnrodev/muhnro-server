import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { clearGoogleCookie } from './auth.cookies.js';

@Catch()
export class GoogleErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(GoogleErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest();
    const response = http.getResponse();
    const body = error instanceof HttpException ? error.getResponse() : null;
    const code =
      body && typeof body === 'object' && 'code' in body
        ? String(body.code)
        : 'GOOGLE_FAILED';
    if (code === 'GOOGLE_FAILED') {
      this.logger.warn(`Google sign-in failed: ${String(error)}`);
    }

    const page = request.googleConnectTo ? '/app/services/google' : '/';
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

    clearGoogleCookie(response);
    response.redirect(
      `${frontendUrl}${page}?error=${encodeURIComponent(code)}`,
    );
  }
}
