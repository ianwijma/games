/**
 * The coin pusher: a plate slides out and back over a floor full of coins. A coin that falls before it when it is back
 * gets the whole push. What goes over the edge is yours, and what falls past the sides is for the house. The coins are round
 * things that push each other, so nothing here is drawn from a hat. Pure.
 */
import type { Rng } from "../map/index";
import { drawPrize } from "./prizes";
import type { Game, Own, Paid, View } from "./table";

/** The floor, in thumbs: across, and from the back wall to the edge. */
export const [WIDE, DEEP] = [10, 12] as const;
/** Half as wide as a coin, and as something that lies on them. */
export const [COIN, THING] = [0.55, 0.85] as const;
/** How far the plate is out at least and at most, and how many seconds that takes, there and back. */
const [BACK, OUT, TAKES] = [2.6, 5.2, 4.6] as const;
/** Where a coin comes down, when the plate is not there. */
const LANDS = 4.1;
/** From here on there is a gap at both sides. */
export const GAPS = 7.6;
/** Dollars of one coin, seconds from one to the next, and on how many places you can drop one. */
export const [WORTH, WAITS, LANES] = [5, 0.35, 5] as const;
/** So many coins later something new lies on them. And at most so many of those at the same time. */
const [NEW_THING, MOST_THINGS] = [30, 3] as const;
/** The most that fits on a page's screen, and on the wire. */
const MOST = 110;
/** Steps in a second, and how often everything is pushed apart in one of them. */
const [RATE, ROUNDS] = [30, 5] as const;
/** What still lies on top of something else moves so far aside in one round, at most. */
const SLIDES = 0.06;

/** A coin (-1) or a prize, and where its middle is. */
interface Piece {
  what: number;
  x: number;
  y: number;
}
export interface PusherView extends View {
  game: "pusher";
  /** Goes up with every coin. */
  round: number;
  price: number;
  /** How far the plate is out, in thumbs. */
  plate: number;
  /** Everything on the floor, in the order of `packed`. */
  pieces: string;
  /** Dollars that went over the edge since they sat down, and what else did last. */
  won: number;
  got: number | null;
}
interface Machine {
  round: number;
  /** Seconds of the plate, and until the next coin. */
  time: number;
  waits: number;
  /** Always the same place for the same coin, so a page knows which one moved. */
  pieces: (Piece | null)[];
  won: number;
  got: number | null;
  /** Steps that are still to do. */
  owes: number;
}

/** How far the plate is out so many seconds later. It turns round without a shock. */
export function plateAt(time: number): number {
  const part = (time / TAKES) % 1;
  const there = part < 0.5 ? part * 2 : 2 - part * 2;
  return BACK + (OUT - BACK) * there * there * (3 - 2 * there);
}
const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const two = (v: number, all: number) => {
  const n = Math.max(0, Math.min(1295, Math.round((v / all) * 1295)));
  return `${DIGITS[Math.floor(n / 36)]}${DIGITS[n % 36]}`;
};
/** Five letters for each: what it is, across, and away from the wall. An empty place is five dots. */
export const packed = (pieces: readonly (Piece | null)[]): string =>
  pieces
    .map((p) => (p ? `${DIGITS[p.what + 1]}${two(p.x, WIDE)}${two(p.y, DEEP)}` : "....."))
    .join("");
export function unpacked(text: string): (Piece | null)[] {
  const out: (Piece | null)[] = [];
  for (let k = 0; k + 5 <= text.length; k += 5) {
    const one = text.slice(k, k + 5);
    const of = (from: number, all: number) =>
      (Number.parseInt(one.slice(from, from + 2), 36) / 1295) * all;
    out.push(
      one[0] === "."
        ? null
        : { what: DIGITS.indexOf(one[0] as string) - 1, x: of(1, WIDE), y: of(3, DEEP) },
    );
  }
  return out;
}
export const sizeOf = (p: Pick<Piece, "what">): number => (p.what < 0 ? COIN : THING);

export class Pusher implements Game {
  private readonly machines = new Map<number, Machine>();
  constructor(private readonly rng: Rng) {}

