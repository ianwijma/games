/** What goes out of the map maker: a link, and the map as a level file. Each says how it went, for the message over the map. */
import { LevelError, levelFile, packLevel } from "../level/index";
import { withoutQuays } from "../map/quays";
import type { Settings } from "../map/settings";
import type { City } from "../map/types";
import { copy, download } from "./browser";
import type { Opened } from "./types";

/** Gives a link to somebody: with the sheet of a phone, or else on the clipboard. `what`: what it is a link to. Null: nothing to say. */
export async function shareLink(url: string, what: string): Promise<string | null> {
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: "Crime or Die map", url });
      return null;
    } catch (e) {
      // Closing the share sheet is not a problem; anything else falls back to copying.
      if (e instanceof DOMException && e.name === "AbortError") return null;
    }
  }
  return (await copy(url)) ? `${what} copied.` : "Could not copy. The link is in the address bar.";
}

/**
 * `level`: what the level said that this map was opened from. The view put harbours in the map, and a file does not have those: whoever opens
 * it builds them again (issue 558).
 */
export async function saveAsLevel(
  whole: City,
  made: Settings,
  level: Opened | null,
  name: string,
): Promise<string> {
  try {
    const bytes = await packLevel(withoutQuays(whole), { settings: made, ...level, name });
    const file = levelFile(name);
    download(file, new Blob([bytes as BlobPart], { type: "application/octet-stream" }));
    return `Saved as ${file}, ${(bytes.length / 1e6).toFixed(1)} MB.`;
  } catch (error) {
    return error instanceof LevelError
      ? error.message
      : "This browser cannot save a map as a level.";
  }
}
