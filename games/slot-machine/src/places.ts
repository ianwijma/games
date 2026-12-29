import { useEffect, useState } from "react";
import type { Play } from "./play";

/** Draws again when the machine has another place on the page, for what has to lie on it or beside it. */
export function usePlaces(play: Pick<Play, "onPlace">) {
  const [, again] = useState(0);
  useEffect(() => play.onPlace(() => again((n) => n + 1)), [play]);
}

/** From one button to the next, at least, and what stays free between them. In pixels. */
const APART = 52;
const GAP = 5;

/**
 * The button of a drum, out of so many: right below it. On a low phone the machine is small and a thumb is not, so
 * there they are further apart than the drums.
 */
export function buttonOf(
  play: Pick<Play, "drum">,
  drum: number,
  drums: number,
): { x: number; wide: number } {
  const [first, last] = [play.drum(0).x, play.drum(drums - 1).x];
  const each = Math.max(APART, (last - first) / Math.max(1, drums - 1));
  return { x: (first + last) / 2 + (drum - (drums - 1) / 2) * each, wide: each - GAP };
}
