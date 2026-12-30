import { FeedbackProvider } from "@games/react";
import { Uncanny } from "@games/uncanny";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { findSolo } from "../../src/solo";
import { siteVersion } from "../../src/version";

const slug = "uncanny";
const { title = "", description = "" } = findSolo(slug) ?? {};
export const metadata = { title, description, ...homeScreen(slug) };

/** Opening every shelf, ball and gun without playing for it is only in `next dev` and in PR previews. */
export default function UncannyPage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <Uncanny switches={process.env.NEXT_PUBLIC_TEST_TOOLS === "1"} />
    </FeedbackProvider>
  );
}
