import { DemoBoard } from "@games/boxed-in";

export const metadata = {
  title: "Boxed In renderer demo",
  robots: { index: false, follow: false },
};

/** Dev only, linked from nowhere: the Boxed In renderer on a fake round (no room, no relay). */
export default function BoxedInDemoPage() {
  return <DemoBoard />;
}
