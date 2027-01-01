/** What buses and a tram beside its rails look like. */
import { PATTERN } from "../solids";
import { cheese } from "./cheese";
import { AMBER, type Draw, GLASS } from "./dress";
import { lamps, tyres } from "./parts";

export const BUSES: Record<string, Draw> = {
  farhaven: (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    tyres(s, v, d, [l * 0.6, -l * 0.5, -l * 0.66], 0.45, 0.3);
    s.box([-l, l], [-w + 0.02, w - 0.02], [0.35, v.high - 0.2], c, PATTERN.windows);
    s.box([-l + 0.3, l - 0.5], [-w + 0.14, w - 0.14], [v.high - 0.2, v.high], [44, 50, 68]);
    if (!d.plain) {
      s.box([-l + 0.8, l - 1.6], [-0.4, 0.1], [v.high, v.high + 0.03], c);
      s.box([-l + 2, -l + 4], [0.35, 0.8], [v.high, v.high + 0.03], AMBER);
    }
    s.box([l - 0.06, l + 0.05], [-w + 0.15, w - 0.15], [1.2, v.high - 0.5], GLASS);
    lamps(s, v, d, 0.6);
  },
  tramcar: (s, v, d, c) => {
    // The same as on its rails: see `draw/rides.ts`.
    const [half, w] = [v.long / 2 - 0.1, v.wide / 2];
    s.box([-half, half], [-w, w], [0.3, 3.2], c, PATTERN.windows);
    s.box([-half + 0.2, half - 0.2], [-w + 0.12, w - 0.12], [3.2, 3.5], c);
    s.box([-half * 0.5, half * 0.3], [-w * 0.45, w * 0.45], [3.5, 3.8], [214, 206, 198]);
    if (!d.plain) s.box([half - 1.2, half + 0.05], [-w + 0.1, w - 0.1], [1.4, 3], GLASS);
  },
  cheesewagon: (s, v, d, c) => {
    // A school bus: a nose before the windscreen, black lines along it, a white roof with hatches.
    const [l, w] = [v.long / 2 - 0.1, v.wide / 2];
    s.box([-l, l - 1.5], [-w, w], [0.3, v.high - 0.35], c, PATTERN.windows);
    s.box(
      [-l + 0.15, l - 1.7],
      [-w + 0.14, w - 0.14],
      [v.high - 0.35, v.high - 0.1],
      [238, 236, 230],
    );
    s.box([l - 1.5, l], [-w + 0.15, w - 0.15], [0.3, 1.6], c);
    s.box([l - 1.75, l - 1.45], [-w + 0.15, w - 0.15], [1.6, v.high - 0.5], GLASS);
    if (!d.plain) {
      for (const b of [-0.55, 0.55]) {
        s.box(
          [-l + 0.4, l - 1.9],
          [b - 0.07, b + 0.07],
          [v.high - 0.1, v.high - 0.05],
          [40, 38, 42],
        );
      }
      for (const a of [-2.6, 1.6]) {
        s.box([a - 0.4, a + 0.4], [-0.4, 0.4], [v.high - 0.1, v.high + 0.08], c);
      }
      s.box([l - 1.9, l - 1.7], [-w + 0.3, w - 0.3], [v.high - 0.1, v.high + 0.12], [230, 70, 50]);
    }
    // It has its name for a reason (feedback 140).
    cheese(s, -l + 1.75, v.high - 0.1, v, d);
    lamps(s, v, d, 0.6);
  },
  citybus: (s, v, d, c) => {
    const [l, w] = [v.long / 2 - 0.1, v.wide / 2];
    s.box([-l, l], [-w, w], [0.3, v.high - 0.35], c, PATTERN.windows);
    s.box([-l + 0.2, l - 0.2], [-w + 0.12, w - 0.12], [v.high - 0.35, v.high - 0.05], c);
    if (!d.plain) {
      for (const a of [-3.6, 0.2, 3.4])
        s.box([a - 0.9, a + 0.9], [-0.6, 0.6], [v.high - 0.05, v.high + 0.2], [214, 206, 198]);
    }
    s.box([l - 0.9, l + 0.05], [-w + 0.1, w - 0.1], [1.1, v.high - 0.6], GLASS);
    lamps(s, v, d, 0.6);
  },
};
