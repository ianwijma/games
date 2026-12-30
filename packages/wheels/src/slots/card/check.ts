/** Is a machine as it says it is? For a test of every machine, not for a page: it takes about a second. Pure. */
import { chanceOf } from "./advice";
import { isDone, LEVELS, type Level, type Machine } from "./machine";

/** So many tasks a level needs at least, or a card cannot be filled with different ones. */
const LEAST: Readonly<Record<Level, number>> = { easy: 3, middle: 3, hard: 3, gold: 1 };

/** The level that goes with a chance. */
export const levelOf = (chance: number): Level =>
  (Object.entries(LEVELS) as [Level, number][]).find(([, least]) => chance >= least)?.[0] ?? "gold";

/** All that is wrong with a machine, in words. Nothing when it is good. */
export function problemsOf(m: Machine): string[] {
  const wrong: string[] = [];
  const say = (ok: boolean, words: string) => void (ok || wrong.push(words));
  const percent = (chance: number) => `${(chance * 100).toFixed(1)}%`;

  // ---- the drums
  const size = m.strips[0]?.length ?? 0;
  for (const [i, strip] of m.strips.entries()) {
    say(
      strip.length === size,
      `Drum ${i + 1} has ${strip.length} places, and the first one ${size}`,
    );
    for (const [k, sign] of strip.entries()) {
      say(m.signs[sign] !== undefined, `Drum ${i + 1} has sign ${sign}, and there is none`);
      const next = strip[(k + 1) % strip.length];
      say(
        sign !== next,
        `Drum ${i + 1} has the same sign on ${k + 1} and the place after: a nudge does nothing`,
      );
    }
  }
  for (const [s, { name }] of m.signs.entries()) {
    say(
      m.strips.every((strip) => strip.includes(s)),
      `Not every drum has a ${name}`,
    );
  }

  // ---- the tasks
  const all = m.jackpot ? [...m.tasks, { ...m.jackpot, id: "the jackpot" }] : [...m.tasks];
  const twice = <T>(list: readonly T[]) => list.filter((v, i) => list.indexOf(v) !== i);
  for (const id of twice(m.tasks.map((t) => t.id))) wrong.push(`Two tasks are called ${id}`);
  for (const says of twice(m.tasks.map((t) => t.says))) wrong.push(`Two tasks say “${says}”`);
  for (const [i, { id, shows, need }] of all.entries()) {
    const same = all.findIndex((t) => t.shows.join() === shows.join());
    say(same === i, `${id} looks the same as ${all[same]?.id}`);
    // What the picture leaves open may be anything. So with the right rest it has to be good.
    const rest = m.signs.map((_, sign) => sign).filter((sign) => sign !== m.joker);
    const line = m.strips.map((_, d) => shows[d] ?? (rest[d % rest.length] as number));
    say(isDone(m, need, line), `${id} is not done when its own picture is on the line`);
  }
  for (const { says, need, level } of m.tasks) {
    const chance = chanceOf(m, need);
    const right = levelOf(chance);
    say(
      level === right,
      `“${says}” comes in ${percent(chance)}, so it is ${right} and not ${level}`,
    );
    say(chance > 0, `“${says}” can never come`);
  }
  for (const [level, least] of Object.entries(LEAST) as [Level, number][]) {
    const count = m.tasks.filter((t) => t.level === level).length;
    say(count >= least, `${count} tasks are ${level}, and a card needs ${least}`);
  }

  // ---- the jackpot
  if (m.jackpot) {
    const chance = chanceOf(m, m.jackpot.need);
    const rarest = Math.min(...m.tasks.map((t) => chanceOf(m, t.need)));
    say(chance > 0, "The jackpot can never come");
    say(chance < rarest, `The jackpot comes in ${percent(chance)}, more often than a task`);
    say(m.jackpot.starts > m.pays.gold, "The jackpot begins with less than a gold task pays");
  }
  return wrong;
}
