/**
 * What a machine or a table in a casino sounds like for who sits at it: every game its own ball, dice, cards or tin feet, and
 * what they win. The games that ask for quick hands make their own noise where it happens: see `designer/cabinet.tsx`.
 */
import type { BoardView } from "../casino/board";
import { BOARDS, luckOf, RIM, sides } from "../casino/boards";
import { LIFTS } from "../casino/claw";
import {
  BALL_HITS,
  BALL_LEAVES,
  type Big,
  bigOf,
  dealtAt,
  lies,
  pegsAt,
  RESTS,
  TURNS_ROUND,
  takingsOf,
  whirlAt,
} from "../casino/moments";
import { tripsAt } from "../casino/race";
import { STANDS, TURNS } from "../casino/slots";
import type { TableView } from "../casino/table";
import type { SoundName } from "./bank";
import type { Hear, Speaker } from "./mixer";

/** What of it can be heard. All of these only go up within one round. */
interface Heard {
  round: number;
  cards: number;
  /** Dollars on the table. */
  chips: number;
  /** It is decided: the ball or the dice roll now. */
  rolls: boolean;
  /** Dollars that came back for them, and what those cost. */
  won: number;
  bet: number;
  /** They had something on it, and it is over. */
  over: boolean;
}
const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

export function heardOf(t: TableView): Heard {
  const own = takingsOf(t);
  const none = { ...own, cards: 0, chips: 0, rolls: false, over: false };
  switch (t.game) {
    case "blackjack":
      return {
        ...none,
        cards: t.dealer.length + sum(t.hands.map((h) => h.cards.length)),
        chips: sum(t.hands.map((h) => h.bet)),
        over: t.phase === "paid" && own.bet > 0,
      };
    case "poker": {
      const cards = t.board.length + (t.phase === "wait" ? 0 : 2);
      return { ...none, cards, chips: t.pot, over: t.phase === "show" && own.bet > 0 };
    }
    case "claw":
      return { ...none, chips: t.price, rolls: t.phase === "lift" };
    case "slots":
    case "cabinet":
    // Its coins make their own sound, where they fall: see `designer/pusher/play.ts`.
    case "pusher":
      return none;
    default: {
      const chips = sum([...t.mine, ...t.others.flatMap((o) => o.bets)].map(([, much]) => much));
      const over = t.phase === "paid" && own.bet > 0;
      return { ...none, chips, rolls: t.phase !== "bet", over };
    }
  }
}

/** Seconds between two cards, and between two ticks of a reel. */
const [DEALS, TICKS] = [0.13, 0.085];
/** The most cards at once that are heard one by one. */
const MOST_CARDS = 6;
/** What a win sounds like, by how big it is. Only their own bet back is a chip on the table. */
const WINS: Readonly<Record<Big, SoundName>> = { 0: "chip", 1: "pays", 2: "win", 3: "jackpot" };

/** One sound, so many seconds from now. */
type Due = readonly [after: number, name: SoundName, how?: Hear];

