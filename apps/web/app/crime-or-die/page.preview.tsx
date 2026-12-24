import { Room } from "./Room";

export const metadata = {
  title: "Crime or Die",
  robots: { index: false, follow: false },
};

/** In `next dev` and PR previews only, linked from nowhere: Crime or Die in a room, while it is made. */
export default function CrimeOrDiePage() {
  return <Room />;
}
