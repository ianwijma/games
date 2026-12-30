import { ClawMachine } from "@games/claw-machine";
import { FeedbackProvider } from "@games/react";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { NoZoom } from "../../src/NoZoom";
import { StayAwake } from "../../src/StayAwake";
import { soloOf } from "../../src/solo";
import { siteVersion } from "../../src/version";
import { gameViewport } from "../../src/viewport";

const { slug, title, description } = soloOf("claw-machine");
export const metadata = { title, description, ...homeScreen(slug) };
export const viewport = gameViewport;

export default function ClawMachinePage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <NoZoom />
      <StayAwake />
      <ClawMachine title={title} />
    </FeedbackProvider>
  );
}
