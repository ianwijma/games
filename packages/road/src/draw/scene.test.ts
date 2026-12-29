import { describe, expect, it } from "vitest";
import { drives } from "../bot";
import { EDGE, KINDS, type Kind } from "../course";
import { newDrive, STEP, step, type Told } from "../drive";
import type { Frame } from "./drawer";
import { createKit, type Rgb, turned } from "./kit";
import { type Body, type CarLook, DAY, DESERT, DUSK, NIGHT, SNOW, TABLE } from "./look";
import { BODIES } from "./mine";
import { createScene } from "./scene";
import { createShow } from "./show";
import { drawOther } from "./traffic";

const CAR: CarLook = { body: "wedge", paint: "#ff8a2b", second: "#f4f1ea" };
const LOOKS = [
  ["dusk", DUSK],
  ["night", NIGHT],
  ["day", DAY],
  ["desert", DESERT],
  ["snow", SNOW],
  ["table", TABLE],
] as const;
/** Middle and size of every box in a picture. */
function boxesOf({ boxes }: Pick<Frame, "boxes">) {
  return Array.from({ length: boxes.count }, (_, i) => {
    const [x, y, z, wide, tall, long] = boxes.data.subarray(i * 16, i * 16 + 6);
    return { x, y, z, wide, tall, long } as Record<
      "x" | "y" | "z" | "wide" | "tall" | "long",
      number
    >;
  });
}
/** Drives for a while and looks at every tenth picture. */
function watch(look: typeof DUSK, seconds: number, see: (frame: Frame, eye: number) => void) {
  const drive = newDrive(3);
  const show = createShow();
  const scene = createScene(look, CAR);
  for (let k = 0; k * STEP * 2 < seconds; k++) {
    const told: Told[] = [];
    for (let i = 0; i < 2; i++) {
      if (k % 2 === 0) drives(drive);
      step(drive);
      told.push(...drive.told);
    }
    // The police is there half of the time: then the camera stands further back.
    drive.hot = k % 600 < 300 ? 5 : 0;
    show.next(drive, told, STEP * 2);
    if (k % 10 === 0) see(scene.fill(drive, show, 0), show.eye.z);
  }
}

describe("what stands along the road", () => {
  it.each(LOOKS)("the rail goes on past the camera, on both sides: %s", (_, look) => {
    watch(look, 14, (frame, eye) => {
      for (const side of [-1, 1]) {
        const rail = boxesOf(frame)
          .filter((b) => b.long >= 16 && b.wide < 0.5 && Math.abs(b.x - side * (EDGE + 1.1)) < 0.2)
          .map((b) => [b.z - b.long / 2, b.z + b.long / 2] as const)
          .sort((a, b) => b[1] - a[1]);
        // From behind the camera to far away, piece after piece.
        let to = eye;
        for (const [front, back] of rail) {
          expect(back).toBeGreaterThanOrEqual(to - 0.01);
          to = Math.min(to, front);
        }
        expect(to).toBeLessThan(-200);
      }
    });
  });
  it.each(LOOKS)("is never too much for a phone, and never on the road: %s", (_, look) => {
    watch(look, 14, (frame) => {
      expect(frame.boxes.count).toBeLessThan(1400);
      expect(frame.spots.count).toBeLessThan(600);
    });
    // Without traffic there is only your car and what goes over the road.
    const drive = newDrive(3);
    const show = createShow();
    const scene = createScene(look, CAR);
    drive.traffic = [];
    for (drive.far = 0; drive.far < 1500; drive.far += 37) {
      for (const b of boxesOf(scene.fill(drive, show, 0))) {
        const mine = Math.abs(b.z) < 3 && Math.abs(b.x - drive.x) < 1.2;
        if (mine || b.y > 6) continue;
        expect(Math.abs(b.x) - b.wide / 2).toBeGreaterThan(EDGE);
      }
    }
  });
  it("snow falls, but not for somebody who wants it calm", () => {
    const drive = newDrive(3);
    drive.traffic = [];
    const spots = (look: typeof SNOW, calm: boolean) =>
      createScene(look, CAR).fill(drive, createShow(undefined, { calm }), 0).spots.count;
    expect(spots(SNOW, false)).toBeGreaterThan(spots(SNOW, true) + 100);
    expect(spots(DUSK, false)).toBe(spots(DUSK, true));
  });
});

