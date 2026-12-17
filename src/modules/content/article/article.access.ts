import type { ArticleAccess } from 'src/generated/prisma/enums';
import { TipTapNode, walk } from '../content.util';

export type ArticleViewer = { id: string; role: string } | null | undefined;

type GatedArticle = { access: ArticleAccess };

const STAFF_ROLES = ['ADMIN', 'EDITOR'];

export const canReadArticle = (
  article: GatedArticle,
  viewer: ArticleViewer,
) => {
  if (article.access === 'OPEN') return true;
  if (!viewer) return false;
  if (STAFF_ROLES.includes(viewer.role)) return true;
  return article.access === 'LOGIN';
};

const hasText = (node: TipTapNode) => {
  let found = false;
  walk(node, (child) => {
    if (child.type === 'text' && child.text?.trim()) found = true;
  });
  return found;
};

export const previewContent = (
  doc: TipTapNode,
  paragraphs: number,
): TipTapNode => {
  const content: TipTapNode[] = [];
  let remaining = paragraphs;
  for (const node of doc.content ?? []) {
    if (remaining <= 0) break;
    content.push(node);
    if (node.type !== 'heading' && hasText(node)) remaining -= 1;
  }
  return { type: 'doc', content };
};

export const bodyImageUrls = (doc: TipTapNode) => {
  const urls = new Set<string>();
  walk(doc, (node) => {
    if (node.type === 'image' && typeof node.attrs?.src === 'string') {
      urls.add(node.attrs.src);
    }
  });
  return urls;
};

export type ImageDetails = {
  url: string;
  altText?: string | null;
  caption?: string | null;
};

export const withImageDetails = (
  node: TipTapNode,
  images: Map<string, ImageDetails>,
): TipTapNode => {
  const content = node.content?.map((child) => withImageDetails(child, images));
  const image =
    node.type === 'image' && typeof node.attrs?.src === 'string'
      ? images.get(node.attrs.src)
      : undefined;
  return {
    ...node,
    ...(content && { content }),
    ...(image && {
      attrs: {
        ...node.attrs,
        alt: image.altText?.trim() || null,
        title: image.caption?.trim() || null,
      },
    }),
  };
};
