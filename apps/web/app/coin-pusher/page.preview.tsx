import { CoinPusher } from "@games/coin-pusher";

export const metadata = {
  title: "Coin pusher",
  robots: { index: false, follow: false },
};

/**
 * In `next dev` and PR previews only, linked from nowhere, while it is made: the name is not chosen
 * yet, and a game in the catalog is also in the next release.
 */
export default function CoinPusherPage() {
  return <CoinPusher switches />;
}
