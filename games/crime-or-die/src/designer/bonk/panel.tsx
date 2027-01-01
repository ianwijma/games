/** Bonk a Cop on the screen. */
import type { BonkView } from "../../casino/bonkview";
import type { Panel } from "../panel";
import { paidOrYours } from "../winwords";
import { Bonk } from "./Bonk";

export const BONK: Panel<BonkView> = { Show: Bonk, party: paidOrYours };
