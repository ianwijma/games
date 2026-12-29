/** Where everything lies: nothing on top of something else, and all of it on the table. */
import { describe, expect, test } from "vitest";
import { CUP_POINT, cupShape } from "../draw/cup";
import { CARD } from "../motion/card";
import { CHIP } from "../motion/chip";
import { CUP } from "./cup";
import { pokerPlaces } from "./places";

interface Box {
  what: string;
  x: number;
  z: number;
  wide: number;
  long: number;
}
const round = (what: string, { x, z, size = 1 }: { x: number; z: number; size?: number }): Box => ({
  ...{ what, x, z, wide: CUP.radius * 2 * size, long: CUP.radius * 2 * size },
});
/** Everything that lies there at the same time. Two cards of one hand are one thing. */
function table(many: number, own: number | null, low: boolean): Box[] {
  const seats = Array.from({ length: many }, (_, k) => k);
  const places = pokerPlaces(own, seats, low);
  const all: Box[] = [];
  for (const seat of seats) {
    const [a, b] = [places.card(seat, 0), places.card(seat, 1)];
    const size = a.size ?? 1;
    all.push({
      ...{ what: `cards ${seat}`, x: (a.x + b.x) / 2, z: a.z, long: CARD.long * size },
      wide: CARD.width * size + Math.abs(a.x - b.x),
    });
    all.push(round(`bet ${seat}`, places.bet(seat)), round(`cup ${seat}`, places.cup(seat)));
    // Room for a name and what they have, in two lines on a phone: 43 px, where 9.5 px is a cm. Yours is
    // closer by, and has a line more: 48 px, where 11.5 px is a cm.
    const { x, z } = places.name(seat);
    const [wide, long] = seat === own ? [4.6, 4.3] : [4.8, 4.6];
    all.push({ what: `name ${seat}`, x, z, wide, long });
  }
  const [first, last] = [places.board(0), places.board(4)];
  const size = first.size ?? 1;
  all.push({
    ...{ what: "board", x: 0, z: first.z, long: CARD.long * size },
    wide: last.x - first.x + CARD.width * size,
  });
  const pot = [0, 1, 2, 3, 4].map((k) => places.pot(k));
  const chip = CHIP.radius * 2 * (pot[0]?.size ?? 1);
  const left = Math.min(...pot.map((p) => p.x));
  const right = Math.max(...pot.map((p) => p.x));
  all.push({
    ...{ what: "pot", x: (left + right) / 2, z: pot[0]?.z ?? 0, long: chip },
    wide: right - left + chip,
  });
  const { deck } = places;
  const small = deck.size ?? 1;
  all.push({
    ...{ what: "deck", x: deck.x, z: deck.z, long: CARD.long * small },
    wide: CARD.width * small,
  });
  return all;
}

const EVERY = [2, 3, 4, 5, 6, 7, 8].flatMap((many) => [
  [many, "high", false] as const,
  [many, "low", true] as const,
]);
describe.each(EVERY)("with %i at a %s table", (many, _, low) => {
  test.each([0, 1, null])("seen from seat %s: nothing lies on something else", (own) => {
    const all = table(many, own, low);
    for (const [k, a] of all.entries()) {
      // The table is 34 wide, and the low one 48.
      const edge = low ? 24.4 : 17.4;
      expect(Math.abs(a.x) + a.wide / 2, `${a.what} is over the edge`).toBeLessThan(edge);
      for (const b of all.slice(k + 1)) {
        const [dx, dz] = [Math.abs(a.x - b.x), Math.abs(a.z - b.z)];
        const apart = Math.max(dx - (a.wide + b.wide) / 2, dz - (a.long + b.long) / 2);
        // A hair is allowed: nobody lays things down that exactly.
        expect(apart, `${a.what} on ${b.what}`).toBeGreaterThan(-0.36);
      }
    }
  });
  test("how often you win stands beside your cards, also when you lift them", () => {
    const places = pokerPlaces(0, [...Array(many).keys()], low);
    const { x, size = 1 } = places.card(0, 0);
    // They only go up and down on the screen, so beside them is enough.
    expect(places.name(0).x + 2.3).toBeLessThan(x - (CARD.width * size) / 2 - 0.5);
  });
  test("two stacks fit under a cup", () => {
    const places = pokerPlaces(0, [...Array(many).keys()], low);
    for (let seat = 0; seat < many; seat++) {
      const { x, size = 1 } = places.bet(seat);
      for (const k of [0, 1]) {
        const stack = places.stack(seat, k);
        const far = Math.abs(stack.x - x) + CHIP.radius * (stack.size ?? 1);
        expect(far).toBeLessThan(CUP.radius * size);
        expect(8 * CHIP.thick * (stack.size ?? 1)).toBeLessThan(CUP.high * 0.6 * size);
      }
    }
  });
});

test("the cup: every side looks out, and every triangle too", () => {
  const { vertices, indices } = cupShape(24);
  const each = CUP_POINT[0] + CUP_POINT[1];
  const at = (i: number) => vertices.subarray(i * each, i * each + 3);
  const normal = (i: number) => vertices.subarray(i * each + 3, i * each + 6);
  for (let i = 0; i < vertices.length / each; i++) {
    const [nx = 0, ny = 0, nz = 0] = normal(i);
    expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 4);
  }
  for (let k = 0; k < indices.length; k += 3) {
    const [a, b, c] = [indices[k], indices[k + 1], indices[k + 2]].map((i) => at(i as number)) as [
      Float32Array,
      Float32Array,
      Float32Array,
    ];
    const [u, v] = [0, 1].map((n) =>
      [0, 1, 2].map((i) => ((n ? c : b)[i] as number) - (a[i] as number)),
    ) as [number[], number[]];
    const [ux = 0, uy = 0, uz = 0] = u;
    const [vx = 0, vy = 0, vz = 0] = v;
    const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const n = normal(indices[k] as number);
    const same = cross.reduce((sum, x, i) => sum + x * (n[i] as number), 0);
    expect(same).toBeGreaterThan(-1e-6);
  }
});
