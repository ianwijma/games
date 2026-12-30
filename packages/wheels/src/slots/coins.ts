/**
 * Coins that come out of a machine one after the other and fall in its tray. Without physics: a coin knows before
 * it falls where it will lie, and gets there with a throw and two small jumps. So nothing can go wrong with it,
 * and it costs nothing. Centimetres and seconds.
 */
import type { Point } from "@games/stage";
import type { Stand } from "../draw/round";

export const COIN = { radius: 1.05, thick: 0.2 } as const;

/** Out of the machine, and out of the air above it. */
const FALL = 0.34;
const RAIN = 0.72;
/** Seconds, and how high. */
const JUMPS = [
  [0.17, 1.3],
  [0.1, 0.4],
] as const;
/** From when it comes out until it lies still. */
export const LANDED = FALL + JUMPS[0][0] + JUMPS[1][0];
/** More than this lie on top of each other where nobody sees them. */
const MOST = 200;
/** A heap is at most so many coins high. */
const HIGH = 13;

export interface Tray {
  /** Half of its width inside, how high its floor is, and from where to where it goes to the player. */
  half: number;
  floor: number;
  deep: readonly [from: number, to: number];
  /** Where they come out. */
  chute: Point;
}
interface Coin {
  born: number;
  /** From where, how long it falls, and where it will lie. */
  from: Point;
  fall: number;
  to: Point;
  lean: number;
  leans: number;
  turns: number;
  /** How many of its three hits were heard. */
  heard: number;
}
/** A coin that hits the tray, or another coin (`soft`). `nth`: its first, second or third hit. */
export interface CoinHit {
  nth: number;
  x: number;
  soft: boolean;
}

export interface Coins {
  /** So many from now on. Gives the seconds until the last one lies still. */
  spit(count: number, now: number): number;
  /** So many out of the air above the machine, from this height, in so many seconds: for a jackpot. */
  rain(count: number, now: number, height: number, seconds: number): void;
  clear(): void;
  /** Hits since the last time. */
  hits(now: number): CoinHit[];
  stands(now: number): Stand[];
}

/** `luck` gives numbers from 0 to 1. */
export function createCoins({ half, floor, deep, chute }: Tray, luck: () => number): Coins {
  let all: Coin[] = [];
  let next = 0;

  /** More of them in the middle, and one that lands on others lies higher: a heap. */
  const place = (): Point => {
    const x = ((luck() + luck() + luck()) / 1.5 - 1) * (half - COIN.radius - 0.3);
    const z = deep[0] + COIN.radius + luck() * (deep[1] - deep[0] - COIN.radius * 2);
    const near = ({ to }: Coin) => Math.hypot(to[0] - x, to[2] - z) < COIN.radius * 1.15;
    const under = Math.min(HIGH, all.filter(near).length);
    return [x, floor + COIN.thick * (0.6 + under * 0.95), z];
  };
  const hitsAt = (coin: Coin, nth: number) =>
    coin.born + coin.fall + JUMPS.slice(0, nth).reduce((sum, [long]) => sum + long, 0);
  const add = (born: number, fall: number, start: (to: Point, leans: number) => Point) => {
    const [to, leans] = [place(), luck() * Math.PI * 2];
    const flat = to[1] < floor + COIN.thick;
    all.push({
      ...{ born, fall, to, leans, heard: 0, from: start(to, leans) },
      ...{ lean: flat ? 0 : luck() * 0.34, turns: 1 + Math.floor(luck() * 2) },
    });
    if (all.length > MOST) all = all.slice(-MOST);
  };

  return {
    spit(count, now) {
      const each = Math.max(0.045, Math.min(0.13, 2.2 / Math.max(1, count)));
      next = Math.max(next, now);
      for (let i = 0; i < count; i++) {
        add(next, FALL, (_, leans) => [chute[0] + Math.sin(leans) * 1.5, chute[1], chute[2]]);
        next += each * (0.8 + luck() * 0.4);
      }
      return next - now + LANDED;
    },
    rain(count, now, height, seconds) {
      for (let i = 0; i < count; i++) {
        // Nearly straight down, in front of the machine, so they fall past the drums.
        const start = (to: Point): Point => [to[0] * 1.05, height, Math.max(to[2], deep[0] + 2)];
        add(now + ((i + luck()) / count) * seconds, RAIN, start);
      }
    },
    clear() {
      all = [];
      next = 0;
    },
    hits(now) {
      const out: CoinHit[] = [];
      for (const coin of all) {
        while (coin.heard < 3 && now >= hitsAt(coin, coin.heard)) {
          out.push({ nth: coin.heard, x: coin.to[0], soft: coin.to[1] > floor + COIN.thick });
          coin.heard++;
        }
      }
      return out;
    },
    stands(now) {
      const out: Stand[] = [];
      for (const { born, from, fall, to, lean, leans, turns } of all) {
        let t = now - born;
        if (t < 0) continue;
        const [x, y, z] = to;
        if (t < fall) {
          const p = t / fall;
          const at: Point = [
            from[0] + (x - from[0]) * p,
            from[1] + (y - from[1]) * p * p,
            from[2] + (z - from[2]) * p,
          ];
          out.push({ at, lean: lean + (1 - p) * turns * Math.PI, leans });
          continue;
        }
        t -= fall;
        let [up, tilt] = [0, 0];
        for (const [i, [long, high]] of JUMPS.entries()) {
          if (t < long) {
            const u = t / long;
            [up, tilt] = [4 * high * u * (1 - u), Math.sin(u * Math.PI) * (i === 0 ? 0.7 : 0.25)];
            break;
          }
          t -= long;
        }
        out.push({ at: [x, y + up, z], lean: lean + tilt, leans });
      }
      return out;
    },
  };
}
