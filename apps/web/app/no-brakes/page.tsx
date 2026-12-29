import { NoBrakes } from "@games/no-brakes";
import { FeedbackProvider } from "@games/react";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { solo } from "../../src/solo";
import { siteVersion } from "../../src/version";

const [, , { slug, title, description }] = solo;
export const metadata = { title, description, ...homeScreen(slug) };

export default function NoBrakesPage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <NoBrakes />
    </FeedbackProvider>
  );
}
