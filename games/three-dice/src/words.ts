/** What the game says, in words. Pure. */
import { type Config, lengthOf, type Mode } from "./config";
import { CREW, openerOf, type View } from "./game";
import { BIG, eyesOn, POINTS, SAME, SMALL, sumOf, totalOn } from "./odds";

export const dollars = (n: number): string => `$${Math.round(n).toLocaleString("en-US")}`;
/** For where there is no room: $250, $2.5k. Never more than there is. */
export const short = (n: number): string => {
  if (n < 999.5) return `$${Math.round(n)}`;
  // A sum with parts can be a hair under what it is.
  const k = Math.floor(n / 100 + 0.001) / 10;
  return `$${k < 10 ? k : Math.floor(k)}k`;
};
export const many = (n: number, one: string, more = `${one}s`): string =>
  `${n} ${n === 1 ? one : more}`;
/** A chance as so many of a hundred. */
export const of100 = (part: number): string => `${Math.round(part * 100)} of 100`;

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
const whoText = (names: readonly string[]): string =>
  names.length > 1 ? `${names.length} friends` : names.join();

/** What a field is called, for who cannot see it. */
export function fieldName(field: number): string {
  if (field === SMALL) return "Small, 3 to 10";
  if (field === BIG) return "Big, 11 to 18";
  if (field === SAME) return "Three the same";
  const eyes = eyesOn(field);
  return eyes === null ? `${totalOn(field)} together` : `A ${eyes} on any die`;
}

export const MODE_NAMES: Record<Mode, string> = {
  open: "Open up: move your money in time",
  liar: "Liar: is that true?",
  streak: "Streak: higher or lower?",
};
export const nameOf = (mode: Mode): string => MODE_NAMES[mode].split(":")[0] ?? "";
const PARTS: Record<Mode, string> = { open: "round", liar: "game", streak: "run" };
/** When the evening is over, for who chooses it. */
export function endName(config: Config): string {
  const long = lengthOf(config);
  return long === null ? "When you all want to stop" : `After ${many(long, PARTS[config.mode])}`;
}
/** How far the evening is. */
export function farText({ config, round }: Pick<View, "config" | "round">): string {
  const long = lengthOf(config);
  const [first = "", ...rest] = PARTS[config.mode];
  const part = `${first.toUpperCase()}${rest.join("")} ${round}`;
  return long === null || long === 1 ? part : `${part} of ${long}`;
}
/** What somebody has: dollars, or points. */
export const scoreText = (mode: Mode, much: number): string =>
  mode === "open" ? dollars(much) : many(much, "point");

/** What it waits for now, in one line. */
export function lineOf(view: View, own: number, names: readonly string[]): string {
  const { phase, turn, judge, bar, config, chairs, ready, away, hearts, still, said } = view;
  const name = (seat: number) => names[seat] ?? "Somebody";
  const waits = chairs.flatMap((c, s) =>
    c.player !== null && s !== own && !ready[s] && !away[s] ? [name(s)] : [],
  );
  const mine = turn === own;
  if (own < 0) return "You are watching";
  switch (phase) {
    case "shake":
      if (config.mode === "liar" && bar > 5) {
        return mine
          ? `Shake, and say more than ${bar}`
          : `${name(turn)} has to say more than ${bar}`;
      }
      return mine ? "The dome is yours. Shake!" : `${name(turn)} shakes`;
    case "bet":
    case "guess":
      if (phase === "guess" && !still[own]) return "You are out of this run";
      return ready[own] && waits.length > 0 ? `Waiting for ${whoText(waits)}` : farText(view);
    case "look":
      return mine ? "Only you may see this" : `${name(turn)} looks`;
    case "judge":
      if (judge === own) return `Do you believe ${name(said?.seat ?? turn)}?`;
      if (hearts[own] === 0) return "You are out. Do you smell a lie?";
      return `Does ${name(judge ?? 0)} believe ${said?.seat === own ? "you" : name(said?.seat ?? 0)}?`;
    case "open":
      return openerOf(view) === own ? "Open it. Slowly..." : `${name(openerOf(view))} opens it`;
    default:
      return farText(view);
  }
}

