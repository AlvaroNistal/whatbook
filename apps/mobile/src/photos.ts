import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { scanFromURLAsync } from "expo-camera";
import { File, Paths } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { MAX_PHOTOS } from "@whatbook/shared";
import { isBookCode, type Adding } from "@whatbook/shared/src/adding";
import { ApiError } from "@whatbook/shared/src/client";
import { adding, api } from "./api";

/** Only the size is needed to shrink it, and the part that was on screen, if it came from the camera. */
export interface Photo { uri: string; width: number; height: number; crop?: { originX: number; originY: number; width: number; height: number } }

/** iPhones only find barcodes through the live camera, not in saved photos. */
const FINDS_CODES = Platform.OS === "android";

let known = false;
/** Whether the server can read photos. Without AI, only barcodes work. */
export function useCanRead() {
  const [can, setCan] = useState(known);
  useEffect(() => {
    api.features().then((f) => setCan(known = f.scan), () => {});
  }, []);
  return can;
}
/** Whether choosing saved photos would lead anywhere. */
export const canChoose = (canRead: boolean) => canRead || FINDS_CODES;

/** The app keeps no photos: its copies go as soon as they are read. The gallery's own are never touched. */
export function discard(uris: string[]) {
  if (Platform.OS === "web") return;
  for (const uri of uris) {
    try {
      if (uri.startsWith(Paths.cache.uri)) new File(uri).delete();
    } catch {
      // Already gone; the phone also empties this folder by itself.
    }
  }
}

/** Re-encodes it at a limited size, which also removes its location and other metadata. One photo stays large enough to read spines on a shelf; several travel together. */
async function shrink({ uri, width, height, crop }: Photo, together: number): Promise<string> {
  try {
    const size = crop ?? { width, height };
    const longest = together > 1 ? 1600 : 2000;
    const job = ImageManipulator.manipulate(uri);
    if (crop) job.crop(crop);
    if (Math.max(size.width, size.height) > longest) job.resize(size.width > size.height ? { width: longest } : { height: longest });
    const image = await job.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
    image.release();
    job.release();
    discard([saved.uri]);
    if (!saved.base64) throw new Error("empty");
    return `data:image/jpeg;base64,${saved.base64.replace(/^data:[^,]*,/, "")}`;
  } catch {
    throw new ApiError("photo", "shrink");
  }
}

/** Photos from the camera, the gallery or both. Barcodes are looked for first, where the phone can, because that is free and stays on it. */
export async function readPhotos(taken: Photo[], chosen: Photo[], canRead: boolean) {
  let left: Adding["notice"] = null;
  await adding.read(async () => {
    try {
      const rest = [...taken];
      for (const photo of chosen) {
        const found = FINDS_CODES ? await scanFromURLAsync(photo.uri, ["ean13"]).catch(() => []) : [];
        const isbns = [...new Set(found.map((f) => f.data).filter(isBookCode))];
        isbns.forEach(adding.addIsbn);
        if (!isbns.length) rest.push(photo);
      }
      if (!canRead) {
        if (rest.length) left = (t) => (rest.length < chosen.length ? t.add.someUnread(rest.length) : t.add.noBarcode);
        return [];
      }
      // One at a time: several large photos open at once can be too much for a phone.
      const photos: string[] = [];
      for (const photo of rest) photos.push(await shrink(photo, rest.length));
      return photos;
    } finally {
      discard([...taken, ...chosen].map((p) => p.uri));
    }
  });
  if (left && !adding.get().notice) adding.say(left);
}

/** The phone's own picker, which needs no permission. Null if nothing was chosen. */
export async function choosePhotos(room: number): Promise<Photo[] | null> {
  const result = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: room, quality: 1, exif: false });
  // Some phones ignore the limit.
  return result.canceled || !result.assets.length ? null : result.assets.slice(0, Math.min(room, MAX_PHOTOS)).map(({ uri, width, height }) => ({ uri, width, height }));
}
