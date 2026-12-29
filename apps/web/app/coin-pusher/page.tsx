import { CoinPusher } from "@games/coin-pusher";
import { FeedbackProvider } from "@games/react";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { solo } from "../../src/solo";
import { siteVersion } from "../../src/version";

const [{ slug, title, description }] = solo;
export const metadata = { title, description, ...homeScreen(slug) };

/** The switches for the parts of the machine are only in `next dev` and in PR previews. */
export default function CoinPusherPage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <CoinPusher switches={process.env.NEXT_PUBLIC_TEST_TOOLS === "1"} />
    </FeedbackProvider>
  );
}
