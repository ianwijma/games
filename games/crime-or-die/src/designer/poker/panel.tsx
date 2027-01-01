/** Fast poker on the screen. The cups have to go up first. */
import type { PokerView } from "../../casino/pokerview";
import type { Panel } from "../panel";
import { Poker } from "./Poker";

export const POKER: Panel<PokerView> = { Show: Poker, party: "own" };
