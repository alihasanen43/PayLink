import {
  CanActivate,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';

@Injectable()
export class AdminApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const configuredKey = process.env.ADMIN_API_KEY;
    if (!configuredKey) {
      throw new InternalServerErrorException(
        'ADMIN_API_KEY is not configured',
      );
    }

    const request = context
      .switchToHttp()
      .getRequest<{ headers: Record<string, string | string[] | undefined> }>();
    const providedKey = request.headers['x-admin-api-key'];
    if (
      typeof providedKey !== 'string' ||
      !keysMatch(providedKey, configuredKey)
    ) {
      throw new UnauthorizedException('A valid admin API key is required');
    }
    return true;
  }
}

function keysMatch(providedKey: string, configuredKey: string): boolean {
  const provided = Buffer.from(providedKey);
  const configured = Buffer.from(configuredKey);
  return (
    provided.length === configured.length &&
    timingSafeEqual(provided, configured)
  );
}
