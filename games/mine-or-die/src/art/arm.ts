/**
 * The arm (spec 1C "Arm and inventory intake", d207, d209): a base in the middle of its tile and a
 * jointed arm with a two-fingered hand. `rot` is the direction it puts items down (the front); it
 * grabs from the tile behind. Idle, it faces the grab side. A swing is one number `s` from 0 to 1:
 *
 *   0       idle at the back, hand low over the source, open
 *   0 - 0.5 grab (the hand closes), lift, swing to the front, lower: the host's phase 1
 *   0.5     at the front, hand low over the target: phase 2 (waiting); the hand opens as it ends
 *   0.5 - 1 release, lift, swing back, lower, open: the host's phase 3
 *
 * The page turns a picture (`phase`, the tick it began) into `s` (`armCycle`) and draws the frame
 * nearest to it, so the cache holds `ARM_FRAMES + 1` pictures per turn. Every drawing sits in tile
 * space with the tile's north corner at the origin.
 */
import type { ArmPhase } from "../types";
import { box, type Ctx, circle, ellipse, LC, lighten, P, type Pt, poly, polyline } from "./draw";

const DIR: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** Frames of the whole cycle (`s` 0 to 1 in this many steps). */
export const ARM_FRAMES = 40;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const smooth = (v: number): number => v * v * (3 - 2 * v);

/**
 * Where the swing is (`s`, 0 to 1) for a picture: the phase, the host tick it began, the tick now
 * (a fraction is fine), the cheat time `rate` and the ticks one swing takes. Waiting at the front is
 * halfway; idle is 0.
 */
export function armCycle(
  p: ArmPhase,
  at: number,
  tick: number,
  rate: number,
  swingTicks: number,
): number {
  if (p === 0) return 0;
  if (p === 2) return 0.5;
  const u = clamp01(((tick - at) * Math.max(0, rate)) / swingTicks);
  return p === 1 ? 0.5 * u : 0.5 + 0.5 * u;
}

/**
 * Where a moving arm's swing is when the page only knows it moves (the area says "moving", not
 * which tick a swing began): the whole cycle (out and back, `2 * swingTicks` host ticks) played in a
 * loop on the clock, shifted by `offset` ticks so neighbours do not swing in step. With `rate` 0 the
 * loop stands still at the back (0), whatever the offset.
 */
export function armLoop(tick: number, rate: number, swingTicks: number, offset: number): number {
  if (rate <= 0) return 0;
  const period = 2 * swingTicks;
  const at = (((tick * rate + offset) % period) + period) % period;
  return at / period;
}

/** The nearest drawn frame (0 to `ARM_FRAMES`) of a swing position. */
export const armFrame = (s: number): number => Math.round(clamp01(s) * ARM_FRAMES);

/** Shape of the arm at a swing position. */
export interface ArmPose {
  /** The hand's direction from the base, radians in tile space. */
  yaw: number;
  /** How far out the hand is from the tile's centre, tile units. */
  reach: number;
  /** The hand's height, px. */
  hand: number;
  /** 0 closed, 1 open. */
  open: number;
}

const REACH_END = 0.82;
const REACH_MID = 0.52;
/** The hand's height over the ground at the two ends and at the top of the swing, px. */
const HAND_LOW = 9;
const HAND_HIGH = 35;

export function armPose(rot: number, s: number): ArmPose {
  const back = DIR[(((rot + 2) % 4) + 4) % 4] as readonly [number, number];
  const yawBack = Math.atan2(back[1], back[0]);
  const m = s <= 0.5 ? 2 * s : 2 - 2 * s;
  const w = clamp01((m - 0.12) / 0.76);
  const lift = Math.sin(Math.PI * w);
  const open = s <= 0.5 ? 1 - smooth(clamp01(s / 0.06)) : smooth(clamp01((s - 0.5) / 0.06));
  return {
    yaw: yawBack + Math.PI * smooth(w),
    reach: REACH_END - (REACH_END - REACH_MID) * lift,
    hand: HAND_LOW + (HAND_HIGH - HAND_LOW) * lift,
    open,
  };
}

/** The point an item in the hand sits at: tile units from the north corner, and its height in px. */
export function armHand(rot: number, s: number): [number, number, number] {
  const p = armPose(rot, s);
  return [0.5 + p.reach * Math.cos(p.yaw), 0.5 + p.reach * Math.sin(p.yaw), p.hand - 1];
}

