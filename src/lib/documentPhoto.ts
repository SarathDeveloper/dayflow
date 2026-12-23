/** Rules for shrinking photos before they go into the document vault. */

/** Photos up to this size are stored as they are. */
export const PHOTO_KEEP_BYTES = 1024 * 1024;
/** About 2600 x 1900: small print on a card or an A4 page stays readable. */
export const PHOTO_MAX_PIXELS = 5_000_000;

export function shouldShrinkPhoto(file: { type: string; size: number }): boolean {
  return (file.type === 'image/jpeg' || file.type === 'image/png') && file.size > PHOTO_KEEP_BYTES;
}

/** Limits the area, not the longest side, so a long screenshot keeps readable text. */
export function shrunkPhotoSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, Math.sqrt(PHOTO_MAX_PIXELS / (width * height)));
  return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

/** The shrunk photo is always a JPEG. */
export function jpegFilename(name: string): string {
  return `${name.replace(/\.(jpe?g|png)$/i, '') || 'photo'}.jpg`;
}
