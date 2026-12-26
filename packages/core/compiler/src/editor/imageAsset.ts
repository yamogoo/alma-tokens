import { assetCss } from '@alma-tokens/tokens/backgrounds';
export const maxImageBytes = 16 * 1024 * 1024;
export function checkEmbeddedImageSize(src: string) {
  const padding = src.endsWith('==') ? 2 : src.endsWith('=') ? 1 : 0;
  const bytes = (src.length - src.indexOf(',') - 1) * 3 / 4 - padding;
  if (bytes > maxImageBytes) throw Error('Choose images up to 16 MiB each.');
}

export interface ImageContent {
  src: string;
  alt: string;
}

// Product JSON carries embedded images, just like the project's asset library.
export function isImageContent(value: unknown): value is ImageContent {
  if (!value || typeof value !== 'object' || !('src' in value) || typeof value.src !== 'string'
    || !('alt' in value) || typeof value.alt !== 'string') return false;
  if(/^(?:assets:\/\/[a-z][a-z0-9-]*|module:\/\/[a-z][a-zA-Z0-9]*\/[a-z0-9-]+\.svg)$/.test(value.src))return true;
  try {
    checkEmbeddedImageSize(value.src);
    assetCss({ kind: 'images', name: '', src: value.src });
    return true;
  } catch {
    return false;
  }
}
