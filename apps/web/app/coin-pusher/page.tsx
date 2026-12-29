import { CoinPusher } from "@games/coin-pusher";
import { findSolo } from "../../src/solo";

const { title, description } = findSolo("coin-pusher") ?? {};
export const metadata = { title, description };

/** The switches for the parts of the machine are only in `next dev` and in PR previews. */
export default function CoinPusherPage() {
  return <CoinPusher switches={process.env.NEXT_PUBLIC_TEST_TOOLS === "1"} />;
}
