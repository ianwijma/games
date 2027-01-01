/** Three dice under a dome on the screen: every kind of house has its own way to play. The dome has to go up first. */
import type { DomeTableView } from "../../casino/table";
import type { CasinoProps } from "../casinoparts";
import type { Panel } from "../panel";
import { Liar } from "./Liar";
import { Open } from "./Open";
import { Streak } from "./Streak";

function Dome(props: CasinoProps & { table: DomeTableView }) {
  const { table } = props;
  if (table.way === "liar") return <Liar {...props} table={table} />;
  if (table.way === "streak") return <Streak {...props} table={table} />;
  return <Open {...props} table={table} />;
}
export const DICE: Panel<DomeTableView> = { Show: Dome, party: "own" };
