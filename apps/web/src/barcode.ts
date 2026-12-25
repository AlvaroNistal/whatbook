import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import wasm from "zxing-wasm/reader/zxing_reader.wasm?url";

/** Reads the ISBNs from books' barcodes. Everything happens on the device: no picture is sent anywhere. */
// Our own copy: by default the library would download it from another site.
prepareZXingModule({ overrides: { locateFile: () => wasm } });

export interface Area { x: number; y: number; width: number; height: number }

const canvas = document.createElement("canvas");

/** Every ISBN in that part of the picture, shrunk only if its longer side is over the limit. */
export async function readIsbns(image: CanvasImageSource, area: Area, maxSide: number): Promise<string[]> {
  const scale = Math.min(1, maxSide / Math.max(area.width, area.height));
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height);
  const found = await readBarcodes(context.getImageData(0, 0, canvas.width, canvas.height), { formats: ["EAN13"], tryHarder: true, maxNumberOfSymbols: 8 });
  // Books use 978 and 979; anything else is another product's code.
  return [...new Set(found.map((f) => f.text).filter((text) => /^97[89]\d{10}$/.test(text)))];
}
