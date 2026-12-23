import slugify from 'slugify';
import { Prisma } from 'src/generated/prisma/client';

export type TipTapNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: TipTapNode[];
};

export const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] };

export const WORDS_PER_MINUTE = 220;

export const toSlug = (text: string) =>
  slugify(text, { lower: true, strict: true });

const SLUG_MAX_LENGTH = 60;

const SLUG_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'but',
  'by',
  'can',
  'do',
  'for',
  'from',
  'has',
  'have',
  'how',
  'in',
  'into',
  'is',
  'it',
  'its',
  'may',
  'more',
  'most',
  'need',
  'needs',
  'now',
  'of',
  'on',
  'or',
  'our',
  'should',
  'so',
  'than',
  'that',
  'the',
  'their',
  'this',
  'to',
  'up',
  'was',
  'we',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'will',
  'with',
  'you',
  'your',
]);

export const toContentSlug = (title: string) => {
  const words = toSlug(title).split('-').filter(Boolean);
  const kept = words.filter((w) => !SLUG_STOP_WORDS.has(w));
  const source = kept.length ? kept : words;
  let slug = '';
  for (const word of source) {
    const next = slug ? `${slug}-${word}` : word;
    if (next.length > SLUG_MAX_LENGTH) break;
    slug = next;
  }
  return slug || source[0]?.slice(0, SLUG_MAX_LENGTH) || 'post';
};

export const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

export const walk = (node: TipTapNode, visit: (node: TipTapNode) => void) => {
  visit(node);
  node.content?.forEach((child) => walk(child, visit));
};

const textOf = (doc: TipTapNode) => {
  const parts: string[] = [];
  walk(doc, (node) => {
    if (node.type === 'text' && node.text) parts.push(node.text);
    if (node.type === 'paragraph' || node.type === 'heading') parts.push(' ');
  });
  return parts.join(' ');
};

export const countWords = (doc: TipTapNode) =>
  textOf(doc).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;

export const readingMinutes = (words: number) =>
  words ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : 0;

export const toDate = (value?: string | null) =>
  value === undefined ? undefined : value ? new Date(value) : null;
