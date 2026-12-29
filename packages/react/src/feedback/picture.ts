/** A picture of the game that is small enough to send. */
import { LIMITS } from "@games/feedback";

/** How wide at most, and how good. From the best one down, until it fits. */
const TRIES = [
  [1600, 0.85],
  [1280, 0.8],
  [960, 0.7],
  [640, 0.6],
] as const;

const encode = (c: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((done) => c.toBlob(done, type, quality));

/** The same picture on a canvas of its own: a WebGL one is empty again after the frame it was drawn in. */
export function copyOf(from: HTMLCanvasElement): HTMLCanvasElement | null {
  if (from.width === 0 || from.height === 0) return null;
  const own = document.createElement("canvas");
  [own.width, own.height] = [from.width, from.height];
  own.getContext("2d")?.drawImage(from, 0, 0);
  return own;
}

export async function pictureFile(from: HTMLCanvasElement): Promise<Blob | "failed" | "big"> {
  let made = false;
  for (const [wide, quality] of TRIES) {
    const by = Math.min(1, wide / from.width);
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(from.width * by));
    c.height = Math.max(1, Math.round(from.height * by));
    c.getContext("2d")?.drawImage(from, 0, 0, c.width, c.height);
    // Safari makes a PNG when it is asked for WebP.
    const webp = await encode(c, "image/webp", quality);
    const file = webp?.type === "image/webp" ? webp : await encode(c, "image/jpeg", quality);
    if (file && ["image/webp", "image/jpeg"].includes(file.type)) {
      made = true;
      if (file.size <= LIMITS.picture) return file;
    }
  }
  return made ? "big" : "failed";
}
