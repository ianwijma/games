/** What the game says, in words. Pure. */
import { signOf } from "@games/wheels";
import { CREW, type View } from "./game";
import { LAST, type Mode, prizeOf } from "./money";

export const dollars = (n: number): string => `$${Math.round(n).toLocaleString("en-US")}`;
/** For on a chip, where there is no room: 250, 2.5k, 100k. */
export const short = (n: number): string => {
  if (n < 1000) return `${n}`;
  // Never more than there is.
  const k = Math.floor(n / 100) / 10;
  return `${k < 100 ? k : Math.floor(k)}k`;
};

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

export const resultText = (n: number): string =>
  n === 0 ? "Zero: all bets come back" : `${n}, ${signOf(n)}`;

/** "Mo", or how many there are: more names do not fit on a phone. */
export const whoText = (names: readonly string[]): string =>
  names.length > 1 ? `${names.length} friends` : names.join();

export function endText(money: readonly number[], own: number, names: readonly string[]): string {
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

/** The three ways to play, for who chooses one. */
export const MODE_NAMES: Record<Mode, string> = {
  new: "Fresh money every spin",
  add: "Fresh money, and bet what you win",
  own: "Your own money, all evening",
};
const MODE_LINES: Record<Mode, (much: string) => string[]> = {
  new: (much) => [
    `You get ${much} for every spin. Bet it, because you cannot keep it`,
    "What you win is your score. You cannot bet that",
  ],
  add: (much) => [
    `You get ${much} for every spin. Bet it, because you cannot keep it`,
    "What you win is yours. You can keep it, or bet it too",
  ],
  own: (much) => [
    `You begin with ${much}, and that is for the whole evening`,
    "When it is gone, you can only watch",
  ],
};

/** What somebody has to know who sits down, in a few lines. */
export function howItGoes({ config }: Pick<View, "config">): string[] {
  const { mode, each, purse, names, spins } = config;
  const more = mode === "own" ? "" : `. For the last spin you get ${LAST} times as much`;
  const prize = dollars(prizeOf(config, 1, spins));
  return [
    ...MODE_LINES[mode](dollars(mode === "own" ? purse : each)),
    "One number pays 36 times, a dozen or a column 3 times, red and so on 2 times",
    "On zero all bets come back",
    ...(names
      ? [
          `After a spin, the four with the least money put their name on a number. When the ball falls there, they get ${prize}`,
        ]
      : []),
    `Who has the most after ${spins} spins wins${more}`,
  ];
}
