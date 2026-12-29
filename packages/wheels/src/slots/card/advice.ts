/**
 * What a good player would do now, and why. For the first turns of somebody new, who sees it on the drums
 * themselves. It works out every way that the drums of a machine can stop, so the advice is true. Pure.
 */
import { isDone, lineAt, type Machine, type Need, type Sign } from "./machine";
import {
  canHold,
  canNudge,
  type Game,
  hasJackpot,
  LINES,
  nudge,
  PULLS,
  ready,
  taskOn,
  worth,
} from "./rules";

/** What somebody goes for: a square, or the jackpot. */
export type Aim = number | "jackpot";
export type Advice =
  | { do: "tick"; square: number }
  /** Hold these drums, because of this. No drums: pull all of them again. */
  | { do: "hold"; drums: number[]; aim: Aim | null }
  | { do: "nudge"; drum: number; way: 1 | -1; aim: Aim }
  | { do: "skip" };

/**
 * Worked out once for a machine, when somebody first needs advice. A line has a number, sign by sign. So has what
 * you keep of it: there, a drum that turns is one sign more. A choice of drums is a number with a bit for each.
 */
interface Tables {
  signs: number;
  drums: number;
  /** How many lines there are, and how many things that you can keep. */
  lines: number;
  keepCount: number;
  /** For every line and every choice of drums: what is kept. */
  keeps: Uint32Array;
  /** For what is kept: the line when all of it is, or else its first open drum, and how much one sign of that is. */
  line: Int32Array;
  drum: Uint8Array;
  step: Uint32Array;
  /** Drum by drum: how often each sign comes. */
  chance: Float64Array[];
  /** Whether something is on a line, and for everything that you can keep, the chance of it with so many pulls. */
  done: Map<Need, Uint8Array>;
  chances: Map<Need, Float32Array[]>;
}
const known = new WeakMap<Machine, Tables>();

const keepNumber = ({ signs }: Tables, line: readonly Sign[], held: number) =>
  line.reduce((k, sign, i) => k + (held & (1 << i) ? sign : signs) * (signs + 1) ** i, 0);
const lineNumber = (signs: number, line: readonly Sign[]) =>
  line.reduce((n, sign, i) => n + sign * signs ** i, 0);

function tablesOf(m: Machine): Tables {
  const have = known.get(m);
  if (have) return have;
  const [signs, drums] = [m.signs.length, m.strips.length];
  const [lines, keepCount, holds] = [signs ** drums, (signs + 1) ** drums, 1 << drums];
  const t: Tables = {
    ...{ signs, drums, lines, keepCount },
    keeps: new Uint32Array(lines * holds),
    line: new Int32Array(keepCount).fill(-1),
    drum: new Uint8Array(keepCount),
    step: new Uint32Array(keepCount),
    chance: m.strips.map((strip) =>
      Float64Array.from(m.signs, (_, s) => strip.filter((v) => v === s).length / strip.length),
    ),
    ...{ done: new Map(), chances: new Map() },
  };
  for (let n = 0; n < lines; n++) {
    const line = digits(n, signs, drums);
    for (let held = 0; held < holds; held++) t.keeps[n * holds + held] = keepNumber(t, line, held);
  }
  for (let k = 0; k < keepCount; k++) {
    const kept = digits(k, signs + 1, drums);
    const open = kept.indexOf(signs);
    if (open < 0) t.line[k] = lineNumber(signs, kept);
    else [t.drum[k], t.step[k]] = [open, (signs + 1) ** open];
  }
  known.set(m, t);
  return t;
}
const digits = (n: number, base: number, count: number) =>
  Array.from({ length: count }, (_, i) => Math.floor(n / base ** i) % base);

/** For every line: whether this is on it. */
function doneOn(m: Machine, need: Need): Uint8Array {
  const t = tablesOf(m);
  const have = t.done.get(need);
  if (have) return have;
  const done = new Uint8Array(t.lines);
  for (let n = 0; n < t.lines; n++) {
    done[n] = isDone(m, need, digits(n, t.signs, t.drums)) ? 1 : 0;
  }
  t.done.set(need, done);
  return done;
}

