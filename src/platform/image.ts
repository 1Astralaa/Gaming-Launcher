export const AVATAR_PIXELS = 128;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export class ImageError extends Error {}

/**
 * Crops an image file to a centred square and scales it down, returning a JPEG
 * data URL small enough to keep in settings.
 */
export async function imageFileToAvatar(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new ImageError('Choose an image file.');
  if (file.size > MAX_FILE_BYTES) throw new ImageError('Choose an image under 10 MB.');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ImageError('That image could not be read.');
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_PIXELS;
  canvas.height = AVATAR_PIXELS;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ImageError('That image could not be read.');
  ctx.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_PIXELS,
    AVATAR_PIXELS,
  );
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
