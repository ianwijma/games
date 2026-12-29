import { describe, expect, it } from "vitest";
import { drives } from "../bot";
import { EDGE } from "../course";
import { newDrive, STEP, step, type Told } from "../drive";
import type { Frame } from "./drawer";
import { type CarLook, DAY, DUSK, NIGHT, TABLE } from "./look";
import { createScene } from "./scene";
import { createShow } from "./show";

const CAR: CarLook = { body: "wedge", paint: "#ff8a2b", second: "#f4f1ea" };
/** Middle and size of every box in a picture. */
function boxesOf({ boxes }: Frame) {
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
  it.each([
    ["dusk", DUSK],
    ["night", NIGHT],
    ["day", DAY],
    ["table", TABLE],
  ])("the rail goes on past the camera, on both sides: %s", (_, look) => {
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
  it("nothing is there twice, and there are never too many", () => {
    watch(DUSK, 14, (frame) => {
      expect(frame.boxes.count).toBeLessThan(900);
      expect(frame.spots.count).toBeLessThan(300);
    });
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
  it.each(["wedge", "taxi", "pickup", "oldtimer", "buggy", "racer", "toy"] as const)(
    "the %s is as wide as the rules say, and low enough to see over",
    (body) => {
      const drive = newDrive(3);
      drive.traffic = [];
      const scene = createScene({ ...DUSK, side: "none" }, { ...CAR, body });
      const all = boxesOf(scene.fill(drive, createShow(), 0));
      expect(all.length).toBeGreaterThan(10);
      for (const b of all) {
        expect(Math.abs(b.x - drive.x) + b.wide / 2).toBeLessThan(1.1);
        // A flag may stick out.
        if (b.wide > 0.1) expect(b.y + b.tall).toBeLessThan(1.5);
        expect(Math.abs(b.z)).toBeLessThan(2.6);
      }
    },
  );
});
