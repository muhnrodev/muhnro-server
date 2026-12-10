import { randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

export const generateTemporaryPassword = (length = 14) => {
  const chars = Array.from(
    { length },
    () => ALPHABET[randomInt(ALPHABET.length)],
  );
  return `${chars.slice(0, 7).join('')}-${chars.slice(7).join('')}`;
};
