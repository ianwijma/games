/**
 * What you see but what decides nothing: the camera that comes after the car, sparks, the police in your
 * back and the crash. It takes what the rules told and the time since the last picture.
 */
import type { Drive, Told } from "../drive";
import type { Eye } from "./drawer";

/** From where you look, and how much of the feeling of speed there is. */
export interface CameraLook {
  /** Metres above the road, and behind the car when it stands still. */
  up: number;
  back: number;
  /** Degrees that it looks down. */
  down: number;
  /** Degrees from top to bottom: slow, and at 300 km/h. */
  wide: readonly [number, number];
}
export const CAMERAS = {
  low: { up: 2.5, back: 7, down: 7, wide: [66, 92] },
  behind: { up: 4.6, back: 9.4, down: 15, wide: [66, 90] },
  above: { up: 15, back: 11, down: 40, wide: [62, 74] },
} as const satisfies Record<string, CameraLook>;

interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds that are left. */
  left: number;
  spark: boolean;
  size: number;
  paint: boolean;
  turn: number;
}
export interface Wreck {
  id: number;
  side: -1 | 1;
  time: number;
  x: number;
  y: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** How far the other car was pushed, from 0 to 1. */
  push: number;
}
export interface Show {
  eye: Eye;
  time: number;
  /** Metres that it slides on after the crash. */
  after: number;
  wreck: Wreck | null;
  bits: Bit[];
  streaks: { x: number; y: number; z: number; long: number; much: number }[];
  /** How far away the police is: 0 on your bumper, 1 out of sight. */
  police: number;
  policeX: number;
  policeV: number;
  /** The car sinks at the back when it gets a push. */
  squat: number;
  /** Goes on in every picture. `calm`: no shaking, no stripes and no pushes of the camera. */
  next(drive: Drive, told: readonly Told[], dt: number): void;
}

const mix = (a: number, b: number, part: number) => a + (b - a) * part;
/** The part of the way that is done after `dt`, when most of it is done in `seconds`. */
const soon = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);

