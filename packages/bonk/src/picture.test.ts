import { describe, expect, it } from "vitest";
import { DEEP, GAP, showOf, spotOf } from "./draw/machine";
import { holed, type Shape } from "./draw/shapes";
import { type Name, toys } from "./draw/toys";
import { FEELS } from "./feel";
import { aimedAt, createMotion } from "./motion";
import { hit, newRound, type Round } from "./round";
import { heardOf, VOICE } from "./sound";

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
const withHead = (hole: number, who: "cop" | "nurse" = "cop"): Round => {
  const round = newRound("quick", 1);
  round.heads[hole] = { ...{ id: 1, who, up: 0.56, age: 1, helmet: false, until: 1e9, speed: 0 } };
  return round;
};

describe("shapes", () => {
  it("a plate with a hole is as big as the plate without the hole", () => {
    const want = GAP * DEEP - Math.PI * 6.7 ** 2;
    expect(area(holed(GAP / 2, DEEP / 2, 6.7))).toBeCloseTo(want, -1);
  });

  it("every toy has points with a direction, and no more than fit", () => {
    for (const [name, pieces] of Object.entries(toys()) as [
      Name,
      ReturnType<typeof toys>[Name],
    ][]) {
      let count = 0;
      for (const { shape } of pieces) {
        count += shape.points.length / 6;
        for (let i = 0; i < shape.points.length; i += 6) {
          const n = shape.points.slice(i + 3, i + 6) as [number, number, number];
          expect(Math.abs(Math.hypot(...n) - 1), name).toBeLessThan(1e-3);
        }
      }
      expect(count, name).toBeLessThan(65536);
    }
  });

  it("the machine stays inside of what the camera shows", () => {
    const wide = Math.max(...showOf().map(([x]) => x));
    for (let hole = 0; hole < 9; hole++) expect(Math.abs(spotOf(hole)[0]) + 6.7).toBeLessThan(wide);
  });
});

describe("a finger", () => {
  it("means the hole that it is on", () => {
    const round = newRound("quick", 1);
    for (let hole = 0; hole < 9; hole++) {
      const { x, y } = above(spotOf(hole));
      expect(aimedAt(round, x + 3, y - 3, above)).toBe(hole);
    }
  });

  it("in between means who looks out, but never the nurse", () => {
    const [a, b] = [above(spotOf(3)), above(spotOf(4))];
    const x = a.x + (b.x - a.x) * 0.56;
    expect(aimedAt(newRound("quick", 1), x, a.y, above)).toBe(4);
    expect(aimedAt(withHead(3), x, a.y, above)).toBe(3);
    expect(aimedAt(withHead(3, "nurse"), x, a.y, above)).toBe(4);
  });
});

describe("a bonk", () => {
  /** What is on the stage so many seconds after the tap. */
  const seenAt = (seconds: number, feel = FEELS.rubber as (typeof FEELS)[keyof typeof FEELS]) => {
    const round = withHead(4);
    const motion = createMotion({ feel });
    hit(round, 4);
    motion.hear(round.told);
    motion.next(seconds);
    const seen: { what: Name; size: readonly number[] }[] = [];
    const scene = motion.scene(round);
    scene.fill((what, _, __, size) => seen.push({ what, size }));
    return { seen, scene };
  };
  const high = (seconds: number) => seenAt(seconds).seen.find((s) => s.what === "cop")?.size[1];

  it("sees it coming, goes flat, and is gone", () => {
    const { swing, stop, squash } = FEELS.rubber;
    expect(seenAt(swing / 2).seen.some((s) => s.what === "scared")).toBe(true);
    expect(high(swing / 2)).toBe(1);
    expect(high(swing + stop - 0.01)).toBeCloseTo(squash);
    expect(seenAt(swing + stop - 0.01).seen.some((s) => s.what === "out")).toBe(true);
    expect(high(swing + stop + 0.9)).toBeUndefined();
  });

  it("does not shake before the hammer is down, and not at all for who wants it calm", () => {
    const { swing } = FEELS.heavy;
    expect(seenAt(swing * 0.9, FEELS.heavy).scene.shake).toEqual([0, 0]);
    expect(Math.hypot(...seenAt(swing + 0.01, FEELS.heavy).scene.shake)).toBeGreaterThan(0.3);
    const motion = createMotion({ feel: FEELS.heavy, calm: true });
    const round = withHead(4);
    hit(round, 4);
    motion.hear(round.told);
    motion.next(swing + 0.01);
    expect(motion.scene(round).shake).toEqual([0, 0]);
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

  it("goes up in a row, and a nurse is no bonk", () => {
    const told = [
      { what: "bonk", hole: 4, who: "cop", id: 1, up: 0.5, grade: 0, points: 10 },
    ] as const;
    const pitch = (chain: number) =>
      heardOf(told, FEELS.rubber, chain).hits.find((h) => h.what === "bonk")?.pitch ?? 0;
    expect(pitch(1)).toBeLessThan(pitch(10));
    expect(pitch(18)).toBe(pitch(99));
    const ouch = heardOf([{ what: "ouch", hole: 4, id: 1, up: 0.5, points: -50 }], FEELS.rubber, 0);
    expect(ouch.hits.map((h) => h.what)).toEqual(["ow", "thud"]);
  });
});
