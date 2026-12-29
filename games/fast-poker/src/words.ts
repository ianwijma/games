/** What the screen says, in words. Pure. */
import {
  alive,
  type Did,
  handText,
  handWorth,
  KINDS,
  pokerSeat,
  type SeatSaid,
} from "@games/cards/poker";
import { type Config, emptyIn } from "./config";
import { CAST, CREWS } from "./crews";
import { type Chair, netOf, standing, type View } from "./game";
import type { Notes, Peak } from "./notes";

export const number = (n: number): string => n.toLocaleString("en");
/** With a plus or a minus in front of it. */
export const signed = (n: number): string =>
  n === 0 ? "0" : n < 0 ? `−${number(-n)}` : `+${number(n)}`;
export const times = (n: number): string => ["never", "once", "twice"][n] ?? `${number(n)} times`;

export interface Named {
  id: string;
  name: string;
}
export function nameOf(chair: Chair | undefined, players: readonly Named[]): string {
  if (!chair) return "Somebody";
  if (chair.guest !== null) return CAST[chair.guest]?.name ?? "Somebody";
  return players.find((p) => p.id === chair.player)?.name ?? "Somebody";
}

/** Two cards and what lies on the table: what is that? Short, because eight stand beside each other. */
const SHORT = [
  "High",
  "Pair",
  "Two pair",
  "Three",
  "Straight",
  "Flush",
  "Full",
  "Four",
  "Str. flush",
];
const DID: Record<Did, string> = {
  ...{ "": "", thinks: "", chose: "Ready", out: "Out", stay: "Stay", double: "Double" },
  ...{ all: "All in", won: "", lost: "" },
};
/** What stands under the name of somebody: what they did, what they have, or how many chips. */
export function underName(said: SeatSaid, board: readonly number[], has: number): string {
  if (said.cards.length === 2 && board.length >= 3 && said.did !== "out") {
    return SHORT[handWorth([...said.cards, ...board]).kind] ?? "";
  }
  if (said.did === "won") return `+${number(said.got)}`;
  return DID[said.did] || number(has);
}

/**
 * The chips of somebody, as far as the table has shown it. The last one who chooses settles it for all at
 * once, so what the host says is ahead of the cups that still have to go up, and of who won. `done`: all
 * of it was seen.
 */
export function seenChips(
  { table, purses }: Pick<View, "table" | "purses">,
  seat: number,
  said: SeatSaid | undefined,
  done: boolean,
): number {
  const has = purses[seat] ?? 0;
  const own = pokerSeat(table, seat);
  if (!own) return has;
  const covered = (own.under?.much ?? 0) + Math.max(0, own.put - (said?.put ?? own.put));
  return Math.max(0, has + covered - (table.phase === "show" && !done ? own.got : 0));
}

/** What you have in your hand: only while you can see it. */
export const inHand = (cards: readonly number[], board: readonly number[]): string =>
  cards.some((c) => c < 0) || cards.length < 2 ? "" : handText(handWorth([...cards, ...board]));

export interface Told {
  headline: string;
  why: string;
  how: "won" | "lost" | "none";
}
/** Who has the pot, as everybody has just seen it. */
export function toldOf(view: View, seat: number, name: (seat: number) => string): Told | null {
  const { table } = view;
  if (table.phase !== "show") return null;
  const still = alive(table);
  if (still.length === 0) {
    return { headline: "Everybody is out", why: "The pot stays", how: "none" };
  }
  const own = pokerSeat(table, seat);
  const won = still.filter((s) => s.got > 0).sort((a, b) => b.got - a.got);
  const mine = own && own.got > 0 ? own.got - own.put : null;
  const shown = still.length > 1;
  const [best] = won;
  const what = best && shown ? handText(handWorth([...best.cards, ...table.board])) : "";
  if (mine !== null) {
    const shares = won.length > 1;
    const why = shown ? inHand(own?.cards ?? [], table.board) : "Nobody followed you";
    return { headline: `${shares ? "You share it" : "You win"} ${signed(mine)}`, why, how: "won" };
  }
  const who = won.map((s) => name(s.seat));
  return {
    headline: `${who.slice(0, 2).join(" and ")} ${who.length > 1 ? "share it" : "wins"}`,
    ...{ why: what || "Nobody followed", how: "lost" },
  };
}

