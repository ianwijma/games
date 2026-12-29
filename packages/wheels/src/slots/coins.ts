/**
 * Coins that come out of a machine one after the other and fall in its tray. Without physics: a coin knows before
 * it falls where it will lie, and gets there with a throw and two small jumps. So nothing can go wrong with it,
 * and it costs nothing. Centimetres and seconds.
 */
import type { Point } from "@games/stage";
import type { Stand } from "../draw/round";

export const COIN = { radius: 1.05, thick: 0.2 } as const;

const FALL = 0.34;
/** Seconds, and how high. */
const JUMPS = [
  [0.17, 1.3],
  [0.1, 0.4],
] as const;
/** From when it comes out until it lies still. */
export const LANDED = FALL + JUMPS[0][0] + JUMPS[1][0];
/** More than this lie on top of each other where nobody sees them. */
const MOST = 90;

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
    const under = Math.min(9, all.filter(near).length);
    return [x, floor + COIN.thick * (0.6 + under * 0.95), z];
  };
  const hitsAt = (coin: Coin, nth: number) =>
    coin.born + FALL + JUMPS.slice(0, nth).reduce((sum, [long]) => sum + long, 0);

  return {
    spit(count, now) {
      const each = Math.max(0.045, Math.min(0.13, 2.2 / Math.max(1, count)));
      next = Math.max(next, now);
      for (let i = 0; i < count; i++) {
        const to = place();
        const flat = to[1] < floor + COIN.thick;
        all.push({
          ...{ born: next, to, heard: 0 },
          ...{ lean: flat ? 0 : luck() * 0.34, leans: luck() * Math.PI * 2 },
          turns: 1 + Math.floor(luck() * 2),
        });
        next += each * (0.8 + luck() * 0.4);
      }
      all = all.slice(-MOST);
      return next - now + LANDED;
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
      for (const { born, to, lean, leans, turns } of all) {
        let t = now - born;
        if (t < 0) continue;
        const [x, y, z] = to;
        if (t < FALL) {
          const p = t / FALL;
          const aside = Math.sin(leans) * 1.5 * (1 - p);
          const at: Point = [
            chute[0] + aside + (x - chute[0]) * p,
            chute[1] + (y - chute[1]) * p * p,
            chute[2] + (z - chute[2]) * p,
          ];
          out.push({ at, lean: lean + (1 - p) * turns * Math.PI, leans });
          continue;
        }
        t -= FALL;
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
