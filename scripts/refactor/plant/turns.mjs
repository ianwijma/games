// Which mistakes a test plays one after the other, and what the colours of all those turns say. For `town-runner.mjs`.

/** After so many mistakes a test has to be green again without one. */
export const CHECKS = 40;
/** The number of a turn without a mistake. */
export const NONE = -1;

/** The turns of a test: none first, last and in between. With 1 for `checks` every mistake comes right after a turn without one. */
export function turnsOf(mistakes, checks = CHECKS) {
  const turns = [NONE];
  for (const [n, k] of mistakes.entries()) {
    turns.push(k);
    if (n % checks === checks - 1) turns.push(NONE);
  }
  if (turns.at(-1) !== NONE) turns.push(NONE);
  return turns;
}
/**
 * What the turns say: `isRed` for each, and nothing for one that never ran. A turn without a mistake that is red says that one before it
 * left something behind. So all since the last green one is worth nothing, and nothing after it either: `again` has to be asked in a
 * process of its own.
 */
export function readTurns(turns, isRed) {
  const [kills, again] = [[], []];
  let since = [];
  for (const [n, k] of turns.entries()) {
    if (k !== NONE) since.push([k, isRed[n] === true]);
    else if (isRed[n] !== false) {
      again.push(...since.map(([one]) => one), ...turns.slice(n).filter((one) => one !== NONE));
      return { kills, again };
    } else {
      kills.push(...since.filter(([, red]) => red).map(([one]) => one));
      since = [];
    }
  }
  return { kills, again };
}