/** How the evening is won, in one line. */
export function wayText({ win, hands, goal, chips }: Config): string {
  if (win === "hands") return `Most chips after ${hands} hands wins`;
  if (win === "knockout") return "Until one has everything";
  if (win === "chips") return `First to ${number(goal * chips)} chips wins`;
  return "Until you stop";
}
/** Where you are in the evening. */
export function whereText({ config, table }: View): string {
  const hand = Math.max(1, table.hand);
  if (config.win === "hands") {
    return hand === config.hands ? "Last hand" : `Hand ${hand} of ${config.hands}`;
  }
  return `Hand ${hand}`;
}

/** What somebody has to know who sits down, in a few lines: only what is so at this table. */
export function howItGoes(config: Config): string[] {
  const empty = {
    lend: "No chips left? The bank lends you some. That is taken off at the end",
    friend: "No chips left? A friend can slide you some",
    out: "No chips left? Then you are out",
  }[emptyIn(config)];
  return [
    "Best five cards win: your two and the five on the table",
    "Everybody chooses at once under a cup. Stay, double or out",
    "It costs 1 step, then 2, then 4. Doubled? Then the others follow or go",
    wayText(config),
    empty,
  ];
}

/** The end of the evening, in one line. */
export function endText(view: View, seat: number, name: (seat: number) => string): string {
  const [first, second] = standing(view);
  if (first === undefined) return "That was it";
  if (second !== undefined && netOf(view, first) === netOf(view, second)) {
    const both = [first, second].map((s) => (s === seat ? "you" : name(s)));
    return `The evening is for ${both.join(" and ")}`;
  }
  return first === seat ? "You won the evening!" : `${name(first)} won the evening`;
}

/** Something to tease each other with. */
export interface Award {
  title: string;
  seat: number;
  detail: string;
}
/** Only when there really is something to say, and one for each thing. */
export function awardsOf(view: Pick<View, "notes" | "owes">): Award[] {
  const { notes, owes } = view;
  const out: Award[] = [];
  const most = (
    title: string,
    much: (n: Notes, seat: number) => number,
    detail: (n: Notes, much: number) => string,
    least = 1,
  ) => {
    const all = notes.map((n, seat) => ({ seat, n, much: much(n, seat) }));
    const top = all.reduce((a, b) => (b.much > a.much ? b : a));
    if (top.much < least) return;
    out.push({ title, seat: top.seat, detail: detail(top.n, top.much) });
  };
  const at = (peak: Peak | null) => `in hand ${peak?.hand ?? 1}`;
  most(
    "Most won in one hand",
    (n) => n.best?.much ?? 0,
    (n, much) => `+${number(much)}, ${at(n.best)}`,
  );
  most(
    "Most lost in one hand",
    (n) => n.worst?.much ?? 0,
    (n, much) => `−${number(much)}, ${at(n.worst)}`,
  );
  most(
    "Most hands won",
    (n) => n.won,
    (n, much) => `${much} of ${n.hands}`,
  );
  most(
    "Biggest liar",
    (n) => n.secrets?.lies ?? 0,
    (n, much) => {
      const worked = n.secrets?.worked ?? 0;
      return `Doubled with nothing ${times(much)}. It ${worked ? `worked ${times(worked)}` : "never worked"}`;
    },
  );
  most(
    "Caught lying",
    (n) => n.secrets?.caught ?? 0,
    (_, much) => `${times(much)[0]?.toUpperCase()}${times(much).slice(1)}`,
  );
  most(
    "Best cards",
    (n) => n.secrets?.top?.score ?? 0,
    (n) => {
      const top = n.secrets?.top;
      return top ? handText({ ...top, name: KINDS[top.kind] ?? "" }) : "";
    },
  );
  most(
    "Loves to double",
    (n) => n.doubles,
    (_, much) => times(much),
    3,
  );
  most(
    "Hard to chase away",
    (n) => n.follows,
    (_, much) => `Followed ${times(much)}`,
    2,
  );
  most(
    "Most careful",
    (n) => (n.hands > 3 ? n.outs / n.hands : 0),
    (n) => `Out in ${n.outs} of ${n.hands} hands`,
    0.4,
  );
  most(
    "Best friend of the bank",
    (_, seat) => owes[seat] ?? 0,
    (_, much) => `Borrowed ${number(much)}`,
  );
  return out;
}

export const crewText = (crew: number): string => CREWS[crew]?.name ?? "";
