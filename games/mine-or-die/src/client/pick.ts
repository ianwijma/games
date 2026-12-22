/**
 * Tap picking (spec 1A, "Tap picking"). A tap hits the topmost sprite under the finger, not the
 * diamond: the drawn sprites are walked in reverse draw order and the first whose box holds the
 * point, and whose picture is opaque there, wins. A tall tree or a 2 x 2 mine in front wins over
 * the tile behind it. When no sprite is hit, the diamond under the finger is the target.
 *
 * Pure: the renderer fills the list each frame, and tests build their own.
 */
import type { SpriteShape } from "../art/sprites";
import type { Action } from "../types";
import type { WorldView } from "../world";
import { tileAt } from "../world";
import type { View } from "./geometry";
import { diamondAt } from "./geometry";

/** What kind of thing a drawn sprite is. Players are not in the list: a tap goes through them. */
export type PickKind =
  | "tree"
  | "stump"
  | "ore"
  | "rock"
  | "pit"
  | "mine"
  | "chest"
  | "arm"
  | "splitter"
  | "machine";

/** One drawn sprite that a tap can land on. */
export interface Pickable {
  kind: PickKind;
  /** The tile the thing belongs to. */
  tx: number;
  ty: number;
  /** Where its picture's top-left corner was drawn, in the world view's px, and the draw scale. */
  x: number;
  y: number;
  zs: number;
  sprite: SpriteShape;
}

export interface Pick {
  tx: number;
  ty: number;
  /** What was hit: a sprite's kind, or "ground" for a bare diamond. */
  what: PickKind | "ground";
}

/** The pick for a point in the world view. `drawn` is in draw order, back to front. */
export function pickAt(drawn: readonly Pickable[], view: View, px: number, py: number): Pick {
  for (let i = drawn.length - 1; i >= 0; i--) {
    const d = drawn[i] as Pickable;
    const u = (px - d.x) / d.zs;
    const v = (py - d.y) / d.zs;
    if (u < 0 || v < 0 || u >= d.sprite.w || v >= d.sprite.h) continue;
    if (!d.sprite.solid(u, v)) continue;
    return { tx: d.tx, ty: d.ty, what: d.kind };
  }
  const t = diamondAt(view, px, py);
  return { tx: t.x, ty: t.y, what: "ground" };
}

/**
 * The action a tap on `pick` asks for: work on an ore tile, a tree or a young tree (the host says it
 * is still growing), nothing for the rest.
 */
export function actionFor(world: WorldView, pick: Pick): Action | null {
  // A mine stands on ore, but a tap on it is not work on that ore; nor is a tap on a chest or a machine.
  if (
    pick.what === "mine" ||
    pick.what === "chest" ||
    pick.what === "arm" ||
    pick.what === "splitter" ||
    pick.what === "machine"
  ) {
    return null;
  }
  const tile = tileAt(world, pick.tx, pick.ty);
  if (tile.ore !== null || tile.tree || tile.young > 0)
    return { type: "work", x: pick.tx, y: pick.ty };
  return null;
}
