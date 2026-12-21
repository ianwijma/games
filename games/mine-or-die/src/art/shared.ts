/** One sprite cache for the whole page: the renderer and the item icons draw from the same one. */
import { createSprites, type Sprites, spriteScale } from "./sprites";

let shared: Sprites | null = null;
let sharedDpr = 0;

const currentDpr = (): number =>
  typeof window === "undefined" ? 1 : Math.max(1, window.devicePixelRatio || 1);

/**
 * The page's sprites. The screen's pixel ratio can change (a window moved to another monitor,
 * browser zoom): when it needs another bitmap scale the cache is made again, lazily, and the old
 * one is dropped. Cheap to call every frame.
 */
export function sharedSprites(): Sprites {
  const dpr = currentDpr();
  if (!shared || (dpr !== sharedDpr && spriteScale(dpr) !== shared.scale)) {
    shared = createSprites(dpr);
  }
  sharedDpr = dpr;
  return shared;
}
