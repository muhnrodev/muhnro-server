import { randomInt } from 'node:crypto';

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const HALF = 4;

const format = (characters: string) =>
  `${characters.slice(0, HALF)}-${characters.slice(HALF)}`;

export const createJoinCode = () =>
  format(
    Array.from(
      { length: HALF * 2 },
      () => ALPHABET[randomInt(ALPHABET.length)],
    ).join(''),
  );

export const normalizeJoinCode = (value: string) =>
  format(value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
