import { describe, expect, it } from "vitest";
import { HAMMERS, type HammerId, hammerOf } from "./draw/hammers";
import { HATS, type HatId, hatHigh } from "./draw/hats";
import { DEEP, GAP, HOLE, showOf, spotOf } from "./draw/machine";
import { holed, joined, type Shape } from "./draw/shapes";
import { TOPPINGS } from "./draw/toppings";
import { type Dress, type Extra, type Name, PAINT, toys } from "./draw/toys";
import { aimedAt, createMotion } from "./motion";
import { FULL, hit, newRound, type Round, slam, type Who } from "./round";
import { heardOf, VOICE } from "./sound";

const DRESS: Dress = { hammer: hammerOf("rubber"), hat: "cap" };
const { feel: RUBBER } = DRESS.hammer;

const area = ({ points, triangles }: Shape) => {
  let sum = 0;
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = triangles.slice(i, i + 3).map((v) => [points[v * 6], points[v * 6 + 2]]) as [
      [number, number],
      [number, number],
      [number, number],
    ];
    sum += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  }
  return sum;
};
/** Seen straight from above, a pixel for a centimetre: enough to say who is meant. */
const above = ([x, , z]: readonly [number, number, number]) => ({ x, y: z });
const there = (...heads: [hole: number, who: Who, up: number][]): Round => {
  const round = newRound(1);
  for (const [hole, who, up] of heads)
    round.heads[hole] = { id: hole, who, up, age: 1, helmet: who === "riot", speed: 0, stops: up };
  return round;
};

describe("shapes", () => {
  it("a plate with a hole is as big as the plate without the hole", () => {
    const want = GAP * DEEP - Math.PI * HOLE ** 2;
    expect(area(holed(GAP / 2, DEEP / 2, HOLE))).toBeCloseTo(want, -1);
  });

  const sound = (name: string, pieces: readonly { shape: Shape }[]) => {
    let count = 0;
    for (const { shape } of pieces) {
      count += shape.points.length / 6;
      expect(shape.triangles.length, name).toBeGreaterThan(0);
      for (let i = 0; i < shape.points.length; i += 6) {
        const n = shape.points.slice(i + 3, i + 6) as [number, number, number];
        expect(Math.abs(Math.hypot(...n) - 1), name).toBeLessThan(1e-3);
      }
    }
    expect(count, name).toBeLessThan(65536);
  };
  it("every toy, hammer and hat has points with a direction, and no more than fit", () => {
    for (const [name, pieces] of Object.entries(toys(PAINT, DRESS))) sound(name, pieces);
    for (const id of Object.keys(HAMMERS) as HammerId[]) {
      const { pieces, bit } = hammerOf(id);
      sound(id, pieces);
      if (bit) sound(`bit of ${id}`, bit);
    }
    for (const id of Object.keys(HATS) as HatId[]) sound(id, HATS[id].pieces());
  });

  it("what stands on a machine is as high as it says, or the top of the picture would cut it off", () => {
    for (const [id, { high, made }] of Object.entries(TOPPINGS)) {
      const pieces = made(12);
      sound(id, pieces);
      const { points } = joined(pieces.map(({ shape }) => shape));
      const top = Math.max(...points.filter((_, i) => i % 6 === 1));
      expect(high - top, id).toBeGreaterThanOrEqual(-0.05);
      expect(high - top, id).toBeLessThan(0.6);
      // And not wider than the board.
      expect(Math.max(...points.filter((_, i) => i % 6 === 0)), id).toBeLessThan(GAP * 1.5 + 5);
    }
  });

  it("a hammer is as high as it says, or its head would hang above who it hits", () => {
    for (const id of Object.keys(HAMMERS) as HammerId[]) {
      const { high, pieces } = hammerOf(id);
      const low = Math.min(
        ...pieces.flatMap(({ shape }) =>
          shape.points.filter((_, i) => i % 6 === 1 && (shape.points[i + 1] as number) < -20),
        ),
      );
      expect(Math.abs(low + high / 2), id).toBeLessThan(0.8);
    }
  });

  it("no hat is so high that it hides who stands behind", () => {
    for (const id of Object.keys(HATS) as HatId[]) {
      expect(hatHigh(id), id).toBeGreaterThan(3);
      expect(hatHigh(id), id).toBeLessThan(14);
    }
  });

  it("the machine stays inside of what the camera shows", () => {
    const wide = Math.max(...showOf().map(([x]) => x));
    for (let hole = 0; hole < 9; hole++)
      expect(Math.abs(spotOf(hole)[0]) + HOLE).toBeLessThan(wide);
  });
});

describe("a finger", () => {
  it("means the hole that it is on", () => {
    const round = there();
    for (let hole = 0; hole < 9; hole++) {
      const { x, y } = above(spotOf(hole));
      expect(aimedAt(round, x + 3, y - 3, above)).toBe(hole);
    }
  });

  it("in between means who looks out, but never the nurse", () => {
    const [a, b] = [above(spotOf(3)), above(spotOf(4))];
    const x = a.x + (b.x - a.x) * 0.56;
    expect(aimedAt(there(), x, a.y, above)).toBe(4);
    expect(aimedAt(there([3, "cop", 0.6]), x, a.y, above)).toBe(3);
    expect(aimedAt(there([3, "nurse", 0.6]), x, a.y, above)).toBe(4);
  });
});

