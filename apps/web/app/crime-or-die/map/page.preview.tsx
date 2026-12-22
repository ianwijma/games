import { Designer } from "@games/crime-or-die/designer";

export const metadata = {
  title: "Crime or Die map generator",
  robots: { index: false, follow: false },
};

/** In `next dev` and PR previews only, linked from nowhere: the Crime or Die map generator. */
export default function CrimeOrDieMapPage() {
  return <Designer />;
}
