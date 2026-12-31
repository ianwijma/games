/** The slot machine on the screen. Its drums have to stand still first, and what it says at the top is in `Slots.tsx`. */
import type { SlotsView } from "../../casino/slots";
import type { Panel } from "../panel";
import { Slots } from "./Slots";

export const SLOTS: Panel<SlotsView> = { Show: Slots, party: "own", header: "none" };
