// What the door of the scenes is: the only files in this folder that import the game. Whatever plays the scenes of a pull request on another
// commit takes the list from here: `scripts/scenes-compare.mjs` and `play-long.mjs`.
//
// **They always go together.** The other commit keeps its own of every one of them. If it took only one from the pull request, the rules in
// there would count for both sides: what the pull request leaves out of a fingerprint would be gone on both, and the comparison is green.
// So a new file that imports the game gets its name in here first. `scenes.test.ts` holds that there is no other one.
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The first one is the door itself, that the scenes take everything from. Who has that one has a door. */
export const DOOR = ["door.ts", "shape.ts"];

/**
 * Puts the own door of another commit back in a folder that has all scenes of the pull request. `textOf`: a file of the door as that commit has
 * it, or undefined. One that it does not have goes: its own door has never heard of it. And from before there was a door, the one of the pull
 * request stays as a whole.
 */
export function keepsDoor(folder, textOf) {
  const own = DOOR.map((file) => ({ file, text: textOf(file) }));
  if (own[0].text === undefined) return;
  for (const { file, text } of own) {
    if (text === undefined) rmSync(join(folder, file), { force: true });
    else writeFileSync(join(folder, file), text);
  }
}
