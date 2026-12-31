/** Scenes on the water, in the order they are played. */
import type { Scene } from "../kit";
import { BOAT } from "./boat";
import { CRANE } from "./crane";
import { FERRY } from "./ferry";
import { FOG } from "./fog";
import { MOOR } from "./moor";
import { OIL } from "./oil";
import { CLOCK, RACE } from "./race";
import { RAFT } from "./raft";
import { SHIP } from "./ship";

export const WATER: readonly Scene[] = [
  ...[FERRY, BOAT, RACE, CLOCK, CRANE, SHIP, OIL, RAFT, FOG],
  ...[MOOR],
];
