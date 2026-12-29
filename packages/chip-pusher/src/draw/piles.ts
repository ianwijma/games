/** What waits in the dispensers. It is only a picture: the engine makes a new piece when one goes. */
import type { DispenserFacts, Facts, Kind } from "../engine";
import { PLACE } from "../motion";
import type { PileLook } from "./look";

/** Not a whole pack: thicker than this does not fit on the side wall. */
export const PACK: PileLook = { kind: "card", count: 11, faceDown: true };

/** They do not stand quite against each other: this much air, as a part of how thick one is. */
const AIR = 0.16;

const size = (facts: Facts, kind: PileLook["kind"]) =>
  kind === "card" ? facts.card : facts.prizes[kind];

type Turn = [x: number, y: number, z: number, w: number];
const times = ([ax, ay, az, aw]: Turn, [bx, by, bz, bw]: Turn): Turn => [
  aw * bx + ax * bw + ay * bz - az * by,
  aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw,
  aw * bw - ax * bx - ay * by - az * bz,
];

/**
 * The places of a pile that stands up, `PLACE` numbers for each. The front one would be the next to go: it
 * is left out, because it stands where the engine makes the piece that is thrown.
 */
export function pilePlaces(facts: Facts, at: DispenserFacts, pile: PileLook): Float32Array {
  const one = size(facts, pile.kind);
  if (!one) return new Float32Array(0);
  const side = at.side === "right" ? 1 : -1;
  const [sin, cos] = [Math.sin(at.slope), Math.cos(at.slope)];
  const out = new Float32Array(pile.count * PLACE);
  for (let k = 0; k < pile.count; k++) {
    // Nobody puts a pack down exactly straight, and without that it looks like one block. Always the same.
    const askew = (n: number) => Math.sin((k + 1) * n * 12.9898) * 0.5;
    // Behind the front one, so away from the side that its face looks to.
    const up = -one.height * (0.5 + (k + 1) * (1 + AIR));
    const [along, over] = [one.width / 2 + askew(1) * 0.07, askew(2) * 0.09];
    const slope: Turn = [0, 0, Math.sin((side * at.slope) / 2), Math.cos((side * at.slope) / 2)];
    const turn = askew(3) * 0.02;
    const flip: Turn = pile.faceDown ? [0, 0, 1, 0] : [0, 0, 0, 1];
    const q = times(times(slope, [0, Math.sin(turn / 2), 0, Math.cos(turn / 2)]), flip);
    const [x, y, z] = at.foot;
    out.set(
      [
        x + side * (along * cos - up * sin),
        y + along * sin + up * cos,
        z + over,
        ...q,
        pile.tag ?? 0,
      ],
      k * PLACE,
    );
  }
  return out;
}

/** The piles of all dispensers, by what they are. */
export function allPiles(facts: Facts, pileOf: (at: DispenserFacts) => PileLook | null) {
  const found = new Map<Exclude<Kind, "chip">, number[]>();
  for (const at of facts.dispensers) {
    const pile = pileOf(at);
    if (!pile) continue;
    const list = found.get(pile.kind) ?? [];
    list.push(...pilePlaces(facts, at, pile));
    found.set(pile.kind, list);
  }
  return new Map([...found].map(([kind, list]) => [kind, new Float32Array(list)]));
}