describe("the line of your best run", () => {
  it("stands where it ended, and is gone when you are past it", () => {
    const drive = newDrive(3);
    const show = createShow();
    const scene = createScene(DUSK, CAR);
    const plain = scene.fill(drive, show, 0).boxes.count;
    scene.best = 100;
    const with_ = scene.fill(drive, show, 0);
    expect(with_.boxes.count).toBeGreaterThan(plain + 30);
    expect(boxesOf(with_).filter((b) => Math.abs(b.z + 100) < 0.01).length).toBeGreaterThan(20);
    drive.far = 130;
    scene.best = null;
    const later = scene.fill(drive, show, 0).boxes.count;
    scene.best = 100;
    expect(scene.fill(drive, show, 0).boxes.count).toBe(later);
  });
});

describe("the cars that you can drive", () => {
  it.each(Object.keys(BODIES) as Body[])(
    "the %s is as wide as the rules say, and low enough to see over",
    (body) => {
      const drive = newDrive(3);
      drive.traffic = [];
      const show = createShow();
      const scene = createScene({ ...DUSK, side: "none" }, { ...CAR, body });
      // Some of them move by themselves.
      for (show.time = 0; show.time < 2; show.time += 0.13) {
        const all = boxesOf(scene.fill(drive, show, 0));
        expect(all.length).toBeGreaterThan(10);
        for (const b of all) {
          expect(Math.abs(b.x - drive.x) + b.wide / 2).toBeLessThan(1.1);
          // A flag may stick out.
          if (b.wide > 0.1) expect(b.y + b.tall).toBeLessThan(1.52);
          expect(b.y).toBeGreaterThan(-0.01);
          expect(Math.abs(b.z)).toBeLessThan(2.6);
        }
      }
    },
  );
});

describe("the traffic", () => {
  it.each(["car", "van", "truck"] as Kind[])("no %s looks bigger than it is", (kind) => {
    const { wide, long } = KINDS[kind];
    const seen = new Set<number>();
    for (let luck = 0.01; luck < 1; luck += 0.02) {
      const kit = createKit(DUSK);
      drawOther(kit, kind, [0.5, luck], { x: 0, z: 0 });
      const all = boxesOf(kit);
      seen.add(Math.round(all.reduce((sum, b) => sum + b.wide * b.tall * b.long, 0) * 100));
      for (const b of all) {
        expect(Math.abs(b.x) + b.wide / 2).toBeLessThan(wide / 2 + 0.12);
        expect(Math.abs(b.z) + b.long / 2).toBeLessThan(long / 2 + 0.2);
      }
      // And none that looks smaller: what you cannot drive through, you can see.
      const [left, right] = [
        Math.min(...all.map((b) => b.x - b.wide / 2)),
        Math.max(...all.map((b) => b.x + b.wide / 2)),
      ];
      expect(right - left).toBeGreaterThan(wide - 0.05);
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});

describe("a part that is turned inside a car that is turned", () => {
  /** Where a point goes, as the graphics card does it: around z, then x, then y. */
  const go = ([yaw, pitch, roll]: Rgb, [x, y, z]: Rgb): number[] => {
    const [a, b] = [
      x * Math.cos(roll) - y * Math.sin(roll),
      x * Math.sin(roll) + y * Math.cos(roll),
    ];
    const [c, d] = [
      b * Math.cos(pitch) - z * Math.sin(pitch),
      b * Math.sin(pitch) + z * Math.cos(pitch),
    ];
    return [a * Math.cos(yaw) + d * Math.sin(yaw), c, d * Math.cos(yaw) - a * Math.sin(yaw)];
  };
  it("ends up where both turns bring it", () => {
    const [whole, part, point]: Rgb[] = [
      [0.4, -0.9, 0.3],
      [-0.7, 0.5, 1.1],
      [0.3, 1.2, -0.8],
    ] as [Rgb, Rgb, Rgb];
    const both = go(turned(whole as Rgb, part as Rgb), point as Rgb);
    const one = go(whole as Rgb, go(part as Rgb, point as Rgb) as unknown as Rgb);
    for (const k of [0, 1, 2]) expect(both[k]).toBeCloseTo(one[k] as number, 9);
  });
});
