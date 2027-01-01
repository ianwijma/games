/** Uncanny, the tin cans, on the screen. */
import type { CansView } from "../../casino/cansview";
import type { Panel } from "../panel";
import { paidOrYours } from "../winwords";
import { Cans } from "./Cans";

export const CANS: Panel<CansView> = { Show: Cans, party: paidOrYours };
