/**
 * A world saved with cheats on, loaded by a build without test tools (a release): the cheats go
 * back to normal, because a release has no menu to switch them off. Money, items and everything the
 * players built stay. In a build with test tools nothing here runs: the cheats stay as saved.
 */
import { boxFree, nearestFree } from "./move";
import type { Head, World } from "./types";

/** What the test tools changed in a loaded world, back to normal. Deterministic; never throws. */
export function withoutTools(head: Head, world: World): void {
  delete head.rate;
  // A bot is no seat and no character: its record and its items go, as with the "remove bots" tool.
  for (const id of Object.keys(head.bots ?? {})) delete world.inv[id];
  delete head.bots;
  for (const p of Object.values(head.players)) {
    delete p.speed;
    delete p.instant;
    delete p.free;
    if (p.ghost) {
      delete p.ghost;
      // A ghost may stand inside a wall: it steps to the nearest free tile.
      if (!boxFree(world, p.x, p.y)) {
        const at = nearestFree(world, p.x, p.y);
        if (at) {
          p.x = at.x;
          p.y = at.y;
          p.job = null;
        }
      }
    }
  }
}
