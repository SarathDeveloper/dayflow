import { describe, expect, it } from 'vitest';
import { jpegFilename, PHOTO_KEEP_BYTES, PHOTO_MAX_PIXELS, shouldShrinkPhoto, shrunkPhotoSize } from './documentPhoto';

describe('document photos', () => {
  it('shrinks only large photos, never PDFs', () => {
    expect(shouldShrinkPhoto({ type: 'image/jpeg', size: PHOTO_KEEP_BYTES + 1 })).toBe(true);
    expect(shouldShrinkPhoto({ type: 'image/png', size: PHOTO_KEEP_BYTES })).toBe(false);
    expect(shouldShrinkPhoto({ type: 'application/pdf', size: PHOTO_KEEP_BYTES * 8 })).toBe(false);
  });

  it('caps the area, keeps the shape and never enlarges', () => {
    const { width, height } = shrunkPhotoSize(8000, 6000);
    expect(width * height).toBeLessThanOrEqual(PHOTO_MAX_PIXELS);
    expect(width / height).toBeCloseTo(4 / 3, 2);
    expect(shrunkPhotoSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(shrunkPhotoSize(1080, 8000).width).toBeGreaterThan(800);
  });

  it('names the result .jpg', () => {
    expect(jpegFilename('scan.PNG')).toBe('scan.jpg');
    expect(jpegFilename('my.card.jpeg')).toBe('my.card.jpg');
    expect(jpegFilename('.png')).toBe('photo.jpg');
  });
});
