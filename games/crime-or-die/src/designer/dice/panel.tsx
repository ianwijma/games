/** Two dice on the screen. They have to lie still first. */
import type { DiceTableView } from "../../casino/dice";
import type { Panel } from "../panel";
import { Dice } from "./Dice";

export const CRAPS: Panel<DiceTableView> = { Show: Dice, party: "own" };
