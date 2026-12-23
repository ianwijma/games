import { Sketcher } from "@games/crime-or-die/sketcher";

export const metadata = {
  title: "Crime or Die: draw a map",
  robots: { index: false, follow: false },
  // The map pictures of OpenStreetMap only come to a page that says where it is.
  referrer: "strict-origin-when-cross-origin",
};

/** In `next dev` and PR previews only, linked from nowhere: maps from real places and drawings. */
export default function CrimeOrDieDrawPage() {
  return <Sketcher />;
}
