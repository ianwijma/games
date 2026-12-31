/** The coin pusher on the screen. */
import type { PusherView } from "../../casino/pusherview";
import { dollars } from "../casinoparts";
import type { Panel } from "../panel";
import { gained } from "../winwords";
import { Pusher } from "./Pusher";

/** One with chips has a jackpot, and all of them play for the same one. */
const Pot = ({ table }: { table: PusherView }) =>
  table.machine === "chips" && (
    <p>
      Jackpot <b>{dollars(table.pot)}</b>
    </p>
  );
/** Its own coins are real, so by its `takings` it never brings something, and nothing is ever said over it. */
export const PUSHER: Panel<PusherView> = { Show: Pusher, party: gained, header: Pot };
