import { useEffect, useState } from "react";

/** How many swatches to suggest. */
const SUGGESTIONS = 4;
/** Pixels sampled along each side; the logo is drawn this small first. */
export const SAMPLE_SIZE = 64;

type Rgb = [number, number, number];

function toHex([r, g, b]: Rgb) {
  return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

/** Saturation and lightness, 0 to 1, as in HSL. */
function saturationAndLightness([r, g, b]: Rgb) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const lightness = (max + min) / 2;
  const saturation =
    max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
  return { lightness, saturation };
}

function distance(a: Rgb, b: Rgb) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * The logo's strongest colours, most common first: pixels are grouped into
 * buckets of similar colour, and near-white, near-black, grey and see-through
 * pixels are skipped so the background never wins.
 */
export function dominantColors(pixels: Uint8ClampedArray): string[] {
  const buckets = new Map<string, { count: number; sum: Rgb }>();
  for (let index = 0; index < pixels.length; index += 4) {
    const alpha = pixels[index + 3] ?? 0;
    if (alpha < 128) continue;
    const rgb: Rgb = [
      pixels[index] ?? 0,
      pixels[index + 1] ?? 0,
      pixels[index + 2] ?? 0,
    ];
    const { saturation, lightness } = saturationAndLightness(rgb);
    if (lightness > 0.93 || lightness < 0.07 || saturation < 0.18) continue;
    // 4 bits a channel: close shades fall in the same bucket.
    const key = rgb.map((value) => value >> 4).join(",");
    const bucket = buckets.get(key) ?? { count: 0, sum: [0, 0, 0] as Rgb };
    bucket.count += 1;
    bucket.sum = [
      bucket.sum[0] + rgb[0],
      bucket.sum[1] + rgb[1],
      bucket.sum[2] + rgb[2],
    ];
    buckets.set(key, bucket);
  }
  const ranked = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .map(
      ({ count, sum }) => sum.map((value) => Math.round(value / count)) as Rgb,
    );
  const picked: Rgb[] = [];
  for (const color of ranked) {
    // Skip shades too close to one already picked.
    if (picked.every((other) => distance(other, color) > 60)) {
      picked.push(color);
    }
    if (picked.length === SUGGESTIONS) break;
  }
  return picked.map(toHex);
}

export type LogoColors =
  | { status: "idle" | "loading" | "failed" }
  | { status: "ready"; colors: string[] };

/**
 * Reads swatches from a logo in the browser. Works for uploads (blob URLs)
 * and for hosted logos served with CORS, such as Cloudinary's.
 */
export function useLogoColors(url: string): LogoColors {
  const [state, setState] = useState<LogoColors>({ status: "idle" });
  useEffect(() => {
    if (!url) {
      setState({ status: "idle" });
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No canvas");
        context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const { data } = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        const colors = dominantColors(data);
        setState(
          colors.length > 0
            ? { colors, status: "ready" }
            : { status: "failed" },
        );
      } catch {
        setState({ status: "failed" });
      }
    };
    image.onerror = () => {
      if (!cancelled) setState({ status: "failed" });
    };
    image.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  return state;
}