// ---- the drawing ----

/** One tile unit straight up is this many px, for the two-link reach. */
const UNIT = 32;
const LINK = 0.56;
const SHOULDER = 24;

const ORANGE = "#d9772a";
const STEEL = "#a4a098";

/** A thick jointed limb: a dark outline stroke, then the colour on top, then a thin highlight. */
function limb(c: Ctx, a: Pt, b: Pt, colour: string): void {
  polyline(c, [a, b], { stroke: LC, width: 11.4, cap: "round" });
  polyline(c, [a, b], { stroke: colour, width: 7.4, cap: "round" });
  polyline(c, [a, b], { stroke: lighten(colour, 0.35), width: 2, cap: "round", alpha: 0.8 });
}

function joint(c: Ctx, p: Pt, r: number): void {
  circle(c, p[0], p[1], r, { fill: "#c8c4bc", stroke: LC, width: 1.8 });
  circle(c, p[0], p[1], r * 0.38, { fill: LC });
}

/** The arm at swing position `s` (0 to 1) turned for `rot`, one tile, north corner at the origin. */
export function drawArm(c: Ctx, rot: number, s: number): void {
  const pose = armPose(rot, s);
  const cos = Math.cos(pose.yaw);
  const sin = Math.sin(pose.yaw);
  const at = (r: number, z: number): Pt => P(0.5 + r * cos, 0.5 + r * sin, z);

  // the hand's shadow on the ground, and the base's
  const ground = at(pose.reach, 0);
  ellipse(c, ground[0], ground[1], 9, 4.4, { fill: "#000", alpha: 0.32 });
  poly(c, [P(0.2, 0.2), P(0.8, 0.2), P(0.8, 0.8), P(0.2, 0.8)], {
    fill: "#000",
    alpha: 0.28,
  });

  // two links meeting at an elbow that bends up
  const dz = (pose.hand + 8) / UNIT - SHOULDER / UNIT;
  const d = Math.max(0.05, Math.hypot(pose.reach, dz));
  const h = Math.sqrt(Math.max(0.0004, LINK * LINK - (d / 2) * (d / 2)));
  const elbowR = pose.reach / 2 + (-dz / d) * h;
  const elbowZ = SHOULDER + (pose.hand + 8 - SHOULDER) / 2 + (pose.reach / d) * h * UNIT;
  const shoulder = at(0, SHOULDER);
  const elbow = at(elbowR, elbowZ);
  const wrist = at(pose.reach, pose.hand + 8);

  const behind = pose.reach * (cos + sin) < -0.05; // the hand is on the far side of the base

  const drawBase = (): void => {
    box(c, 0.24, 0.24, 0.52, 0.52, 6, "#8a8278");
    box(c, 0.38, 0.38, 0.24, 0.24, 9, "#6a645c", 6);
    box(c, 0.34, 0.34, 0.32, 0.32, 9, ORANGE, 15);
    const lamp = P(0.66, 0.66, 19);
    circle(c, lamp[0], lamp[1], 1.6, { fill: "#fff0a0", stroke: LC, width: 1 });
  };
  const drawLimbs = (): void => {
    limb(c, shoulder, elbow, ORANGE);
    limb(c, elbow, wrist, STEEL);
    joint(c, shoulder, 5.4);
    joint(c, elbow, 5.8);
    // the hand: two fingers hanging from the wrist, apart when open, together when closed
    // the sideways direction of the hand (across the arm), as a unit step on the screen
    const sideX = (-sin - cos) * 26;
    const sideY = (-sin + cos) * 13;
    const sideLen = Math.hypot(sideX, sideY) || 1;
    const spread = 2.4 + 6 * pose.open;
    for (const sgn of [-1, 1]) {
      const tip: Pt = [
        wrist[0] + (sideX / sideLen) * spread * sgn,
        wrist[1] + (sideY / sideLen) * spread * sgn + 9,
      ];
      polyline(c, [wrist, tip], { stroke: LC, width: 6, cap: "round" });
      polyline(c, [wrist, tip], { stroke: "#d8d2c6", width: 3, cap: "round" });
    }
    joint(c, wrist, 4.2);
  };
  if (behind) {
    drawLimbs();
    drawBase();
  } else {
    drawBase();
    drawLimbs();
  }
}
