import { describe, expect, test } from "vitest";
import { AIMS, type Grip, HOLD, RING, TAP, Thumb } from "./thumb";

/** A thumb that went down at 100, 100 on the clock 0. The world looks every 16 milliseconds. */
function down(grip: Grip): Thumb {
  const t = new Thumb();
  t.press(100, 100, 0, grip);
  return t;
}
/** How often the world sees a shot between these moments, one look every 16 milliseconds. */
function looks(t: Thumb, from: number, to: number) {
  const out = [];
  for (let now = from; now < to; now += 16) out.push(t.read(now));
  return out;
}

describe("a gun", () => {
  test("a tap is one shot, however short it is", () => {
    const t = down("shoots");
    // Down and up again between two looks of the world.
    t.lift(5);
    expect(t.read(16)).toMatchObject({ fire: true, tap: true, aim: null });
    expect(t.read(32)).toMatchObject({ fire: false, tap: false });
  });

  test("a tap that slides a bit still shoots, and that way", () => {
    const t = down("shoots");
    t.move(100, 100 + AIMS + 6);
    expect(t.read(16).fire).toBe(false);
    t.lift(90);
    const shot = t.read(96);
    expect(shot).toMatchObject({ fire: true, tap: true });
    expect(shot.aim).toBeCloseTo(Math.PI / 2);
  });

  test("held still it shoots straight on until they let go, and turns along when the thumb moves", () => {
    const t = down("shoots");
    expect(looks(t, 0, HOLD).every((p) => !p.fire)).toBe(true);
    expect(looks(t, HOLD, HOLD + 400).every((p) => p.fire && p.aim === null)).toBe(true);
    t.move(100 - AIMS - 5, 100);
    const now = t.read(700);
    expect(now.fire).toBe(true);
    expect(Math.abs(now.aim ?? 0)).toBeCloseTo(Math.PI);
    t.lift(720);
    expect(looks(t, 720, 900).some((p) => p.fire)).toBe(false);
  });

  test("pushed only a bit it aims, and shoots nothing when they let go of it later", () => {
    const t = down("shoots");
    t.move(100 + AIMS + 10, 100);
    expect(looks(t, 16, 900).every((p) => !p.fire && p.aim === 0)).toBe(true);
    t.lift(TAP + 700);
    expect(looks(t, 960, 1100).some((p) => p.fire)).toBe(false);
  });

  test("past the ring it shoots, also when that was over before the world looked", () => {
    const t = down("shoots");
    t.move(100 + RING + 4, 100);
    expect(looks(t, 16, 200).every((p) => p.fire)).toBe(true);
    const flick = down("shoots");
    flick.move(100 + RING + 4, 100);
    flick.lift(10);
    expect(flick.read(16)).toMatchObject({ fire: true, aim: 0 });
    expect(flick.read(32).fire).toBe(false);
  });
});

describe("something to throw", () => {
  test("it is held back as long as the thumb is down, further with the thumb further out", () => {
    const t = down("throws");
    expect(t.read(16)).toMatchObject({ fire: true, aim: null, out: null, off: false });
    t.move(100, 100 - (AIMS + RING) / 2);
    const half = t.read(200);
    expect(half.out).toBeCloseTo(0.5);
    expect(half.aim).toBeCloseTo(-Math.PI / 2);
    t.move(100, 100 - RING - 40);
    expect(t.read(300).out).toBe(1);
    t.lift(900);
    // The world saw it, so letting go is all there is left to say.
    expect(t.read(912)).toMatchObject({ fire: false, off: false });
  });

  test("back in the middle they change their mind", () => {
    const t = down("throws");
    t.move(160, 100);
    expect(t.read(16).fire).toBe(true);
    t.move(103, 101);
    expect(t.read(32)).toMatchObject({ fire: false, off: true });
    // And out again they do want it.
    t.move(150, 100);
    expect(t.read(48)).toMatchObject({ fire: true, off: false });
    t.move(101, 100);
    t.lift(60);
    expect(t.read(64)).toMatchObject({ fire: false, off: true });
  });

  test("a tap throws too, and nothing flies when a call takes the thumb away", () => {
    const quick = down("throws");
    quick.lift(6);
    expect(quick.read(16).fire).toBe(true);
    expect(quick.read(32)).toMatchObject({ fire: false, off: false });
    const lost = down("throws");
    lost.move(150, 100);
    lost.read(16);
    lost.cancel();
    expect(lost.read(32)).toMatchObject({ fire: false, off: true });
  });
});

test("fists hit at once, and as long as the thumb is down", () => {
  const t = down("hits");
  expect(t.read(0)).toMatchObject({ fire: true, tap: true });
  expect(looks(t, 16, 500).every((p) => p.fire && !p.tap)).toBe(true);
  t.lift(510);
  expect(t.read(512).fire).toBe(false);
});
