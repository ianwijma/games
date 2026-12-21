/**
 * What a building says above itself (d210): one label stack drawer for all buildings. Labels stack,
 * so a mine can say "Full" and "No valid output" at once; this returns them top first.
 *
 * The page has no host truth (a guest's copy holds no mine or chest records), so it passes what the
 * host's pictures last said in `pictured`; the host (and tests) pass nothing and it reads the state.
 */
import { NO_OUTPUT, outputValid } from "./arm";
import { chestFull } from "./contents";
import { mineStatus } from "./factory";
import { KINDS } from "./kinds";
import type { Building, MineStatus } from "./types";
import { locate, type WorldView } from "./world";

export interface Pictured {
  /** A mine's last picture. */
  mine?: MineStatus;
  /** A chest's last picture: whether it said it is full. */
  chestFull?: boolean;
}

export const FULL = "Full";
export const EMPTY = "Empty";

export function labels(state: WorldView, b: Building, pictured: Pictured = {}): string[] {
  const out: string[] = [];
  const { key, index } = locate(b.x, b.y);
  const delta = state.chunks[key];
  switch (KINDS[b.kind].holds) {
    case "mine": {
      const rec = delta?.mine?.[index];
      const status = pictured.mine ?? (rec ? mineStatus(state, b, rec) : "working");
      if (status === "waiting") out.push(FULL);
      else if (status === "empty") out.push(EMPTY);
      break;
    }
    case "chest": {
      const slots = delta?.chest?.[index];
      if (pictured.chestFull ?? (slots ? chestFull(slots) : false)) out.push(FULL);
      break;
    }
  }
  if (!outputValid(state, b)) out.push(NO_OUTPUT);
  return out;
}
