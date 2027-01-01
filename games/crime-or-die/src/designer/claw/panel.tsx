/** The claw machine on the screen. More than one thing can come out at once, and each is in their pocket or was sold. */
import type { ClawView } from "../../casino/claw";
import type { Panel } from "../panel";
import { paid, YOURS } from "../winwords";
import { Claw } from "./Claw";

export const CLAW: Panel<ClawView> = {
  Show: Claw,
  party: (table, takings) =>
    table.got.some(([, sold]) => sold === false) ? YOURS : paid(table, takings),
};
