/** One sprite cache for the whole page: the renderer and the item icons draw from the same one. */
import { createSprites, type Sprites } from "./sprites";

let shared: Sprites | null = null;

export function sharedSprites(): Sprites {
  shared ??= createSprites(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
  return shared;
}
