/** Largest picked image file allowed for a profile picture. */
export const MAX_AVATAR_FILE_BYTES = 1024 * 1024;

/** Side of the saved square, in pixels: sharp on any screen, and a small JPEG. */
const SIDE = 512;

/** The square at the image's centre (side = its shorter edge), scaled to at most 512 px, as a JPEG. */
export async function centerSquare(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const { sx, sy, size } = centerSquareRect(bitmap.width, bitmap.height);
  const side = Math.min(SIDE, size);
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas unavailable.");
  context.drawImage(bitmap, sx, sy, size, size, 0, 0, side, side);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Encoding failed."))), "image/jpeg", 0.9));
}

export function centerSquareRect(width: number, height: number): { sx: number; sy: number; size: number } {
  const size = Math.min(width, height);
  return { sx: Math.floor((width - size) / 2), sy: Math.floor((height - size) / 2), size };
}