  private at(seat: number): Machine {
    const old = this.machines.get(seat);
    if (old) return old;
    const { rng } = this;
    const pieces: Piece[] = [];
    // Full to the edge, in rows as coins lie, but not as neat.
    const high = COIN * 1.75;
    for (let row = 0; OUT + COIN + row * high < DEEP - 0.1; row++) {
      for (let x = COIN + (row % 2) * COIN; x < WIDE - COIN + 0.01; x += COIN * 2.02) {
        if (rng.next() < 0.1) continue;
        const [dx, dy] = [rng.next() - 0.5, rng.next() - 0.5];
        pieces.push({ what: -1, x: x + dx * 0.2, y: OUT + COIN + row * high + dy * 0.2 });
      }
    }
    const one: Machine = {
      ...{ round: 0, time: rng.next() * TAKES, waits: 0, pieces, won: 0, got: null, owes: 0 },
    };
    this.machines.set(seat, one);
    for (let k = 0; k < 2; k++) this.puts(one);
    // It played a while already, so nothing hangs in the air when somebody sits down.
    for (let k = 0; k < RATE * TAKES; k++) this.push(one, []);
    return one;
  }
  /** Something new on the coins, in the middle of the floor. */
  private puts(m: Machine) {
    if (m.pieces.filter((p) => p && p.what >= 0).length >= MOST_THINGS) return;
    const { rng } = this;
    const x = THING + rng.next() * (WIDE - 2 * THING);
    this.lay(m, { what: drawPrize(rng, "coins"), x, y: OUT + THING + rng.next() * 1.5 });
  }
  private lay(m: Machine, p: Piece) {
    const free = m.pieces.indexOf(null);
    if (free >= 0) m.pieces[free] = p;
    else if (m.pieces.length < MOST) m.pieces.push(p);
  }
  sit(seat: number) {
    Object.assign(this.at(seat), { won: 0, got: null });
  }

  /** `what`: above which place they drop it. */
  ask(seat: number, what: number, much: number, cash: number): number {
    const m = this.at(seat);
    if (what >= LANES || much !== WORTH || cash < WORTH || m.waits > 0) return 0;
    if (m.pieces.length >= MOST && !m.pieces.includes(null)) return 0;
    const { rng } = this;
    const x = ((what + 0.5) / LANES) * WIDE + (rng.next() - 0.5) * 0.7;
    // On the plate it slides off at once.
    this.lay(m, { what: -1, x, y: Math.max(LANDS, plateAt(m.time) + COIN) });
    m.round++;
    m.waits = WAITS;
    if (m.round % NEW_THING === 0) this.puts(m);
    return WORTH;
  }
  step(dt: number): Paid[] {
    const out: Paid[] = [];
    for (const [seat, m] of this.machines) {
      m.waits = Math.max(0, m.waits - dt);
      m.owes += dt * RATE;
      for (; m.owes >= 1; m.owes--) {
        const over: Piece[] = [];
        this.push(m, over);
        for (const { what } of over) {
          if (what < 0) {
            m.won += WORTH;
            out.push({ seat, much: WORTH, bet: WORTH });
          } else {
            m.got = what;
            out.push({ seat, much: 0, bet: WORTH, prize: what });
          }
        }
      }
    }
    return out;
  }
  /** One small step of the plate and of all that lies there. `over`: what fell over the edge. */
  private push(m: Machine, over: Piece[]) {
    m.time += 1 / RATE;
    const front = plateAt(m.time);
    const { pieces } = m;
    const all = pieces.filter((p): p is Piece => p !== null);
    for (const p of all) {
      const size = sizeOf(p);
      if (p.y < front + size) p.y = front + size;
    }
    all.sort((a, b) => a.y - b.y);
    for (let round = 0; round < ROUNDS; round++) {
      for (let i = 0; i < all.length; i++) {
        const p = all[i] as Piece;
        const size = sizeOf(p);
        for (let j = i + 1; j < all.length; j++) {
          const q = all[j] as Piece;
          const need = size + sizeOf(q);
          let [dx, dy] = [q.x - p.x, q.y - p.y];
          // They are in order, so all that comes after this one is too far away as well. A bit more, because they move.
          if (dy > need + 0.3) break;
          const d = dx * dx + dy * dy;
          if (d >= need * need) continue;
          let far = Math.sqrt(d);
          // Exactly on top of each other: to the edge.
          if (far < 0.001) [dx, dy, far] = [0.0003 * (i % 2 ? 1 : -1), 0.001, 0.001];
          const more = Math.min(SLIDES, need - far);
          const [nx, ny] = [dx / far, dy / far];
          // The one closer to the edge gives way: behind the other is the plate.
          p.x -= nx * more * 0.35;
          p.y -= ny * more * 0.2;
          q.x += nx * more * 0.65;
          q.y += ny * more * 0.8;
        }
        const own = sizeOf(p);
        if (p.y < front + own) p.y = front + own;
        // Walls at the back, and further on a gap that a coin falls into.
        if (p.y < GAPS) p.x = Math.max(own, Math.min(WIDE - own, p.x));
      }
    }
    for (const [k, p] of pieces.entries()) {
      if (!p) continue;
      if (p.y > DEEP) over.push(p);
      if (p.y > DEEP || p.x < 0 || p.x > WIDE) pieces[k] = null;
    }
  }
  owed(): number {
    return 0;
  }
  leave(): number {
    return 0;
  }
  /** All that is in there, for whoever breaks it. */
  get worth(): number {
    return 20 * WORTH;
  }
  view(seat: number): Own<PusherView> {
    const { round, time, pieces, won, got } = this.at(seat);
    const plate = Math.round(plateAt(time) * 100) / 100;
    return { game: "pusher", round, price: WORTH, plate, pieces: packed(pieces), won, got };
  }
}
