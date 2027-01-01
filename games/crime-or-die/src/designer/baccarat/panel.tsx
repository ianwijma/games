/** Baccarat on the screen. The cards say how it ends. */
import type { BaccaratView } from "../../casino/baccaratview";
import type { Panel } from "../panel";
import { Baccarat } from "./Baccarat";

export const BACCARAT: Panel<BaccaratView> = { Show: Baccarat, party: "own" };
