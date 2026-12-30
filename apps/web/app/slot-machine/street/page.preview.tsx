import { StreetMachine } from "@games/slot-machine/street";

export const metadata = {
  title: "Another kind of slot machine",
  robots: { index: false, follow: false },
};

/** In `next dev` and PR previews only: the slot machine with other signs, linked from its test buttons. */
export default function StreetMachinePage() {
  return <StreetMachine />;
}
