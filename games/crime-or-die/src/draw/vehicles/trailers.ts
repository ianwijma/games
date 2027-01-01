/** What the trailers look like, each with its load. */
import { BOX_PAINT, EMPTY, loadOf, type TrailerName } from "../../drive/vehicles";
import { type Colour, PATTERN, type Solids } from "../solids";
import { BRAKE, type Dress, FRAME, GLASS, pale, TAIL, TYRE, WHITE, WOOD } from "./dress";

/** The same colours as in the harbour: a container that somebody puts on a lorry keeps its own. */
const LOADS = BOX_PAINT as Colour[];

/** A trailer, measured from its own middle. */
export function drawTrailer(s: Solids, kind: TrailerName, d: Dress) {
  const load = loadOf(d.dice);
  const c = LOADS[load.paint] as Colour;
  const long = {
    box: 13.6,
    container: 12.2,
    tank: 11.5,
    cars: 13.6,
    low: 13.5,
    logs: 12.5,
    livestock: 12,
  }[kind];
  // The hitch lies on the same spot for all of them, so shorter ones end earlier.
  const front = 6.8;
  const back = front - long;
  if (!d.plain) {
    for (const a of [-2.3, -3.4, -4.5]) {
      for (const b of [-1.05, 1.05])
        s.box([a - 0.48, a + 0.48], [b - 0.2, b + 0.2], [0, 0.96], TYRE);
    }
  }
  const deck = (z = 1.25) => s.box([back, front], [-1.25, 1.25], [z - 0.2, z], FRAME);
  switch (kind) {
    case "box":
      s.box([back, front], [-1.27, 1.27], [1, 4], WHITE);
      if (!d.plain) {
        s.box([back + 1.5, front - 1.5], [-0.5, 0.5], [4, 4.02], c);
        s.box([back + 3, front - 5], [-0.85, -0.65], [4, 4.02], pale(c, 0.4));
      }
      break;
    case "container":
      deck();
      if (!load.whole) {
        s.box([back, back + 6], [-1.22, 1.22], [1.25, 3.85], c, PATTERN.ribs);
        s.box(
          [back + 6.15, front],
          [-1.22, 1.22],
          [1.25, 3.85],
          LOADS[Math.floor(d.dice * 31) % LOADS.length] as Colour,
          PATTERN.ribs,
        );
      } else s.box([back, front], [-1.22, 1.22], [1.25, 3.85], c, PATTERN.ribs);
      break;
    case "tank":
      deck();
      for (const [w, z0, z1] of [
        [1.22, 1.7, 2.9],
        [0.95, 1.35, 3.25],
        [0.55, 1.25, 3.45],
      ] as const) {
        s.box([back + 0.2, front - 0.1], [-w, w], [z0, z1], [190, 194, 206]);
      }
      if (!d.plain) {
        for (let k = 0; k < 5; k++) s.round(back + 1.5 + k * 2.1, 0, 0.3, [3.45, 3.6], FRAME);
        for (const a of [back + 0.7, front - 1.1])
          s.box([a, a + 0.5], [-0.5, 0.5], [3.46, 3.5], [214, 44, 44]);
        s.box([back + 0.2, front - 0.1], [-1.23, 1.23], [2.2, 2.36], [214, 44, 44]);
      }
      break;
    case "cars":
      for (const z of [1.1, 2.9])
        s.box([back, front], [-1.25, 1.25], [z - 0.15, z], FRAME, PATTERN.planks);
      for (let k = 0; k < 3; k++) {
        const a = back + 0.3 + k * 4.45;
        const paint = LOADS[(Math.floor(d.dice * 50) + k * 2) % LOADS.length] as Colour;
        s.box([a, a + 4.1], [-0.88, 0.88], [2.95, 3.55], paint);
        s.box([a + 0.8, a + 2.9], [-0.76, 0.76], [3.55, 4], GLASS);
        s.box([a + 1.2, a + 2.2], [-0.7, 0.7], [4, 4.05], paint);
      }
      break;
    case "low":
      s.box([back, front - 2.6], [-1.37, 1.37], [0.6, 0.95], WOOD, PATTERN.planks);
      s.box([front - 2.6, front], [-1.2, 1.2], [1.1, 1.35], FRAME);
      if (d.dice < EMPTY) {
        for (const b of [-0.95, 0.95]) s.box([-4, -0.6], [b - 0.3, b + 0.3], [0.95, 1.7], TYRE);
        s.box([-3.9, -0.9], [-0.9, 0.9], [1.7, 2.9], [222, 172, 60]);
        s.beam([-1.2, 0, 2.6], [1.8, 0, 3.2], 0.4, [222, 172, 60]);
      }
      break;
    case "logs":
      deck();
      [
        [-0.95, 1.55],
        [-0.32, 1.55],
        [0.32, 1.55],
        [0.95, 1.55],
        [-0.63, 2.15],
        [0, 2.15],
        [0.63, 2.15],
        [-0.3, 2.75],
        [0.32, 2.75],
      ].forEach(([b, z], k) => {
        const paint: Colour =
          k % 3 === 0 ? [128, 88, 58] : k % 3 === 1 ? [110, 76, 52] : [144, 102, 66];
        s.box(
          [back + 0.2 + (k % 2) * 0.4, front - 0.3],
          [(b as number) - 0.29, (b as number) + 0.29],
          [(z as number) - 0.3, (z as number) + 0.28],
          paint,
        );
      });
      break;
    case "livestock":
      s.box([back, front], [-1.27, 1.27], [1, 3.6], [150, 148, 152], PATTERN.ribs);
      s.box([back + 0.2, front - 0.2], [-1.1, 1.1], [3.6, 3.62], [70, 60, 62]);
      if (!d.plain) {
        for (let k = 0; k < 9; k++) {
          const a = back + 0.9 + k * 1.25;
          const b = ((k * 7 + Math.floor(d.dice * 9)) % 5) * 0.38 - 0.76;
          s.box(
            [a - 0.45, a + 0.45],
            [b - 0.24, b + 0.24],
            [3.62, 3.7],
            d.dice < 0.5 ? [236, 168, 168] : [236, 230, 218],
          );
        }
        for (let a = back + 0.6; a < front; a += 1.2)
          s.box([a, a + 0.12], [-1.27, 1.27], [3.7, 3.8], [150, 148, 152]);
      }
      break;
  }
  const on = d.braking === true;
  for (const b of [-1.05, 1.05])
    s.box(
      [back - 0.04, back + 0.1],
      [b - 0.18, b + 0.18],
      [0.8, 1.05],
      on ? BRAKE : TAIL,
      on ? PATTERN.light : 0,
    );
}
