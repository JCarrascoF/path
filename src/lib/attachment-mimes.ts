/**
 * Raster image MIME types allowed to render inline as thumbnails.
 * SVG, HTML, scripts and unknown binaries are forced to download as
 * attachments to prevent stored XSS.
 */
export const RASTER_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

/** MIME types allowed to render inline in the browser. */
export const SAFE_INLINE_MIMES = new Set([
  ...RASTER_IMAGE_MIMES,
  "application/pdf",
]);
