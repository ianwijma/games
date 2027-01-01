/** A ring of light on the ground, round what somebody is after. */
import { type Colour, PATTERN, type Solids } from "./solids";

export const LIGHT: Colour = [255, 214, 92];
/** A ring of light on the ground, that turns. */
export function ring(o: Solids, r: number, clock: number, colour: Colour = LIGHT) {
  const beat = r * (1 + Math.sin(clock * 3) * 0.05);
  const many = Math.round(9 + r * 4.5);
  const half = Math.min(0.2, 0.1 + r * 0.03);
  for (let k = 0; k < many; k++) {
    const way = (k / many) * Math.PI * 2 + (clock * 0.5) / r;
    const [a, b] = [Math.cos(way) * beat, Math.sin(way) * beat];
    o.box([a - half, a + half], [b - half, b + half], [0.05, 0.09], colour, PATTERN.light);
  }
}

/** Metres from which it is drawn, and those of the circle where a ship has to stop. */
export const [SEEN, BERTH] = [80, 40] as const;