/** All that is on the stage so many seconds after it. */
const seenAfter = (
  round: Round,
  does: (round: Round) => void,
  seconds: number,
  calm = false,
  dress = DRESS,
) => {
  const motion = createMotion({ dress, calm });
  does(round);
  motion.hear(round.told);
  motion.next(seconds);
  const seen: { what: Name | Extra; size: readonly number[]; full: number }[] = [];
  const scene = motion.scene(round);
  scene.fill((what, _, __, size, ___, full = 1) => seen.push({ what, size, full }));
  return { seen, scene, has: (name: Name) => seen.some((s) => s.what === name) };
};

describe("a bonk", () => {
  const looksAt = (seconds: number, calm = false) =>
    seenAfter(there([4, "cop", 0.6]), (round) => hit(round, 4), seconds, calm);
  const high = (seconds: number) => looksAt(seconds).seen.find((s) => s.what === "cop")?.size[1];
  const { swing, stop, squash } = RUBBER;

  it("sees it coming, goes flat, and is gone", () => {
    expect(looksAt(swing / 2).has("scared")).toBe(true);
    expect(high(swing / 2)).toBe(1);
    expect(high(swing + stop - 0.01)).toBeCloseTo(squash);
    expect(looksAt(swing + stop - 0.01).has("out")).toBe(true);
    expect(high(swing + stop + 0.9)).toBeUndefined();
  });

  it("lets stars fly, and feathers too when it was a pillow", () => {
    const flies = (id: HammerId) => {
      const dress: Dress = { hammer: hammerOf(id), hat: "cap" };
      const after = dress.hammer.feel.swing + 0.06;
      const { has } = seenAfter(there([4, "cop", 0.6]), (r) => hit(r, 4), after, false, dress);
      return [has("star"), has("bit")];
    };
    expect(flies("rubber")).toEqual([true, false]);
    expect(flies("pillow")).toEqual([true, true]);
  });

  it("does not shake before the hammer is down, and not at all for who wants it calm", () => {
    expect(looksAt(swing * 0.9).scene.shake).toEqual([0, 0]);
    expect(Math.hypot(...looksAt(swing + 0.01).scene.shake)).toBeGreaterThan(0.2);
    expect(looksAt(swing + 0.01, true).scene.shake).toEqual([0, 0]);
  });
});

describe("what it tells you", () => {
  const nothing = () => {};
  it("a number, and a ring that fills up while he climbs", () => {
    const { seen, has } = seenAfter(there([4, "cop", 0.75]), nothing, 0.1);
    expect(has("n50")).toBe(true);
    expect(seen.find((s) => s.what === "gauge")?.full).toBeCloseTo(0.75);
    expect(seenAfter(there([4, "chief", 0.95]), nothing, 0.1).has("n200")).toBe(true);
  });
  it("a heart and no number for the nurse", () => {
    const { seen, has } = seenAfter(there([4, "nurse", 0.75]), nothing, 0.1);
    expect(has("heart")).toBe(true);
    expect(seen.some((s) => /^n\d/.test(s.what))).toBe(false);
  });
  it("a button that gives light when the big one is ready", () => {
    const round = there();
    expect(seenAfter(round, nothing, 0.1).has("buttonlit")).toBe(false);
    round.power = 5;
    const lamps = seenAfter(round, nothing, 0.1).scene.lamps.slice(-FULL);
    expect(lamps).toEqual([1, 1, 1, 1, 1, 0, 0, 0]);
    round.power = FULL;
    expect(seenAfter(round, nothing, 0.1).has("buttonlit")).toBe(true);
  });
});

describe("the big one", () => {
  it("everybody but the nurse sees it coming, and then they are all flat at once", () => {
    const looksAt = (seconds: number) => {
      const round = there([0, "cop", 0.6], [4, "riot", 0.6], [8, "nurse", 0.6]);
      round.power = FULL;
      return seenAfter(round, slam, seconds);
    };
    const count = (seconds: number, name: Name) =>
      looksAt(seconds).seen.filter((s) => s.what === name).length;
    expect(count(0.15, "scared")).toBe(2);
    expect(count(0.15, "hammer")).toBe(3);
    expect(count(0.35, "out")).toBe(2);
    expect(count(0.35, "kind")).toBe(1);
    expect(count(1.4, "hammer")).toBe(2);
  });
});

describe("sound", () => {
  it("every voice is short, not silent, and never too loud", () => {
    for (const [name, voice] of Object.entries(VOICE)) {
      if (typeof voice !== "function") continue;
      const samples = voice(24000, 1);
      const most = samples.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
      expect(most, name).toBeGreaterThan(0.4);
      expect(most, name).toBeLessThanOrEqual(1);
      expect(samples.length / 24000, name).toBeLessThan(0.8);
      expect(Math.abs(samples.at(-1) as number), name).toBeLessThan(0.05);
    }
  });

  it("goes up in a row, and the nurse is no bonk", () => {
    const round = there([4, "cop", 0.5], [5, "nurse", 0.5]);
    hit(round, 4);
    const pitch = (row: number) =>
      heardOf(round.told, RUBBER, row).hits.find((h) => h.what === "bonk")?.pitch ?? 0;
    expect(pitch(1)).toBeLessThan(pitch(10));
    expect(pitch(18)).toBe(pitch(99));
    round.told = [];
    hit(round, 5);
    expect(heardOf(round.told, RUBBER, 0).hits.map((h) => h.what)).toEqual(["ow", "thud"]);
  });

  it("the big one is heard twice: when it falls, and when it lands", () => {
    const round = there([4, "cop", 0.5]);
    round.power = FULL;
    slam(round);
    const { hits, later } = heardOf(round.told, RUBBER, 1);
    expect(hits.map((h) => h.what)).toEqual(["falls"]);
    expect(later.length).toBeGreaterThan(2);
  });
});
