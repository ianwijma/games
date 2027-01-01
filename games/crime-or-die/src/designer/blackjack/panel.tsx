/** Blackjack on the screen. The cards say how it ends. */
import type { BlackjackView } from "../../casino/blackjack";
import type { Panel } from "../panel";
import { Blackjack } from "./Blackjack";

export const BLACKJACK: Panel<BlackjackView> = { Show: Blackjack, party: "own" };
