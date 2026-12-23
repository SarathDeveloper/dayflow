import { jpegFilename, shouldShrinkPhoto, shrunkPhotoSize } from '../lib/documentPhoto';
import { DocumentVaultNative, hasDocumentVaultNative } from './documentVaultNative';

const JPEG_QUALITY = 0.85;

/** A smaller JPEG copy of a large photo; the file itself when it is small, not a photo or unreadable. */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!shouldShrinkPhoto(file) || typeof createImageBitmap !== 'function') return file;
  const canvas = document.createElement('canvas');
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const { width, height } = shrunkPhotoSize(bitmap.width, bitmap.height);
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return file;
      // JPEG has no transparency: without this, clear areas turn black.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, width, height);
    } finally {
      bitmap.close();
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!blob || blob.type !== 'image/jpeg' || blob.size >= file.size) return file;
    return new File([blob], jpegFilename(file.name), { type: 'image/jpeg' });
  } catch {
    // Not a readable photo: the vault's own check explains what is wrong with it.
    return file;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Copies a camera photo into memory, so the file the camera wrote can be deleted. */
export async function holdInMemory(file: File): Promise<File> {
  return new File([await file.arrayBuffer()], file.name, { type: file.type });
}

/** Deletes the unencrypted photos the Android camera left in the app's folder. */
export async function clearCameraPhotos(): Promise<void> {
  if (!hasDocumentVaultNative()) return;
  // Older apps lack the method, but they also cannot open the camera from here.
  await DocumentVaultNative.clearCaptures().catch(() => undefined);
}
