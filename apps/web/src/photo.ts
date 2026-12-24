import { ApiError } from "./api";

/** Long enough to read spines on a shelf; larger photos only cost more. */
const MAX_SIDE = 2000;

/** Shrinks a photo and re-encodes it, which also removes its location and other metadata. */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } catch {
    throw new ApiError("photo");
  } finally {
    URL.revokeObjectURL(url);
  }
}
