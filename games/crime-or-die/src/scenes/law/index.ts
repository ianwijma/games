/** Scenes about crime and the police, in the order they are played. */
import type { Scene } from "../kit";
import { ARMY } from "./army";
import { BIN } from "./bin";
import { CELLS } from "./cells";
import { CHASE } from "./chase";
import { FALL } from "./fall";
import { FIRE } from "./fire";
import { GLASS } from "./glass";
import { HELICOPTER } from "./helicopter";
import { WEAPONS } from "./weapons";

export const LAW: readonly Scene[] = [
  ...[CELLS, CHASE, BIN, HELICOPTER, ARMY],
  ...[WEAPONS, GLASS, FIRE, FALL],
];
