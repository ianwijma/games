/** The blackjack table, as it stands in a room. */
import { pick, stools, TOYS, WHITE, WOOD } from "../gameparts";
import type { Colour } from "../solids";
import type { Ask, Things } from "../thing";

/** A half round table with the dealer on the straight side, players on the other. */
function half({ o, dice, clock }: Ask, cloth: Colour) {
  o.box([-0.95, 0.95], [-0.1, 0.42], [0.7, 0.82], cloth);
  o.round(0, -0.1, 0.72, [0.7, 0.82], cloth);
  o.box([-1, 1], [0.42, 0.5], [0.7, 0.88], WOOD);
  o.box([-0.35, 0.35], [0.26, 0.38], [0.82, 0.88], [220, 200, 120]);
  for (let k = 0; k < 5; k++) {
    const t = Math.PI * (0.14 + k * 0.18);
    const [a, b] = [-Math.cos(t), -Math.sin(t)];
    stools(o, [[a * 1.02, b * 0.86 - 0.02]], [66, 52, 48]);
    // Cards come and go.
    if (Math.floor(clock * 0.5 + k * 0.7 + dice * 7) % 3 > 0) {
      o.box(
        [a * 0.55 - 0.05, a * 0.55 + 0.05],
        [b * 0.48 - 0.12, b * 0.48 + 0.02],
        [0.82, 0.84],
        WHITE,
      );
      o.box(
        [a * 0.55 + 0.03, a * 0.55 + 0.13],
        [b * 0.48 - 0.1, b * 0.48 + 0.04],
        [0.84, 0.86],
        WHITE,
      );
    }
    o.box(
      [a * 0.75 - 0.05, a * 0.75 + 0.05],
      [b * 0.66 - 0.05, b * 0.66 + 0.05],
      [0.82, 0.9],
      pick(TOYS, k),
    );
  }
}

export const BLACKJACK = {
  blackjack: (k) => half(k, k.tone(k.dice * 7)),
} satisfies Things;
