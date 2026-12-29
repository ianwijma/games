/** What the game says, in words. Pure. */
import { signOf } from "@games/wheels";
import { CREW, LAST, PRIZE, type View } from "./game";

export const number = (n: number): string => Math.round(n).toLocaleString("en-US");
export const plural = (n: number, one: string): string =>
  `${number(n)} ${one}${n === 1 ? "" : "s"}`;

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

export function endText(points: readonly number[], own: number, names: readonly string[]): string {
  const best = Math.max(...points);
  if (points.length === 1) return `${number(best)} points`;
  const winners = [...points.keys()].filter((s) => points[s] === best);
  if (winners.length > 1) {
    return winners.includes(own)
      ? "You share the first place"
      : `${winners.length} share the first place`;
  }
  return winners[0] === own ? "You have the most" : `${names[winners[0] ?? 0]} has the most`;
}

/** What somebody has to know who sits down, in a few lines. */
export function howItGoes({ config }: Pick<View, "config">): string[] {
  return [
    "10 new chips for every spin. Play them, because you cannot keep them",
    "One number pays 36 times, a dozen or a column 3 times, red and so on 2 times",
    "On zero all bets come back",
    ...(config.names
      ? [
          `After a spin, the four with the fewest points put their name on a number. When the ball falls there, they get ${PRIZE} points`,
        ]
      : []),
    `Who has the most after ${config.spins} spins wins. The last spin counts ${LAST} times`,
  ];
}
