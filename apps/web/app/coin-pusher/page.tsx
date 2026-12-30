import { CoinPusher } from "@games/coin-pusher";
import { FeedbackProvider } from "@games/react";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { NoZoom } from "../../src/NoZoom";
import { StayAwake } from "../../src/StayAwake";
import { soloOf } from "../../src/solo";
import { siteVersion } from "../../src/version";
import { gameViewport } from "../../src/viewport";

const { slug, title, description } = soloOf("coin-pusher");
export const metadata = { title, description, ...homeScreen(slug) };
export const viewport = gameViewport;

export default function CoinPusherPage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <NoZoom />
      <StayAwake />
      <CoinPusher title={title} />
    </FeedbackProvider>
  );
}
