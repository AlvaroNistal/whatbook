import { ApiError } from "./api";
import { readIsbns, type Area } from "./barcode";

type Picture = HTMLImageElement | ImageBitmap;
const sizeOf = (p: Picture) => ("naturalWidth" in p ? [p.naturalWidth, p.naturalHeight] : [p.width, p.height]);

/** Re-encodes part of a picture at a limited size, which also removes its location and other metadata. */
export function toJpeg(image: CanvasImageSource, { x, y, width, height }: Area, maxSide: number, quality = 0.78): string {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
  const jpeg = canvas.toDataURL("image/jpeg", quality);
  // iPhones give little memory to canvases and keep it until told otherwise.
  canvas.width = canvas.height = 0;
  // Without memory the browser answers with an empty picture rather than an error.
  if (jpeg.length < 1000) throw new ApiError("photo", "canvas");
  return jpeg;
}

/** Opens a picture. Not with image.decode(), which iPhones refuse for large photos. */
async function withPicture<T>(source: File | string, use: (picture: Picture) => Promise<T> | T): Promise<T> {
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  let picture: Picture | undefined;
  try {
    picture = await new Promise<Picture>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => (typeof source === "string" ? reject(new ApiError("photo", "load")) : createImageBitmap(source).then(resolve, () => reject(new ApiError("photo", source.type || "load"))));
      image.src = url;
    });
    return await use(picture);
  } finally {
    if (picture && "close" in picture) picture.close();
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}

/** One photo stays large enough to read spines on a shelf; several are smaller, because they travel together. */
export const shrinkPhoto = (source: File | string, together: number): Promise<string> =>
  withPicture(source, (p) => {
    const [width, height] = sizeOf(p);
    return toJpeg(p, { x: 0, y: 0, width, height }, together > 1 ? 1600 : 2000);
  });

/** Looks for barcodes in a saved photo. Failing to look must not stop the photo from being read in another way. */
export const isbnsIn = (file: File): Promise<string[]> =>
  withPicture(file, (p) => {
    const [width, height] = sizeOf(p);
    return readIsbns(p, { x: 0, y: 0, width, height }, 2400);
  }).catch(() => []);
