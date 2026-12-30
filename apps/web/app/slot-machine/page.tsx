import { FeedbackProvider } from "@games/react";
import { SlotMachine } from "@games/slot-machine";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { solo } from "../../src/solo";
import { siteVersion } from "../../src/version";

const [, , { slug, title, description }] = solo;
export const metadata = { title, description, ...homeScreen(slug) };

export default function SlotMachinePage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <SlotMachine />
    </FeedbackProvider>
  );
}
