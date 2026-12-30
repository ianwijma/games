import { NoBrakes } from "@games/no-brakes";
import { FeedbackProvider } from "@games/react";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { NoZoom } from "../../src/NoZoom";
import { StayAwake } from "../../src/StayAwake";
import { soloOf } from "../../src/solo";
import { siteVersion } from "../../src/version";
import { gameViewport } from "../../src/viewport";

const { slug, title, description } = soloOf("no-brakes");
export const metadata = { title, description, ...homeScreen(slug) };
export const viewport = gameViewport;

/** Taking every car and street without driving for it is only in `next dev` and in PR previews. */
export default function NoBrakesPage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <NoZoom />
      <StayAwake />
      <NoBrakes switches={process.env.NEXT_PUBLIC_TEST_TOOLS === "1"} />
    </FeedbackProvider>
  );
}
