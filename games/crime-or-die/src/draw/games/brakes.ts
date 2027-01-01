/** No Brakes, as it stands in a room. `arcadegame` is one too, and is in `shopthings/service.ts`: a bar has it as well. */
import { BLUE, cabinet, DARK, GOLD, NEON, pick, RED } from "../gameparts";
import { type Colour, PATTERN } from "../solids";
import type { Things } from "../thing";

export const BRAKES = {
  racer(k) {
    const { o, d, tone, dice } = k;
    cabinet({ ...k, d }, 1.9, tone(dice * 5));
    o.box([-0.24, 0.24], [-0.95, -0.35], [0.1, 0.5], DARK);
    o.box([-0.24, 0.24], [-0.98, -0.82], [0.5, 1.1], tone(dice * 5));
    o.round(0, 0.12, 0.15, [0.96, 1], DARK);
  },
  racers(k) {
    for (let n = 0; n < 4; n++) {
      const a = -1.5 + n;
      const c = pick([RED, BLUE, [240, 200, 60], [60, 170, 90]] as Colour[], n);
      const { o } = k;
      o.box([a - 0.44, a + 0.44], [0.5, 0.96], [0, 1.8], DARK);
      const lit = pick(NEON, Math.floor(k.clock * 1.6 + n));
      o.box([a - 0.36, a + 0.36], [0.36, 0.5], [0.98, 1.03], lit, PATTERN.light);
      o.box([a - 0.24, a + 0.24], [-0.9, -0.25], [0.1, 0.5], c);
      o.box([a - 0.24, a + 0.24], [-0.96, -0.8], [0.5, 1.1], c);
      o.round(a, 0.1, 0.15, [0.96, 1], DARK);
    }
    k.o.box([-1.95, 1.95], [0.7, 0.9], [1.8, 1.86], GOLD, PATTERN.light);
  },
  moto(k) {
    cabinet(k, 1.8, [150, 40, 40]);
    const lean = Math.sin(k.clock * 1.3 + k.dice * 9) * 0.12;
    k.o.beam([lean, -0.85, 0.7], [lean * 0.4, 0.2, 0.7], 0.3, RED, PATTERN.plain, 0.4);
    k.o.box([lean - 0.32, lean + 0.32], [0.02, 0.1], [0.92, 1], DARK);
    k.o.box([lean - 0.15, lean + 0.15], [-0.75, -0.35], [0.9, 0.98], DARK);
  },
} satisfies Things;
