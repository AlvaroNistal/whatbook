/** Reads the ISBN from a book's barcode. Everything happens on the device: no picture is sent anywhere. */
export type IsbnReader = (image: CanvasImageSource, width: number, height: number, side: number, sideways: boolean) => string | null;

export async function createIsbnReader(): Promise<IsbnReader> {
  const { BarcodeFormat, BinaryBitmap, DecodeHintType, GlobalHistogramBinarizer, HybridBinarizer, MultiFormatReader, RGBLuminanceSource } = await import("@zxing/library");
  const reader = new MultiFormatReader();
  reader.setHints(new Map<number, unknown>([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13]],
    [DecodeHintType.TRY_HARDER, true],
  ]) as never);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true })!;

  return (image, width, height, side, sideways) => {
    const scale = Math.min(1, side / Math.max(width, height));
    const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
    [canvas.width, canvas.height] = sideways ? [h, w] : [w, h];
    if (sideways) context.setTransform(0, 1, -1, 0, h, 0);
    context.drawImage(image, 0, 0, w, h);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const grey = new Uint8ClampedArray(canvas.width * canvas.height);
    for (let i = 0; i < grey.length; i++) grey[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) >> 2;
    const source = new RGBLuminanceSource(grey, canvas.width, canvas.height);
    // The first copes with shadows, the second with blur.
    for (const Binarizer of [HybridBinarizer, GlobalHistogramBinarizer]) {
      try {
        const text = reader.decode(new BinaryBitmap(new Binarizer(source))).getText();
        // Books use 978 and 979; anything else is another product's code.
        if (/^97[89]\d{10}$/.test(text)) return text;
      } catch {
        // Not found this way.
      }
    }
    return null;
  };
}

/** Looks for a barcode in a saved photo: a medium size reads most, a small one smooths noise, a large one finds tiny barcodes. */
export async function readIsbn(file: File): Promise<string | null> {
  const read = await createIsbnReader();
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    for (const side of [1800, 900, 3200]) {
      for (const sideways of [false, true]) {
        const isbn = read(image, image.naturalWidth, image.naturalHeight, side, sideways);
        if (isbn) return isbn;
      }
    }
    return null;
  } catch {
    // Not an image we can open; reading the cover will report that.
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
