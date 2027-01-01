/** Tin Crooks, the race, on the screen. */
import type { CrooksView } from "../../casino/crooksview";
import type { Panel } from "../panel";
import { gained } from "../winwords";
import { Crooks } from "./Crooks";

export const RACE: Panel<CrooksView> = { Show: Crooks, party: gained };
