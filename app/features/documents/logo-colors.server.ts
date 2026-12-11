import { dominantColors, SAMPLE_SIZE } from "./logo-colors";
import { getBrowserInstance } from "~/features/templates/shared/utils/pdf-generator.server";

/** Logos larger than this aren't read. */
const MAX_LOGO_BYTES = 5_000_000;
const FETCH_TIMEOUT_MS = 10_000;

/**
 * A logo's pixels, drawn SAMPLE_SIZE square, read in the headless browser
 * the PDFs use. The logo is downloaded here and handed over as a data URL,
 * so it doesn't need to allow cross-origin reads. Null when it can't be read.
 */
export async function logoPixels(
  url: string,
): Promise<Uint8ClampedArray | null> {
  if (!/^https?:\/\//i.test(url)) return null;
  let dataUrl: string;
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.startsWith("image/")) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_LOGO_BYTES) return null;
    dataUrl = `data:${type.split(";")[0]};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }

  const browser = await getBrowserInstance();
  const page = await browser.newPage();
  try {
    const pixels = await page.evaluate(
      async (source, size) => {
        const image = new Image();
        await new Promise<void>((resolve, reject) => {
          image.onload = () => resolve();
          image.onerror = () => reject(new Error("The logo didn't load."));
          image.src = source;
        });
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (!context) return null;
        context.drawImage(image, 0, 0, size, size);
        return Array.from(context.getImageData(0, 0, size, size).data);
      },
      dataUrl,
      SAMPLE_SIZE,
    );
    return pixels ? Uint8ClampedArray.from(pixels) : null;
  } catch {
    return null;
  } finally {
    await page.close().catch(() => undefined);
  }
}

/** A logo's strongest colours, most common first, as the Letterhead page suggests them. */
export async function logoColors(url: string): Promise<string[]> {
  const pixels = await logoPixels(url);
  return pixels ? dominantColors(pixels) : [];
}
