/** Roulette on the screen. The ball has to lie still first. */
import type { BoardView } from "../../casino/boardview";
import type { Panel } from "../panel";
import { Roulette } from "./Roulette";

export const ROULETTE: Panel<BoardView> = { Show: Roulette, party: "own" };
