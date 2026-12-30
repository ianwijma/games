import { describe, expect, test } from "vitest";
import { Flick, keyOf, placeAt, REST, ROUND, roundOf, SEEN, SLIDE, TAP, wayOf } from "./flick";
import { DEAD, FULL, Pad } from "./pad";

/** The middle of the wheel, above the button at 300, 800. */
const RING = { x: 200, y: 500 };
const [X, Y] = [300, 800];
function down(): Flick {
  const f = new Flick();
  f.press(X, Y, 0);
  return f;
}
const onRing = (place: number, count = 8) => {
  const way = wayOf(place, count);
  return [RING.x + Math.cos(way) * ROUND, RING.y + Math.sin(way) * ROUND] as const;
};

describe("the button of the wheel", () => {
  test("places go with the clock, from the top", () => {
    expect([placeAt(0, -1, 8), placeAt(1, 0, 8), placeAt(0, 1, 8), placeAt(-1, 0, 8)]).toEqual([
      0, 2, 4, 6,
    ]);
    for (const count of [2, 3, 8, 9]) {
      for (let n = 0; n < count; n++) {
        const way = wayOf(n, count);
        expect(placeAt(Math.cos(way), Math.sin(way), count)).toBe(n);
      }
    }
  });

  test("a short tap is a tap, also when the thumb trembles. A longer one is not", () => {
    const f = down();
    f.move(X + SLIDE / 2, Y, 60);
    expect(f.tapped(TAP - 20)).toBe(true);
    expect(f.tapped(TAP + 20)).toBe(false);
    expect(f.points(8, RING, 60)).toBeNull();
  });

  test("a quick flick only needs its direction, however far it goes", () => {
    for (const [dx, dy, place] of [
      [0, -40, 0],
      [40, 0, 2],
      [-30, 30, 5],
      [-40, 0, 6],
      // All the way into the wheel, before anybody saw it.
      [0, -200, 0],
    ] as const) {
      const f = down();
      f.move(X + dx, Y + dy, 90);
      expect(f.tapped(90)).toBe(false);
      expect(f.points(8, RING, 90), `${dx} ${dy}`).toBe(place);
    }
  });

  test("whoever looks first slides onto the picture itself", () => {
    const f = down();
    for (let n = 0; n < 8; n++) {
      const [x, y] = onRing(n);
      f.move(x, y, SEEN + 200);
      expect(f.points(8, RING, SEEN + 200)).toBe(n);
    }
    // The middle of the wheel is nothing, and so is where they began.
    f.move(RING.x + 5, RING.y, SEEN + 300);
    expect(f.points(8, RING, SEEN + 300)).toBeNull();
    f.move(X + 3, Y, SEEN + 400);
    expect(f.points(8, RING, SEEN + 400)).toBeNull();
  });

  test("with a lot on it the wheel is bigger, and every place still fits beside the next one", () => {
    const f = down();
    const count = 12;
    const far = roundOf(count);
    expect(far).toBeGreaterThan(ROUND);
    expect(roundOf(8)).toBe(ROUND);
    for (let n = 0; n < count; n++) {
      const way = wayOf(n, count);
      f.move(RING.x + Math.cos(way) * far, RING.y + Math.sin(way) * far, SEEN + 200);
      expect(f.points(count, RING, SEEN + 200)).toBe(n);
    }
    // A button of 50 pixels, with its name below it.
    expect(2 * far * Math.sin(Math.PI / count)).toBeGreaterThan(50 + 14);
    expect([keyOf(0), keyOf(8), keyOf(9), keyOf(10)]).toEqual(["1", "9", "0", null]);
  });

  test("resting on a place opens what is behind it, and then nothing is chosen until they move on", () => {
    const f = down();
    const [x, y] = onRing(0);
    f.move(x, y, 500);
    expect(f.rests(500 + REST / 2)).toBe(false);
    f.move(x + 3, y, 500 + REST / 2);
    expect(f.rests(500 + REST)).toBe(true);
    f.again(800);
    expect(f.points(9, RING, 900)).toBeNull();
    const [tx, ty] = onRing(3, 9);
    f.move(tx, ty, 1000);
    expect(f.points(9, RING, 1000)).toBe(3);
  });
});

describe("the fingers on the map", () => {
  test("a second finger beside one that steers changes nothing, however long it stays", () => {
    const pad = new Pad();
    pad.press(1, 100, 700, 0);
    pad.move(1, 100, 700 - FULL);
    pad.press(2, 330, 760, 90);
    expect(pad.stick).toMatchObject({ id: 1, dy: -FULL });
    expect(pad.move(2, 300, 500)).toBe(1);
    pad.move(1, 130, 700 - FULL);
    expect(pad.stick).toMatchObject({ id: 1, dx: 30 });
    // Also when the first one lets go and comes back.
    pad.lift(1);
    expect(pad.stick).toBeNull();
    pad.press(1, 90, 690, 900);
    expect(pad.stick).toMatchObject({ id: 1, x: 90 });
    pad.lift(2);
    expect(pad.stick).not.toBeNull();
  });

  test("once all of them are let go, one that is still down does nothing until it comes down again (feedback 336)", () => {
    const pad = new Pad();
    pad.press(1, 100, 700, 0);
    pad.move(1, 100, 700 - FULL);
    // They went down, and nobody says that the thumb went up.
    pad.clear();
    expect(pad.move(1, 100, 600)).toBe(1);
    expect(pad.stick).toBeNull();
    // Any other finger steers at once.
    pad.press(2, 120, 650, 9000);
    pad.move(2, 160, 650);
    expect(pad.stick).toMatchObject({ id: 2, dx: 40 });
    pad.lift(1);
    expect(pad.stick).toMatchObject({ id: 2 });
  });

  test("a thumb that lies still for a while steers too", () => {
    const pad = new Pad();
    pad.press(1, 100, 700, 0);
    pad.press(2, 330, 760, 600);
    expect(pad.stick).toMatchObject({ id: 1 });
  });

  test("two that come down together zoom, and nobody walks", () => {
    const pad = new Pad();
    pad.press(1, 100, 400, 0);
    pad.move(1, 100 + DEAD / 2, 400);
    pad.press(2, 300, 400, 80);
    expect(pad.stick).toBeNull();
    // Twice as far apart is twice as close.
    let closer = 1;
    closer *= pad.move(1, 0, 400);
    closer *= pad.move(2, 392, 400);
    expect(closer).toBeCloseTo(0.5, 1);
    // With one of them up again the other one does not start to walk by itself.
    pad.lift(2);
    expect(pad.move(1, 40, 400)).toBe(1);
    expect(pad.stick).toBeNull();
    pad.lift(1);
    pad.press(3, 100, 700, 900);
    expect(pad.stick).toMatchObject({ id: 3 });
  });
});