export function createShow(look: CameraLook, options: { calm?: boolean } = {}): Show {
  const { calm = false } = options;
  let cx = -1.7;
  let kick = 0;
  let shock = 0;
  let speed = 30;
  let rolls = 0;
  let sharp = 0;
  const chance = () => Math.random();
  const spray = (x: number, y: number, many: number, spark: boolean, wild: number) => {
    for (let k = 0; k < many; k++) {
      show.bits.push({
        ...{ x, y: y + chance() * 0.5, z: (chance() - 0.5) * 2.5, spark, paint: chance() < 0.5 },
        ...{ vx: (chance() - 0.5) * wild, vy: chance() * wild * 0.6, vz: chance() * wild * 0.9 },
        ...{
          left: spark ? 0.25 + chance() * 0.35 : 1.6,
          size: 0.15 + chance() * 0.4,
          turn: chance() * 6,
        },
      });
    }
  };
  const show: Show = {
    eye: { x: 0, y: look.up, z: look.back, down: (look.down * Math.PI) / 180, roll: 0, wide: 1.2 },
    ...{ time: 0, after: 0, wreck: null, bits: [], streaks: [], police: 1, policeX: 0, policeV: 0 },
    squat: 0,
    next(drive, told, dt) {
      show.time += dt;
      for (const t of told) {
        if (t.what === "near") {
          kick = Math.min(1.4, kick + 0.3 + t.grade * 0.22);
          if (t.grade === 3) spray(drive.x + t.side * 0.95, 0.5, 6, true, 7);
        } else if (t.what === "scrape") {
          shock = 1;
          spray(drive.x + t.side * 0.95, 0.5, 26, true, 13);
        } else if (t.what === "rail") {
          shock = Math.max(shock, 0.25);
          spray(drive.x + t.side * 0.95, 0.5, 8, true, 9);
        } else if (t.what === "over") {
          shock = 1.6;
          const v = drive.traffic.find((o) => o.id === t.id);
          const side = v && v.x < drive.x ? 1 : -1;
          show.wreck = { id: t.id, side, time: 0, x: 0, y: 0, yaw: 0, pitch: 0, roll: 0, push: 0 };
          sharp = drive.speed;
          spray(drive.x, 0.6, 40, true, 20);
          spray(drive.x, 0.6, 16, false, 15);
        }
      }
      const { wreck } = show;
      if (wreck) {
        wreck.time += dt;
        const t = wreck.time;
        // It flies up once, turns around, comes down and slides out.
        const slide = 1 - Math.exp(-t / 0.55);
        show.after += Math.max(0, sharp * 0.42 * Math.exp(-t / 0.5)) * dt;
        const air = Math.min(1, t / 0.75);
        wreck.y = 2.6 * 4 * air * (1 - air) * (1 - air * 0.35);
        if (t > 0.75) {
          const again = Math.min(1, (t - 0.75) / 0.3);
          wreck.y = 0.35 * 4 * again * (1 - again);
        }
        wreck.x = wreck.side * slide * 1.6;
        wreck.yaw = -wreck.side * slide * 3.9;
        wreck.pitch = -air * Math.PI * 2 * (1 - Math.exp(-t / 0.3));
        if (air >= 1) wreck.pitch = 0;
        wreck.roll = wreck.side * 0.9 * Math.sin(air * Math.PI);
        wreck.push = 1 - Math.exp(-t / 0.35);
      }
      speed = mix(speed, wreck ? 12 : drive.speed, soon(dt, wreck ? 0.35 : 0.3));
      kick *= Math.exp(-dt / 0.35);
      shock *= Math.exp(-dt / 0.22);
      show.squat = mix(show.squat, kick * 0.05, soon(dt, 0.08));

      const fast = Math.max(0, Math.min(1, (speed - 28) / 56));
      const degrees = mix(look.wide[0], look.wide[1], fast ** 0.85) + (calm ? 0 : kick * 5);
      const wide = (degrees * Math.PI) / 180;
      // It comes closer as it sees more, so your own car stays as big as it was.
      const close = Math.tan((look.wide[0] * Math.PI) / 360) / Math.tan(wide / 2);
      cx = mix(cx, drive.x + (wreck?.x ?? 0), soon(dt, 0.085));
      rolls = mix(rolls, calm ? 0 : -drive.vx * 0.0028, soon(dt, 0.1));
      const shake = calm ? 0 : fast ** 3 * 0.035 + shock * 0.3;
      const wave = (a: number, b: number) =>
        Math.sin(show.time * a) * 0.6 + Math.sin(show.time * b + 1.7) * 0.4;
      // Further back when the police is there, or you would not see it.
      const chased = drive.over ? 0 : 1 - show.police;
      show.eye = {
        x: cx * 0.86 + wave(61, 97) * shake,
        y: look.up * mix(1, close, 0.55) * (1 + chased * 0.22) + wave(73, 113) * shake,
        z: look.back * close + 0.6 + chased * 4.6,
        down: (look.down * Math.PI) / 180,
        roll: rolls + wave(47, 83) * shake * 0.035,
        wide,
      };

      const near = drive.hot > 0 ? 0.03 + 0.03 * Math.sin(show.time * 3) : drive.over ? 0.1 : 1;
      show.police = mix(show.police, near, soon(dt, near < 0.5 ? 0.35 : 0.8));
      const was = show.policeX;
      show.policeX = mix(show.policeX, drive.x * 0.85, soon(dt, 0.4));
      show.policeV = dt > 0 ? (show.policeX - was) / dt : 0;

      for (const p of show.bits) {
        p.left -= dt;
        p.vy -= 16 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // What comes off the car stays behind.
        p.z += (p.vz + (wreck ? 4 : 22)) * dt;
        p.turn += dt * 9;
        if (p.y < 0.05) {
          p.y = 0.05;
          p.vy *= -0.4;
          p.vx *= 0.6;
        }
      }
      show.bits = show.bits.filter((p) => p.left > 0 && p.z < show.eye.z - 1);
      if (calm) return;
      // Stripes of wind, at the edge of the picture and never over the road.
      const want = Math.round(Math.max(0, fast - 0.35) * 26);
      while (show.streaks.length < want) {
        const s = chance() < 0.5 ? -1 : 1;
        show.streaks.push({
          ...{ x: cx + s * (4.5 + chance() * 6), y: 0.8 + chance() * 6, z: -60 - chance() * 60 },
          ...{ long: 6 + fast * 9, much: 0.05 + fast * 0.1 },
        });
      }
      for (const s of show.streaks) s.z += (speed * 1.3 + 20) * dt;
      show.streaks = show.streaks.filter((s) => s.z < 8);
    },
  };
  return show;
}
