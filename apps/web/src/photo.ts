import { ApiError } from "./api";

/** Re-encodes a picture at a limited size, which also removes its location and other metadata. */
export function toJpeg(image: CanvasImageSource, width: number, height: number, maxSide: number): string {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.78);
}

/** One photo stays large enough to read spines on a shelf; several are smaller, because they travel together. */
export async function shrinkPhoto(file: File, together: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return toJpeg(image, image.naturalWidth, image.naturalHeight, together > 1 ? 1600 : 2000);
  } catch {
    throw new ApiError("photo");
  } finally {
    URL.revokeObjectURL(url);
  }
}
