import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;
const DIGITS = 6;

export const generateTotpSecret = () =>
  Array.from(randomBytes(32), (byte) => ALPHABET[byte % 32]).join('');

const decodeSecret = (secret: string) => {
  const bits = Array.from(secret, (char) =>
    ALPHABET.indexOf(char).toString(2).padStart(5, '0'),
  ).join('');
  return Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)),
  );
};

export const totpCodeAt = (secret: string, step: number) => {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac('sha1', decodeSecret(secret))
    .update(counter)
    .digest();
  const offset = digest[digest.length - 1] & 0xf;
  const number = digest.readUInt32BE(offset) & 0x7fffffff;
  return (number % 10 ** DIGITS).toString().padStart(DIGITS, '0');
};

export const findTotpStep = (secret: string, code: string) => {
  const current = Math.floor(Date.now() / 1000 / STEP_SECONDS);
  return [current, current - 1, current + 1].find((step) =>
    timingSafeEqual(Buffer.from(totpCodeAt(secret, step)), Buffer.from(code)),
  );
};

export const totpUrl = (secret: string, email: string) =>
  `otpauth://totp/Muhnro:${encodeURIComponent(email)}?secret=${secret}&issuer=Muhnro`;
