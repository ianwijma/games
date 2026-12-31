/** No Brakes on the screen. */
import type { BrakesView } from "../../casino/brakesview";
import type { Panel } from "../panel";
import { paid } from "../winwords";
import { Brakes } from "./Brakes";

export const BRAKES: Panel<BrakesView> = { Show: Brakes, party: paid };