/** The ball goes round and slower, falls, and hits a few of the walls between the numbers. */
function roulette(lasts: number): Due[] {
  const out: Due[] = [];
  const leaves = lasts * BALL_LEAVES;
  for (let t = 0; t < leaves; t += 0.2) {
    const part = t / leaves;
    out.push([t, "ball", { loud: 1 - part * 0.45, rate: 1.35 - part * 0.6 }]);
  }
  for (const [k, part] of BALL_HITS.entries()) {
    out.push([part * lasts, "pocket", { loud: 1 - k * 0.22, rate: 1 + k * 0.07 }]);
  }
  return out;
}
/** The leather on the pegs, slower and slower, until it leans on one and does not get over it. */
function moneywheel(lasts: number, [stop = 0]: readonly number[]): Due[] {
  const pegs = RIM.length * TURNS_ROUND - stop;
  return pegsAt(pegs, lasts, 0.055).map((t): Due => {
    const slow = whirlAt(t / lasts);
    return [t, "flap", { loud: 0.55 + slow * 0.45, rate: 1.25 - slow * 0.3 }];
  });
}
/** In the cup, and then one by one on the cloth. */
function dice(lasts: number, many: number): Due[] {
  const out: Due[] = [];
  for (let t = 0, k = 0; t < lasts * lies(0) - 0.2; t += 0.21, k++) {
    out.push([t, "shake", { rate: 0.95 + (k % 3) * 0.06, loud: 0.8 + (k % 2) * 0.2 }]);
  }
  for (let k = 0; k < many; k++) out.push([lasts * lies(k), "lands", { rate: 1 + k * 0.08 }]);
  return out;
}
/** Feet of tin, who falls on their nose, and the first one at the car. */
function race(lasts: number, result: readonly number[]): Due[] {
  const out: Due[] = [[0, "starts"]];
  for (let t = 0.35, k = 0; t < lasts; k++) {
    const part = t / lasts;
    out.push([t, "tin", { rate: 0.9 + (k % 4) * 0.07, loud: 0.6 + part * 0.4 }]);
    // They run faster when they see the car.
    t += 0.15 - part * 0.055;
  }
  for (const part of tripsAt(luckOf(result))) out.push([part * lasts, "tumbles"]);
  out.push([lasts, "bell"]);
  return out;
}
function boardSounds({ game, result }: BoardView): Due[] {
  const { shows } = BOARDS[game];
  switch (game) {
    case "roulette":
      return roulette(shows - RESTS.roulette);
    case "moneywheel":
      return moneywheel(shows - RESTS.moneywheel, result);
    case "dice":
      return dice(shows - RESTS.dice, 3);
    case "craps":
      return dice(shows - RESTS.craps, 2);
    case "race":
      return race(shows - RESTS.race, result);
    default:
      return sides(result).flatMap((cards, side) =>
        cards.map((_, k): Due => [dealtAt(side, k), "card", { rate: 0.94 + k * 0.06 }]),
      );
  }
}
/** A claw that goes down, and comes up again. */
function lift(): Due[] {
  const out: Due[] = [];
  for (let t = 0; t < LIFTS * 0.9; t += 0.19) {
    // Down it goes slower than up.
    out.push([t, "hoist", { rate: t < LIFTS * 0.3 ? 0.85 : 1.1 }]);
  }
  return out;
}
/** The reels stop one after the other, so there is less and less to hear. */
function slots(): Due[] {
  const out: Due[] = [[0, "chip"]];
  const ticks = Math.round((TURNS * STANDS[2]) / TICKS) - 2;
  for (let k = 0; k < ticks; k++) {
    const left = 1 - k / ticks;
    out.push([0.08 + k * TICKS, "reel", { loud: 0.4 + left * 0.5, rate: 0.9 + (k % 3) * 0.1 }]);
  }
  STANDS.forEach((part, k) => {
    out.push([part * TURNS, "stops", { rate: 1 + k * 0.1 }]);
  });
  return out;
}

export class Tables {
  private was: Heard | null = null;
  private game = "";
  private readonly due: { at: number; name: SoundName; how: Hear }[] = [];

  constructor(private readonly out: Speaker) {}

  /** `now`: seconds on any clock that goes on. Null: they do not sit at one. */
  listen(table: TableView | null, now: number) {
    if (!table) {
      this.was = null;
      this.due.length = 0;
      return;
    }
    const heard = heardOf(table);
    const { was } = this;
    const sits = was !== null && this.game === table.game;
    [this.was, this.game] = [heard, table.game];
    if (sits) this.changes(was, heard, table, now);
    for (let k = this.due.length - 1; k >= 0; k--) {
      const next = this.due[k];
      if (!next || next.at > now) continue;
      this.due.splice(k, 1);
      this.out.play(next.name, next.how);
    }
  }
  private changes(was: Heard, now: Heard, table: TableView, at: number) {
    const say = (after: number, name: SoundName, how: Hear = {}) =>
      this.due.push({ at: at + after, name, how });
    const all = (list: readonly Due[]) => {
      for (const [after, name, how] of list) say(after, name, how);
    };
    const { game } = table;
    const fresh = now.round !== was.round;
    if (game === "pusher") return;
    if (game === "slots") {
      if (!fresh) return;
      all(slots());
      if (now.won > 0) say(TURNS + 0.05, WINS[bigOf(now)]);
      return;
    }
    const cards = Math.min(MOST_CARDS, now.cards - (fresh ? 0 : was.cards));
    for (let k = 0; k < cards; k++) say(k * DEALS, "card", { rate: 0.94 + (k % 3) * 0.06 });
    if (now.chips > (fresh ? 0 : was.chips)) say(0, "chip");
    if (now.rolls && !was.rolls) {
      if (game === "claw") all(lift());
      else if ("result" in table) all(boardSounds(table));
    }
    const paid = now.won > 0 && was.won === 0;
    if (paid) say(0, WINS[bigOf(now)]);
    else if (now.over && !was.over && now.won === 0) say(0.1, "rake");
  }
}
