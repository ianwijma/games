/** What the game says, in words. Pure. */
import { digit, LINES } from "@games/cards/baccarat";
import { AGAINST, OWN, playerOf } from "./bank";
import type { Config, Mode } from "./config";
import { CREW } from "./crew";
import { ALL, isLast, LAST, LINE } from "./nines";
import { facesOf, scoreOf, standing, type View } from "./state";

export const dollars = (n: number): string =>
  `${n < 0 ? "-" : ""}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
/** With a plus for what was won. */
export const change = (n: number): string => `${n > 0 ? "+" : ""}${dollars(n)}`;
export const percent = (part: number): string => `${Math.round(part * 100)}%`;
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const lower = (text: string) => text.slice(0, 1).toLowerCase() + text.slice(1);

/** Everybody at the table, by their seat. */
export function namesAt(
  { chairs }: Pick<View, "chairs">,
  nameOf: (player: string) => string | undefined,
): string[] {
  return chairs.map(({ player, guest }) =>
    player === null ? (CREW[guest ?? 0]?.name ?? "Somebody") : (nameOf(player) ?? "Somebody"),
  );
}
/** One or two letters for each, and no two of them alike if that is possible. */
export function lettersFor(names: readonly string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const all = [...name.replace(/\s+/g, "")];
    const first = (all[0] ?? "?").toUpperCase();
    const tries = [first, ...all.slice(1).map((c) => `${first}${c.toLowerCase()}`)];
    const free = tries.find((text) => !used.has(text)) ?? tries[0] ?? "?";
    used.add(free);
    return free;
  });
}
/** "Mo", or how many there are: more names do not fit on a phone. */
export const whoText = (names: readonly string[]): string =>
  names.length > 1 ? `${names.length} friends` : names.join();

export const SIDE_NAMES = ["Player", "Bank"] as const;
export const MODE_NAMES: Record<Mode, string> = {
  nines: "Nine cards: lay your own square",
  bank: "Hold the bank: go on, or take it?",
  squeeze: "The squeeze: Player or Bank",
};
export const nameOf = (mode: Mode): string => MODE_NAMES[mode].split(":")[0] ?? "";

/** When the evening is over, for who chooses it. */
export function endName({ mode, end, squares, rounds, times }: Config): string {
  if (end === "never") return "When you all want to stop";
  if (mode === "nines") return `After ${many(squares, "square")}`;
  if (mode === "squeeze") return `After ${rounds} rounds`;
  return `After ${many(times, "bank")} each`;
}
/** How far the evening is. */
export function farText({
  config,
  round,
  chairs,
}: Pick<View, "config" | "round" | "chairs">): string {
  const what = { nines: "Square", bank: "Bank", squeeze: "Round" }[config.mode];
  if (config.end === "never") return `${what} ${round}`;
  const most = {
    nines: config.squares,
    bank: config.times * chairs.length,
    squeeze: config.rounds,
  };
  return `${what} ${round} of ${most[config.mode]}`;
}

/** What somebody has to know who sits down, in a few lines. */
export function howItGoes(config: Config): string[] {
  const { mode, purse, look } = config;
  const count =
    "Closest to 9 wins, and only the last digit counts. 10, J, Q and K are nothing, an ace is 1";
  const lines: Record<Mode, string[]> = {
    nines: [
      "All of you get the same nine cards, one by one, and lay them in a square of your own",
      look === "edge"
        ? "Bend an edge to see what it can be, and choose a place. It opens when you all have"
        : "Bend it open, and choose a place",
      `Then the bank opens. Every row and column above it wins ${dollars(LINE)}, and all six ${dollars(ALL)}`,
      ...(config.end === "count" ? [`The last square pays ${LAST === 2 ? "double" : LAST}`] : []),
    ],
    bank: [
      `You all have ${dollars(purse)}, and there is no house: you play against each other`,
      "One of you is the bank and puts money in. The others bet against it, or one alone against all of it: banco!",
      "Both sides choose: one more card, or stay. That third card lies open",
      "When the bank wins it grows: go on with all of it, or take it. A loss, and it goes to the next one",
    ],
    squeeze: [
      `You all have ${dollars(purse)}. Bet on Player or Bank: both win as often, and pay 1 to 1`,
      "Who bets the most on a side bends its cards open, and all of you see it",
      "Meanwhile your bet has a fair price. Take it, or put as much again on it",
      "With five or less a side gets one more card. An 8 or 9 with two cards ends it at once",
    ],
  };
  const lends =
    mode === "nines"
      ? []
      : [`Broke? The house lends you ${dollars(purse)}. It goes off at the end`];
  return [count, ...lines[mode], ...lends, `The evening is over: ${lower(endName(config))}`];
}

const has = (hand: View["bank"]["hands"][0]) => digit(facesOf(hand));
/** The second line of the plate: what goes on now. `you`: your seat. */
export function lineOf(view: View, you: number, names: readonly string[]): string {
  const { phase, config, nines, bank, bend, ready } = view;
  const who = (seat: number | null) => (seat === null ? "Somebody" : (names[seat] ?? "Somebody"));
  if (you < 0) return "You are watching";
  if (phase === "over") return "That was the evening";
  if (config.mode === "nines") {
    if (phase === "lay") {
      if (ready[you]) return "Waiting for the others";
      return nines.n === 1 ? "Rows and columns: make 9" : `Card ${nines.n} of 9`;
    }
    if (phase === "bend") {
      return bend?.turner === you
        ? "Open the bank: low is good"
        : `${who(bend?.turner ?? null)} opens the bank`;
    }
    return farText(view);
  }
  if (config.mode === "squeeze") {
    if (phase === "bet") return ready[you] ? "Waiting for the others" : "Who gets closest to 9?";
    if (phase === "bend" && bend) {
      if (bend.turner === you) return "Yours: bend it open";
      return bend.turner === null ? "The table opens one" : `${who(bend.turner)} bends it open`;
    }
    return farText(view);
  }
  const { holder, leader, asks, end, pot } = bank;
  const mine = holder === you;
  if (phase === "stake") return mine ? "Your bank: what goes in?" : `${who(holder)} is the bank`;
  if (phase === "dare") {
    if (mine) return "Who dares?";
    return ready[you] ? "Waiting for the others" : `Bet against ${who(holder)}?`;
  }
  if (phase === "look") {
    if (mine || leader === you) return "Only you see your cards";
    return `${who(leader)} against ${who(holder)}`;
  }
  if (phase === "choose") {
    const seat = playerOf(bank, asks ?? AGAINST);
    return seat === you ? "One more card?" : `${who(seat)} thinks`;
  }
  if (phase === "bend") {
    if (bend?.turner === you) return "Your third card";
    return "One more card, open";
  }
  if (phase === "show") return "Everything opens";
  if (phase === "hold") return mine ? "Go on, or take it?" : `${who(holder)} has ${dollars(pot)}`;
  if (end === "nobody") return "Nobody dares";
  if (end === "took") return mine ? "It is yours" : `${who(holder)} takes it`;
  return farText(view);
}

/** How it ended, in big letters, and what it means for you. */
export function toldOf(
  view: View,
  you: number,
  names: readonly string[],
): { big: string; small: string; mood: "good" | "bad" | "even" } | null {
  const { phase, config, nines, squeeze, bank, gains, round } = view;
  if (phase !== "told" && phase !== "hold") return null;
  const gain = gains[you] ?? 0;
  const mood = gain > 0 ? "good" : gain < 0 ? "bad" : "even";
  const money = gain === 0 ? "" : change(gain);
  if (config.mode === "nines") {
    const wins = nines.wins[you] ?? 0;
    const against = `The bank has ${has(nines.bank)}`;
    const double = isLast({ config, round }) && wins > 0 ? ", double" : "";
    if (you < 0) return { big: against, small: farText(view), mood: "even" };
    if (wins === LINES.length)
      return { big: "All six!", small: `${against}: ${money}${double}`, mood };
    return { big: `${wins} of 6`, small: `${against}${money ? `: ${money}${double}` : ""}`, mood };
  }
  if (config.mode === "squeeze") {
    const won = squeeze.road.at(-1) ?? 2;
    const [a, b] = squeeze.hands.map(has) as [number, number];
    const bet = squeeze.bets[you];
    if (won === 2) return { big: `${a} and ${b}`, small: "Nobody wins: all bets come back", mood };
    const took = bet?.took != null ? `You took ${dollars(bet.took)}` : money;
    return {
      ...{ big: `${SIDE_NAMES[won]} wins`, mood },
      small: `${Math.max(a, b)} against ${Math.min(a, b)}${took ? `: ${lower(took)}` : ""}`,
    };
  }
  const { end, holder, pot, hands } = bank;
  const [a, b] = [has(hands[AGAINST]), has(hands[OWN])];
  const bankName = holder === you ? "Your bank" : `${names[holder]}'s bank`;
  if (end === "nobody") return { big: "Nobody dares", small: `${bankName} is over`, mood: "even" };
  if (end === "took") {
    return holder === you
      ? { big: dollars(gain), small: "Taken, and yours", mood: "good" }
      : { big: "Taken", small: `${names[holder]} has it`, mood: "even" };
  }
  if (end === "tie") return { big: `${a} and ${b}`, small: "Nobody wins: all of it stays", mood };
  const score = `${Math.max(a, b)} against ${Math.min(a, b)}`;
  if (end === "bank") {
    return {
      big: "The bank wins",
      small: `${score}${money ? `: ${money}` : `. ${dollars(pot)} in it`}`,
      mood,
    };
  }
  return { big: "The bank loses", small: `${score}${money ? `: ${money}` : ""}`, mood };
}

/** The end, in one line. */
export function endText(view: View, you: number, names: readonly string[]): string {
  const order = standing(view);
  const best = scoreOf(view, order[0] ?? 0);
  if (order.length === 1) return `You have ${dollars(best)}`;
  const winners = order.filter((s) => scoreOf(view, s) === best);
  if (winners.length > 1) {
    return winners.includes(you)
      ? "You share the first place"
      : `${winners.length} share the first place`;
  }
  return winners[0] === you ? "You have the most" : `${names[winners[0] ?? 0]} has the most`;
}
