/**
 * The slot machine. The prize is drawn first, and then the reels show signs that fit. It gives back 92 of every 100 dollars,
 * and wins once in four and a half pulls. No win is smaller than the bet, and the reels never say "nearly" on purpose. Pure.
 */
import type { Rng } from "../map/index";
import type { House } from "./house";
import type { Game, Own, Paid, View } from "./table";

export const SIGNS = [
  { id: "donut", label: "Donuts", pays: 2, chance: 0.12 },
  { id: "cuffs", label: "Handcuffs", pays: 3, chance: 0.06 },
  { id: "siren", label: "Sirens", pays: 5, chance: 0.03 },
  { id: "crowbar", label: "Crowbars", pays: 10, chance: 0.013 },
  { id: "tooth", label: "Gold teeth", pays: 25, chance: 0.004 },
  { id: "car", label: "Getaway cars", pays: 50, chance: 0.0014 },
  // This one pays all that is in the safe. How often that happens: see `SAFE`.
  { id: "safe", label: "Safes", pays: 0, chance: 0 },
] as const;
export type SignId = (typeof SIGNS)[number]["id"];
const SAFE_SIGN = SIGNS.length - 1;
/** Of every dollar in the machine so much goes to whoever cracks the safe, one day. */
const SAFE = 0.05;
export type Reels = readonly [number, number, number];

/** Three signs, and how many dollars they are worth. `safe`: what is in the safe of this house. */
export function pull(rng: Rng, bet: number, safe: number): { reels: Reels; worth: number } {
  let left = rng.next();
  const most = Math.max(bet, safe);
  const chance = (SAFE * bet) / most;
  if (left < chance) return { reels: [SAFE_SIGN, SAFE_SIGN, SAFE_SIGN], worth: most };
  left -= chance;
  for (const [n, { chance, pays }] of SIGNS.entries()) {
    if (left < chance) return { reels: [n, n, n], worth: bet * pays };
    left -= chance;
  }
  const any = () => rng.int(SIGNS.length);
  let reels: Reels;
  do reels = [any(), any(), any()];
  while (reels[0] === reels[1] && reels[1] === reels[2]);
  return { reels, worth: 0 };
}

/** Seconds from the pull until the last reel stands still. Then the money comes, and the next pull can begin. */
export const TURNS = 2.8;
/** The part of that after which each reel stands still. */
export const STANDS = [0.5, 0.71, 0.92] as const;

export interface SlotsView extends View {
  game: "slots";
  /** The bets there are, and what is in the safe. */
  bets: readonly number[];
  safe: number;
  /** Goes up with every pull, so a page knows that its reels have to turn. */
  round: number;
  reels: Reels;
  /** What went in with the last pull, and what comes out when the reels stand still. */
  bet: number;
  won: number;
}
interface Machine {
  round: number;
  reels: Reels;
  bet: number;
  won: number;
  /** Seconds until the reels stand still. */
  left: number;
}

/** What they ask for: a pull. */
export const PULL = 0;

export class Slots implements Game {
  /** One for every stool: round a carousel everybody has a machine of their own. */
  private readonly machines = new Map<number, Machine>();
  constructor(
    private readonly house: House,
    private readonly rng: Rng,
  ) {}
  private at(seat: number): Machine {
    const old = this.machines.get(seat);
    if (old) return old;
    // Nobody pulled here yet: three different signs.
    const from = this.rng.int(SIGNS.length);
    const signs = [0, 2, 4].map((k) => (from + k) % SIGNS.length) as [number, number, number];
    const one = { round: 0, reels: signs, bet: 0, won: 0, left: 0 };
    this.machines.set(seat, one);
    return one;
  }
  sit(seat: number) {
    this.at(seat);
  }
  ask(seat: number, what: number, much: number, cash: number): number {
    const { house, rng } = this;
    const m = this.at(seat);
    if (what !== PULL || !house.pulls.includes(much) || much > cash) return 0;
    if (m.left > 0) return 0;
    house.gets(much);
    const { reels, worth } = pull(rng, much, house.safe);
    Object.assign(m, { reels, bet: much, won: house.gives(worth), left: TURNS });
    m.round++;
    return much;
  }
  step(dt: number): Paid[] {
    const out: Paid[] = [];
    for (const [seat, m] of this.machines) {
      if (m.left <= 0) continue;
      m.left -= dt;
      if (m.left > 0) continue;
      m.left = 0;
      if (m.won > 0) out.push({ seat, much: m.won, bet: m.bet });
    }
    return out;
  }
  /** The reels turn on without them, and the money is theirs. */
  owed(seat: number): number {
    const m = this.machines.get(seat);
    return m && m.left > 0 ? m.won : 0;
  }
  leave(seat: number): number {
    const much = this.owed(seat);
    this.machines.delete(seat);
    return much;
  }
  view(seat: number): Own<SlotsView> {
    const { round, reels, bet, won } = this.at(seat);
    const { pulls: bets, safe } = this.house;
    return { game: "slots", bets, safe, round, reels, bet, won };
  }
}
