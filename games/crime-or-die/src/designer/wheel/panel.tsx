/** The money wheel on the screen: every kind of house has its own way to play. The wheel has to stand still first. */
import type { WheelTableView } from "../../casino/table";
import type { CasinoProps } from "../casinoparts";
import type { Panel } from "../panel";
import { Colours } from "./Colours";
import { Stay } from "./Stay";

function Wheel(props: CasinoProps & { table: WheelTableView }) {
  const { table } = props;
  if (table.way === "stay") return <Stay {...props} table={table} />;
  return <Colours {...props} table={table} />;
}
export const MONEYWHEEL: Panel<WheelTableView> = { Show: Wheel, party: "own" };
