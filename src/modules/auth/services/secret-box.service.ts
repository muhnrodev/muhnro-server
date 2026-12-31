import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

@Injectable()
export class SecretBoxService {
  constructor(private readonly config: ConfigService) {}

  private key() {
    const key = Buffer.from(
      this.config.getOrThrow<string>('MFA_ENCRYPTION_KEY'),
      'base64',
    );
    if (key.length !== 32) {
      throw new Error('MFA_ENCRYPTION_KEY must be 32 bytes in base64');
    }
    return key;
  }

  encrypt(value: string) {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key(), iv);
    const encrypted = Buffer.concat([
      cipher.update(value, 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
      'base64',
    );
  }

  decrypt(value: string) {
    const data = Buffer.from(value, 'base64');
    const decipher = createDecipheriv(
      ALGORITHM,
      this.key(),
      data.subarray(0, IV_BYTES),
      { authTagLength: TAG_BYTES },
    );
    decipher.setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([
      decipher.update(data.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8');
  }

  hash(value: string) {
    return createHmac('sha256', this.key()).update(value).digest('hex');
  }
}