export type Mood = "good" | "bad" | "plain";
/** The big number, and what it did for you. Null: nothing to say. */
export function toldOf(
  view: View,
  own: number,
  names: readonly string[],
): { big: number; text: string; mood: Mood } | null {
  const { phase, opened, out, config, gains, verdict, row, still, calls } = view;
  if (phase !== "told") return null;
  const all = out === null ? opened : [out, ...opened];
  const big = sumOf(all);
  const got = gains[own] ?? 0;
  if (all.length < 3) return { big, text: "so far", mood: "plain" };
  if (config.mode === "open") {
    if (own < 0) return { big, text: "together", mood: "plain" };
    if (got === 0) return { big, text: "Nothing for you", mood: "bad" };
    return { big, text: `You get ${dollars(got)}`, mood: got > config.each ? "good" : "plain" };
  }
  if (config.mode === "liar" && verdict) {
    const { lie, loser } = verdict;
    const who = loser === own ? "You lose" : `${names[loser] ?? "Somebody"} loses`;
    return {
      ...{ big, text: `${lie ? "A lie!" : "It was true!"} ${who} a heart` },
      mood: loser === own ? "bad" : "good",
    };
  }
  if (row.length < 2) return { big, text: "Higher or lower than this?", mood: "plain" };
  if (got > 0) return { big, text: `Right! ${many(got, "point")}`, mood: "good" };
  if (calls[own] && !still[own]) return { big, text: "Wrong. You are out", mood: "bad" };
  return { big, text: "together", mood: "plain" };
}
/** What you are in for, while there is nothing that you can do. */
export function standText(view: View, own: number): string {
  const { config, piles, said, judge, hearts, phase, calls, still, row, opened } = view;
  if (own < 0) return "";
  if (config.mode === "open") {
    const { on = null, money = 0 } = piles[own] ?? {};
    if (money === 0) return "Yours is gone";
    if (phase === "shake") return "Now nobody knows what comes";
    if (on === null) return `Your ${dollars(money)} is safe`;
    const eyes = eyesOn(on);
    const [name = ""] = fieldName(on).split(",");
    return `Your ${dollars(money)} is on ${eyes === null ? name.toLowerCase() : `the ${eyes}`}`;
  }
  if (config.mode === "liar") {
    const left = hearts[own] ?? 0;
    if (said?.seat === own) return `You said at least ${said.many}`;
    if (said && judge === own) return `They said at least ${said.many}`;
    return left === 0 ? "You are out" : `You have ${many(left, "heart")}`;
  }
  if (!still[own] && calls[own] === null) return "You are out of this run";
  const call = calls[own];
  // When all three are open the last one in the row is what came now.
  const last = row.at(phase === "told" && opened.length === 3 ? -2 : -1);
  if (!call || last === undefined || phase === "shake") return "One wrong, and you are out";
  const points = many(POINTS[call.at as 0 | 1 | 2] ?? 1, "point");
  return `You said ${call.up ? "higher" : "lower"} than ${last}, for ${points}`;
}
/** What you can shout while somebody else has the dome. */
export function shoutOf({ config, n }: Pick<View, "config" | "n">, seat: number): string {
  const all: Record<Mode, readonly string[]> = {
    open: ["Come on!", "Slowly!", "Let me see!", "Blow on it!"],
    liar: ["Show it!", "Ha!", "I knew it!", "Come on!"],
    streak: ["Higher!", "Lower!", "Come on!", "Not now!"],
  };
  const words = all[config.mode];
  return words[(seat * 5 + n * 3) % words.length] ?? "Come on!";
}

/** What somebody has to know who sits down, in a few lines. */
export function howItGoes(config: Config): string[] {
  const { mode, each, hearts } = config;
  const lines: Record<Mode, string[]> = {
    open: [
      "Somebody shakes three dice under a dome. They lie there, and nobody knows what",
      `Put your ${dollars(each)} on the cloth. New money every round`,
      "The dome goes up die by die. After each you may move it, for what it is worth then",
      "What you have at the end is your score. Every field is as good as any other",
    ],
    liar: [
      "Shake, and only you look. Show one die, and say how much there is at least. True or not",
      "The next one believes you, and has to say more. Or they open it",
      `A lie that is caught costs a heart. So does doubting the truth. You have ${hearts}`,
      "Who believes it may leave the open die, and shake only the other two",
      "You get a point for everybody who is out before you",
    ],
    streak: [
      "Higher or lower than the last one? The same counts as right",
      `Say it at once for ${POINTS[0]} points, after one die for ${POINTS[1]}, after two for ${POINTS[2]}`,
      "One wrong, and you are out of this run. It goes on as long as one of you is in",
    ],
  };
  const fair = mode === "open" ? ["The house keeps nothing"] : [];
  const end = endName(config);
  return [
    ...lines[mode],
    ...fair,
    `The evening is over ${end.slice(0, 1).toLowerCase()}${end.slice(1)}`,
  ];
}

/** The end, in one line. */
export function endText(view: View, own: number, names: readonly string[]): string {
  const { money, config } = view;
  const best = Math.max(...money);
  if (money.length === 1) return `You have ${scoreText(config.mode, best)}`;
  const winners = [...money.keys()].filter((s) => money[s] === best);
  if (winners.length > 1) {
    return winners.includes(own)
      ? "You share the first place"
      : `${winners.length} share the first place`;
  }
  const winner = winners[0] ?? 0;
  if (config.mode === "liar" && view.round === 1) {
    return winner === own ? "You are the last one. You win!" : `${names[winner]} is the last one`;
  }
  return winner === own ? "You have the most" : `${names[winner]} has the most`;
}