/** What everything that you can keep brings on average, when this is what the lines are worth. */
function averages(t: Tables, value: ArrayLike<number>): Float32Array {
  const out = new Float32Array(t.keepCount);
  for (let k = 0; k < t.keepCount; k++) {
    const whole = t.line[k] as number;
    if (whole >= 0) {
      out[k] = value[whole] as number;
      continue;
    }
    // Those with one drum less to turn have lower numbers, so they are known.
    const [one, chance] = [t.step[k] as number, t.chance[t.drum[k] as number] as Float64Array];
    let sum = 0;
    for (let s = 0; s < t.signs; s++) {
      sum += (chance[s] as number) * (out[k - (t.signs - s) * one] as number);
    }
    out[k] = sum;
  }
  return out;
}
/** Which drums to keep of a line. As many as are worth the same: nobody likes to give something away. */
function bestKeep(t: Tables, average: Float32Array, line: number) {
  const holds = 1 << t.drums;
  let [worth, held] = [-1, 0];
  for (let h = holds - 1; h >= 0; h--) {
    const w = average[t.keeps[line * holds + h] as number] as number;
    // Only rounding is the same. A part of what it is, because a jackpot comes in less than 1 of 100.
    if (w > worth + Math.abs(worth) * 1e-5) [worth, held] = [w, h];
  }
  return { worth, held };
}
const bestOfAll = (t: Tables, average: Float32Array) =>
  Float32Array.from({ length: t.lines }, (_, n) => bestKeep(t, average, n).worth);

/** For everything that you can keep: the chance of this, for who goes for it with so many pulls. Without a nudge. */
function towards(m: Machine, need: Need, pulls: number): Float32Array {
  const t = tablesOf(m);
  const have = t.chances.get(need) ?? [];
  t.chances.set(need, have);
  for (let n = have.length; n < pulls; n++) {
    const last = have[n - 1];
    have.push(averages(t, last ? bestOfAll(t, last) : doneOn(m, need)));
  }
  return have[pulls - 1] as Float32Array;
}
/** The chance of this in a whole turn, for who goes for it. The first pull turns all of the drums. */
export const chanceOf = (m: Machine, need: Need): number =>
  towards(m, need, PULLS)[tablesOf(m).keepCount - 1] as number;

const needOf = (m: Machine, g: Game, aim: Aim): Need =>
  aim === "jackpot" ? (m.jackpot?.need as Need) : taskOn(m, g, aim).need;
const bits = (drums: readonly number[]) => drums.reduce((sum, i) => sum | (1 << i), 0);
/** The chance of what you go for in this turn, when you hold these drums now. */
export const chanceWith = (m: Machine, g: Game, aim: Aim, drums: readonly number[]): number =>
  towards(m, needOf(m, g, aim), g.pulls)[
    keepNumber(tablesOf(m), lineAt(m, g.at), bits(drums))
  ] as number;

/** What a square brings, and a bit more when it is the second one on a line. */
const plan = (m: Machine, g: Game, square: number) =>
  worth(m, g, square).coins +
  6 *
    LINES.filter((l) => (l as readonly number[]).includes(square)).filter(
      (l) => l.filter((i) => g.ticked[i]).length === 1,
    ).length;
const open = (g: Game) => g.card.flatMap((_, i) => (g.ticked[i] ? [] : [i]));
function most<T extends Aim>(aims: readonly T[], of: (aim: T) => number): T | null {
  const all = aims.map((aim) => ({ aim, worth: of(aim) }));
  return all.sort((a, b) => b.worth - a.worth)[0]?.aim ?? null;
}
/** The jackpot can still come in this turn. */
const potOpen = (m: Machine, g: Game) => m.jackpot !== null && g.hit !== g.turn;

/** The best drums to hold, with all pulls that are left. */
function holds(m: Machine, g: Game, pot: number) {
  const t = tablesOf(m);
  const value = new Float32Array(t.lines);
  for (const square of open(g)) {
    const [own, pays] = [doneOn(m, needOf(m, g, square)), plan(m, g, square)];
    for (let n = 0; n < t.lines; n++) {
      if (own[n] && pays > (value[n] as number)) value[n] = pays;
    }
  }
  if (potOpen(m, g)) {
    // It comes on top of a square.
    const own = doneOn(m, needOf(m, g, "jackpot"));
    for (let n = 0; n < t.lines; n++) if (own[n]) value[n] = (value[n] as number) + pot;
  }
  let average = averages(t, value);
  for (let left = g.pulls; left > 1; left--) average = averages(t, bestOfAll(t, average));
  return bestKeep(t, average, lineNumber(t.signs, lineAt(m, g.at)));
}

