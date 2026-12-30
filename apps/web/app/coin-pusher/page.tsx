import { CoinPusher } from "@games/coin-pusher";
import { FeedbackProvider } from "@games/react";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { soloOf } from "../../src/solo";
import { siteVersion } from "../../src/version";

const { slug, title, description } = soloOf("coin-pusher");
export const metadata = { title, description, ...homeScreen(slug) };

export default function CoinPusherPage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <CoinPusher title={title} />
    </FeedbackProvider>
  );
}
