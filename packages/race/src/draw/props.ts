/** What stands and lies on the track: things to fall over, the line, and the car that waits behind it. Pure. */
import type { Triangles } from "@games/stage";
import { MANY } from "../crooks";
import { luck } from "../luck";
import { createTin } from "./tin";

/** How wide a lane is, in centimetres. */
export const LANE = 10.4;
export const WIDE = LANE * MANY;
/** The middle of a lane, from left to right. */
export const laneAt = (who: number): number => (who - (MANY - 1) / 2) * LANE;

/** A rope over all lanes, between two posts. It is made for a height of 1. */
export const ropeShape = (): Triangles => {
  const half = WIDE / 2 + 1.2;
  const tin = createTin();
  const line = Array.from({ length: 25 }, (_, k) => {
    const x = -half + (k / 24) * half * 2;
    return [x, 1 - 0.1 * Math.cos((x / LANE) * Math.PI * 2) * 0.5, 0] as const;
  });
  tin.rod(line, 0.26, "#d8c39a", { kind: "flat" });
  for (const side of [-1, 1]) {
    tin.box([side * half - 0.7, 0, -0.7], [side * half + 0.7, 1.7, 0.7], "#8d949d", { round: 0.2 });
  }
  return tin.done();
};
/** A wet place on one lane. */
export const puddleShape = (): Triangles =>
  createTin()
    .ball([0, 0, 0], [LANE * 0.44, 0.16, 3.6], "#7fb4d6", { kind: "wet", fine: 14 })
    .ball([LANE * 0.24, 0, 1.9], [LANE * 0.2, 0.15, 2], "#7fb4d6", { kind: "wet", fine: 10 })
    .done();
/** Marbles that somebody lost, on one lane. */
export const marblesShape = (): Triangles => {
  const tin = createTin();
  const roll = luck(5);
  const colours = ["#d3564a", "#e6c04e", "#5aa0c8", "#6fb377", "#efeae0"] as const;
  for (let k = 0; k < 11; k++) {
    const x = (roll() - 0.5) * LANE * 0.78;
    tin.ball([x, 0.58, (roll() - 0.5) * 6], 0.58, colours[k % 5] as "#d3564a", { fine: 7 });
  }
  return tin.done();
};
export const bananaShape = (): Triangles => {
  const tin = createTin().ball([0, 0.75, 0], [0.5, 0.75, 0.5], "#f2cf3a", { kind: "tin", fine: 8 });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    tin.rod(
      [
        [0.3 * c, 1.1, 0.3 * s],
        [1.4 * c, 0.75, 1.4 * s],
        [2.5 * c, 0.2, 2.5 * s],
      ],
      0.42,
      "#f2cf3a",
      { kind: "tin" },
    );
  }
  return tin.done();
};

/** One board of the belt: it is `BOARD` long, and comes in two greys. */
export const BOARD = 8;
export const boardShape = (): Triangles =>
  createTin()
    .box([-WIDE / 2, -0.6, -BOARD / 2 + 0.12], [WIDE / 2, 0, BOARD / 2 - 0.12], "#ffffff", {
      round: 0.1,
      kind: "dyed",
    })
    .done();

/** The line in black and white. It lies on the belt. */
export const lineShape = (): Triangles => {
  const tin = createTin();
  const size = LANE / 4;
  for (let k = 0; k < MANY * 4; k++) {
    for (const row of [0, 1]) {
      const x = -WIDE / 2 + k * size;
      const colour = (k + row) % 2 === 0 ? "#f4efe2" : "#1d1f26";
      tin.box([x, 0, row * size], [x + size, 0.07, (row + 1) * size], colour, {
        round: 0,
        kind: "flat",
      });
    }
  }
  return tin.done();
};

/** The getaway car, with its back door to the line. It stands along +z. */
export const carShape = (): Triangles => {
  const tin = createTin()
    .box([-8, 1.6, 2], [8, 6.4, 34], "#d8dde3", { round: 1.1 })
    .box([-6.8, 6.2, 8], [6.8, 11, 24], "#d8dde3", { round: 1.3 })
    .box([-5.6, 7, 7.7], [5.6, 10, 8.2], "#2a3440", { round: 0.3 })
    .box([-7, 7, 10], [7, 10, 15.4], "#2a3440", { round: 0.3 })
    .box([-7, 7, 16.6], [7, 10, 22], "#2a3440", { round: 0.3 })
    .box([-5.6, 7, 23.8], [5.6, 10, 24.3], "#2a3440", { round: 0.3 })
    .box([-8.4, 2, 1.4], [8.4, 3.1, 2.4], "#a9b0b8", { round: 0.3, kind: "metal" })
    .box([-8.4, 2, 33.6], [8.4, 3.1, 34.6], "#a9b0b8", { round: 0.3, kind: "metal" });
  for (const side of [-1, 1]) {
    tin
      .ball([side * 6, 4.6, 2], [1, 0.8, 0.35], "#d3362c", { fine: 8 })
      .ball([side * 6, 4.6, 34], [1.1, 1, 0.4], "#fff2c4", { fine: 8 });
    for (const z of [8.5, 27]) {
      tin.ball([side * 7.4, 2.3, z], [1.3, 2.5, 2.5], "#1d1f26", { fine: 10 });
      tin.ball([side * 8.3, 2.3, z], [0.6, 1.2, 1.2], "#c9ced4", { kind: "metal", fine: 8 });
    }
  }
  return tin.done();
};

/** A ring of brass on the belt, around the feet of the one that is yours. You see it from every side. */
export const markShape = (): Triangles =>
  createTin()
    .shell(
      [
        [4.9, 0.02],
        [4.9, 0.4],
        [4, 0.4],
        [4, 0.02],
      ],
      "#f6bd3a",
      { flat: 1, sides: 40, kind: "flat" },
    )
    .done();