/** What these drums are held for. Not what is on the line already: nobody has to go for that. */
function reason(m: Machine, g: Game, pot: number, drums: readonly number[]): Aim | null {
  const have = ready(m, g);
  const more: Aim[] = open(g).filter((square) => !have.includes(square));
  if (potOpen(m, g)) more.push("jackpot");
  const pays = (aim: Aim) => (aim === "jackpot" ? pot : plan(m, g, aim));
  return most(more, (aim) => chanceWith(m, g, aim, drums) * pays(aim));
}

/** The nudge that brings most, or the one for the jackpot. */
function bestNudge(m: Machine, g: Game): (Advice & { do: "nudge" }) | null {
  let best: { drum: number; way: 1 | -1; square: number; worth: number } | null = null;
  if (!canNudge(g)) return null;
  for (const drum of m.strips.keys()) {
    for (const way of [1, -1] as const) {
      const after = nudge(m, g, drum, way);
      if (hasJackpot(m, after)) return { do: "nudge", drum, way, aim: "jackpot" };
      const square = most(ready(m, after), (i) => plan(m, g, i));
      if (square === null) continue;
      const worth = plan(m, g, square);
      if (!best || worth > best.worth) best = { drum, way, square, worth };
    }
  }
  return best && { do: "nudge", drum: best.drum, way: best.way, aim: best.square };
}

/** `pot`: what is in the jackpot. Null while there is nothing to decide. */
export function advise(m: Machine, g: Game, pot: number): Advice | null {
  if (g.ticked.every(Boolean) || g.pulls === PULLS) return null;
  const near = bestNudge(m, g);
  if (near?.aim === "jackpot") return near;
  const now = most(ready(m, g), (i) => plan(m, g, i));
  if (canHold(g)) {
    const { worth: hope, held } = holds(m, g, pot);
    // Taking it is as good as anything that could still come.
    if (now !== null && plan(m, g, now) >= hope - 1e-3) return { do: "tick", square: now };
    const drums = [...m.strips.keys()].filter((i) => held & (1 << i));
    return { do: "hold", drums, aim: drums.length > 0 ? reason(m, g, pot, drums) : null };
  }
  if (now !== null) return { do: "tick", square: now };
  return near ?? { do: "skip" };
}

/** In a few words, with the reason. */
export function wordsOf(m: Machine, g: Game, advice: Advice): string {
  // The name of a task stays on one line.
  const says = (aim: Aim) =>
    aim === "jackpot" ? "the jackpot" : `“${taskOn(m, g, aim).says.replaceAll(" ", "\u00a0")}”`;
  if (advice.do === "tick") {
    const { coins, lines } = worth(m, g, advice.square);
    const line = lines.length > 0 ? ", with a line" : "";
    return `Take ${says(advice.square)}: ${coins}\u00a0coins${line}`;
  }
  if (advice.do === "nudge") return `One nudge here gives you ${says(advice.aim)}`;
  if (advice.do === "skip") return "Nothing on the line. On to the next turn";
  const { drums, aim } = advice;
  if (drums.length === 0 || aim === null) return "Nothing here helps. Pull them all again";
  const chance = percent(chanceWith(m, g, aim, drums));
  return `Hold ${these(drums)}: ${chance} for ${says(aim)}`;
}
const these = (drums: readonly number[]) =>
  drums.length === 1 ? "this one" : `these ${drums.length}`;
/** Below 10% with one more digit: 1.3% and 0.4% are not the same. */
const percent = (chance: number) =>
  `${chance < 0.0995 ? Number((chance * 100).toFixed(1)) : Math.round(chance * 100)}%`;

/** When somebody holds drums that were not in the advice: what that costs. `extra`: those drums. */
export function insteadOf(
  m: Machine,
  g: Game,
  { drums, aim }: Advice & { do: "hold" },
  extra: readonly number[],
): string {
  if (aim !== null) {
    const [less, more] = [[...drums, ...extra], drums].map((d) =>
      percent(chanceWith(m, g, aim, d)),
    );
    if (Number.parseFloat(less as string) < Number.parseFloat(more as string)) {
      return `With ${these(extra)} held: ${less}. Without: ${more}`;
    }
  }
  return `Better let ${these(extra)} turn again`;
}
