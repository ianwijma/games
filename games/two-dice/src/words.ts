/** What the game says, in words. Pure. */
import type { Config, Mode } from "./config";
import { CREW, turnsIn, type View } from "./game";
import { BOARD_TURNS, boxOf, FIRST, ONCE, paysOf, SEVEN, waysOf } from "./odds";

export const dollars = (n: number): string => `$${Math.round(n).toLocaleString("en-US")}`;
/** For on a chip, where there is no room: 250, 2.5k. */
export const short = (n: number): string => {
  if (n < 1000) return `${Math.round(n)}`;
  // Never more than there is.
  const k = Math.floor(n / 100) / 10;
  return `${k < 100 ? k : Math.floor(k)}k`;
};
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** "a 6", "an 8". */
export const aOf = (sum: number): string => `${sum === 8 || sum === 11 ? "an" : "a"} ${sum}`;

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

/** What a field is called, for who cannot see it and for the first lines of the game. */
export function fieldName(field: number, point: number): string {
  if (field === FIRST) return `The ${point} first`;
  if (field === SEVEN) return "The 7 first";
  if (field === ONCE) return "This throw";
  return `Box ${boxOf(field)}`;
}
/** How often it wins, of a hundred. A box: that it comes at least once before the 7. */
export function chanceOf(field: number, point: number): number {
  if (field === ONCE) return (16 / 36) * 100;
  const ways = waysOf(boxOf(field) ?? point);
  const comes = (ways / (ways + 6)) * 100;
  return field === SEVEN ? 100 - comes : comes;
}
/** "$10 wins $12", for one chip there. */
export const winsText = (field: number, point: number, unit: number): string =>
  `${dollars(unit)} wins ${dollars(unit * paysOf(field, point))}`;

export const MODE_NAMES: Record<Mode, string> = {
  number: "Number: which comes first?",
  jump: "Jump off: leave before the 7",
  board: "Fill up: light the board together",
};
export const nameOf = (mode: Mode): string => MODE_NAMES[mode].split(":")[0] ?? "";
/** When the evening is over, for who chooses it. */
export function endName({ mode, end, sevens, boards, times }: Config): string {
  if (end === "never") return "When you all want to stop";
  if (end === "each") return `When everybody had the dice ${many(times, "time")}`;
  if (mode === "board") return `After ${many(boards, "board")}`;
  return mode === "jump" ? `After ${sevens} rounds` : `After ${sevens} sevens`;
}
/** How far the evening is. */
export function farText(view: Pick<View, "config" | "chairs" | "passed" | "boards">): string {
  const { config, passed, boards } = view;
  if (config.mode === "board" && config.end === "count") {
    return `Board ${Math.min(boards + 1, config.boards)} of ${config.boards}`;
  }
  const most = turnsIn(view);
  if (most === null) return config.mode === "board" ? `Board ${boards + 1}` : many(passed, "seven");
  const now = Math.min(passed + 1, most);
  return config.mode === "number" ? `${passed} of ${most} sevens` : `Turn ${now} of ${most}`;
}

/** What somebody has to know who sits down, in a few lines. */
export function howItGoes(config: Config): string[] {
  const { mode, each } = config;
  const fresh = dollars(each);
  const lines: Record<Mode, string[]> = {
    number: [
      "One of you throws. A 4, 5, 6, 8, 9 or 10 is the number",
      `Then you all get ${fresh} to bet: what comes first, that number or a 7?`,
      "What comes back is your score. What you do not bet is gone",
      "A box pays every time that its number comes, until it is over",
      "This throw is only for the next one: 2, 3, 4, 9, 10, 11 or 12",
      "A 7 gives the dice to the next one",
    ],
    jump: [
      `You all begin with ${fresh}, and every throw makes it more`,
      "After each throw you choose: stay on, or jump off with what you have",
      "A 7 takes it all from who is still on, and gives the dice to the next one",
    ],
    board: [
      `Light all six boxes together, in ${BOARD_TURNS} turns with the dice`,
      "Who throws may go on, or lock what is lit and pass the dice",
      "A 7 puts out what is not locked. So shout!",
    ],
  };
  const fair = mode === "board" ? [] : ["Every bet is exactly fair: the house keeps nothing"];
  return [...lines[mode], ...fair, `The evening is over: ${lower(endName(config))}`];
}
const lower = (text: string) => text.slice(0, 1).toLowerCase() + text.slice(1);

/** The end, in one line. */
export function endText(view: View, own: number, names: readonly string[]): string {
  const { money, config, full, boards } = view;
  if (config.mode === "board") {
    if (full === 0) return boards === 0 ? "That was the evening" : "The 7 won every board";
    return full === boards
      ? `All ${many(boards, "board")} full!`
      : `${full} of ${boards} boards full`;
  }
  const best = Math.max(...money);
  if (money.length === 1) return `You have ${dollars(best)}`;
  const winners = [...money.keys()].filter((s) => money[s] === best);
  if (winners.length > 1) {
    return winners.includes(own)
      ? "You share the first place"
      : `${winners.length} share the first place`;
  }
  return winners[0] === own ? "You have the most" : `${names[winners[0] ?? 0]} has the most`;
}
/** What somebody has: dollars, or boxes that they lit. */
export const scoreText = (mode: Mode, much: number): string =>
  mode === "board" ? many(much, "box", "boxes") : dollars(much);
