export const SAFE_RASTER_IMAGE_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

/**
 * Validates that a client-rendered URL uses a safe scheme (https/http, blob,
 * single-slash relative path, or safe raster image base64 data URI).
 * Blocks javascript:, vbscript:, HTML/SVG data URIs, and protocol-relative // URLs.
 */
export function isSafeDirectUrl(
  url?: string,
  allowRasterImageData: boolean = false
): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('//')) return false;
  if (trimmed.startsWith('blob:')) return true;
  if (allowRasterImageData && SAFE_RASTER_IMAGE_DATA_URL_RE.test(trimmed)) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const baseOrigin =
      typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const parsed = new URL(trimmed, baseOrigin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
