import { BonkACop } from "@games/bonk-a-cop";
import { FeedbackProvider } from "@games/react";
import { feedbackUrl } from "../../src/feedback";
import { homeScreen } from "../../src/home-screen";
import { soloOf } from "../../src/solo";
import { siteVersion } from "../../src/version";

const { slug, title, description } = soloOf("bonk-a-cop");
export const metadata = { title, description, ...homeScreen(slug) };

/** Taking everything on the shelf without playing for it is only in `next dev` and in PR previews. */
export default function BonkACopPage() {
  return (
    <FeedbackProvider url={feedbackUrl} game={{ id: slug, title }} version={siteVersion}>
      <BonkACop switches={process.env.NEXT_PUBLIC_TEST_TOOLS === "1"} />
    </FeedbackProvider>
  );
}
