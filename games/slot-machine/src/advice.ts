/**
 * What a good player would do now, and why. For the first turns of somebody new, who sees it on the drums
 * themselves. It works out every way that the drums can stop, so the advice is true. Pure.
 */
import { canHold, type Game, LINES, lineAt, nudge, PULLS, ready, taskOn, worth } from "./game";
import { DRUMS, PLACES, SIGNS, type Sign, STRIPS, TASKS } from "./tasks";

export type Advice =
  | { do: "tick"; square: number }
  /** Hold these drums, because of the task on this square. No drums: pull all of them again. */
  | { do: "hold"; drums: number[]; square: number | null }
  | { do: "nudge"; drum: number; way: 1 | -1; square: number }
  | { do: "skip" };

/** A line has a number, sign by sign. So has what you keep of it: there, a drum that turns is one sign more. */
const LINE_COUNT = SIGNS ** DRUMS;
const K = SIGNS + 1;
const KEEP_COUNT = K ** DRUMS;
/** Every choice of drums to hold is a number too, with a bit for each drum. */
const HOLDS = 1 << DRUMS;
/** The same for every drum: how often each sign comes. */
const CHANCE = Array.from(
  { length: SIGNS },
  (_, s) => (STRIPS[0] as readonly Sign[]).filter((v) => v === s).length / PLACES,
);
const keepOf = (line: readonly number[], held: number) =>
  line.reduce((k, sign, i) => k + (held & (1 << i) ? sign : SIGNS) * K ** i, 0);
const numberOf = (line: readonly number[]) => line.reduce((n, sign, i) => n + sign * SIGNS ** i, 0);

/** Worked out once, when somebody first needs advice. */
interface Tables {
  /** Whether a task is on a line. */
  done: Uint8Array[];
  /** For every line and every choice of drums: what is kept. */
  keeps: Uint16Array;
  /** For what is kept: the line when all of it is, or else how much one sign of its first open drum is. */
  line: Int32Array;
  step: Uint16Array;
}
let known: Tables | null = null;
function tables(): Tables {
  if (known) return known;
  const digits = (n: number, base: number) =>
    Array.from({ length: DRUMS }, (_, i) => Math.floor(n / base ** i) % base);
  const lines = Array.from({ length: LINE_COUNT }, (_, n) => digits(n, SIGNS) as Sign[]);
  const keeps = new Uint16Array(LINE_COUNT * HOLDS);
  for (const [n, line] of lines.entries()) {
    for (let held = 0; held < HOLDS; held++) keeps[n * HOLDS + held] = keepOf(line, held);
  }
  const line = new Int32Array(KEEP_COUNT).fill(-1);
  const step = new Uint16Array(KEEP_COUNT);
  for (let k = 0; k < KEEP_COUNT; k++) {
    const kept = digits(k, K);
    const open = kept.indexOf(SIGNS);
    if (open < 0) line[k] = numberOf(kept);
    else step[k] = K ** open;
  }
  const done = TASKS.map((task) => Uint8Array.from(lines, (l) => (task.done(l) ? 1 : 0)));
  known = { done, keeps, line, step };
  return known;
}

/** What everything that you can keep brings on average, when this is what the lines are worth. */
function averages(value: ArrayLike<number>): Float32Array {
  const { line, step } = tables();
  const out = new Float32Array(KEEP_COUNT);
  for (let k = 0; k < KEEP_COUNT; k++) {
    const whole = line[k] as number;
    if (whole >= 0) {
      out[k] = value[whole] as number;
      continue;
    }
    // Those with one drum less to turn have lower numbers, so they are known.
    const one = step[k] as number;
    let sum = 0;
    for (let s = 0; s < SIGNS; s++) {
      sum += (CHANCE[s] as number) * (out[k - (SIGNS - s) * one] as number);
    }
    out[k] = sum;
  }
  return out;
}
/** Which drums to keep of a line. As many as are worth the same: nobody likes to give something away. */
function bestKeep(average: Float32Array, line: number) {
  const { keeps } = tables();
  let [worth, held] = [-1, 0];
  for (let h = HOLDS - 1; h >= 0; h--) {
    const w = average[keeps[line * HOLDS + h] as number] as number;
    if (w > worth + 1e-4) [worth, held] = [w, h];
  }
  return { worth, held };
}

/** What a square brings, and a bit more when it is the second one on a line. */
const plan = (g: Game, square: number) =>
  worth(g, square).coins +
  6 *
    LINES.filter((l) => (l as readonly number[]).includes(square)).filter(
      (l) => l.filter((i) => g.ticked[i]).length === 1,
    ).length;
const open = (g: Game) => g.card.flatMap((_, i) => (g.ticked[i] ? [] : [i]));
function most(squares: readonly number[], of: (square: number) => number): number | null {
  const all = squares.map((square) => ({ square, worth: of(square) }));
  return all.sort((a, b) => b.worth - a.worth)[0]?.square ?? null;
}
const doneOf = (g: Game, square: number) => tables().done[g.card[square] as number] as Uint8Array;

/** The best drums to hold, with all pulls that are left. */
function holds(g: Game) {
  let value = new Float32Array(LINE_COUNT);
  for (const square of open(g)) {
    const [own, pays] = [doneOf(g, square), plan(g, square)];
    for (let n = 0; n < LINE_COUNT; n++) {
      if (own[n] && pays > (value[n] as number)) value[n] = pays;
    }
  }
  let average = averages(value);
  for (let left = g.pulls; left > 1; left--) {
    const last = average;
    value = value.map((_, n) => bestKeep(last, n).worth);
    average = averages(value);
  }
  return bestKeep(average, numberOf(lineAt(g.at)));
}

/** For everything that you can keep: the chance of a task, for who goes for it with so many pulls. Without a nudge. */
const chances = new Map<string, Float32Array>();
function towards(task: number, pulls: number): Float32Array {
  const known = chances.get(`${task} ${pulls}`);
  if (known) return known;
  let average = averages(tables().done[task] as Uint8Array);
  if (pulls > 1) {
    const last = towards(task, pulls - 1);
    average = averages(
      Float32Array.from({ length: LINE_COUNT }, (_, n) => bestKeep(last, n).worth),
    );
  }
  chances.set(`${task} ${pulls}`, average);
  return average;
}
/** The chance of a task in a whole turn. The first pull turns all of the drums. */
export const chanceOf = (task: number): number =>
  towards(task, PULLS)[keepOf([0, 0, 0, 0, 0], 0)] as number;
const bits = (drums: readonly number[]) => drums.reduce((sum, i) => sum | (1 << i), 0);
/** The chance of a square in this turn, when you hold these drums now. */
export const chanceWith = (g: Game, square: number, drums: readonly number[]): number =>
  towards(g.card[square] as number, g.pulls)[keepOf(lineAt(g.at), bits(drums))] as number;

/** The square that these drums are held for. Not one that is on the line already: nobody has to go for that. */
function reason(g: Game, drums: readonly number[]): number | null {
  const have = ready(g);
  const more = open(g).filter((square) => !have.includes(square));
  return most(more, (square) => chanceWith(g, square, drums) * plan(g, square));
}

/** Null while there is nothing to decide. */
export function advise(g: Game): Advice | null {
  if (g.ticked.every(Boolean) || g.pulls === PULLS) return null;
  const now = most(ready(g), (i) => plan(g, i));
  if (canHold(g)) {
    const { worth: hope, held } = holds(g);
    // Taking it is as good as anything that could still come.
    if (now !== null && plan(g, now) >= hope - 1e-3) return { do: "tick", square: now };
    const drums = [0, 1, 2, 3, 4].filter((i) => held & (1 << i));
    return { do: "hold", drums, square: drums.length > 0 ? reason(g, drums) : null };
  }
  if (now !== null) return { do: "tick", square: now };
  let best: (Advice & { do: "nudge" }) | null = null;
  for (let drum = 0; drum < DRUMS && g.nudges > 0; drum++) {
    for (const way of [1, -1] as const) {
      const after = nudge(g, drum, way);
      const square = most(ready(after), (i) => plan(g, i));
      if (square === null || (best && plan(g, square) <= plan(g, best.square))) continue;
      best = { do: "nudge", drum, way, square };
    }
  }
  return best ?? { do: "skip" };
}

/** In a few words, with the reason. */
export function wordsOf(g: Game, advice: Advice): string {
  // The name of a task stays on one line.
  const says = (square: number) => `“${taskOn(g, square).says.replaceAll(" ", "\u00a0")}”`;
  if (advice.do === "tick") {
    const { coins, lines } = worth(g, advice.square);
    const line = lines.length > 0 ? ", with a line" : "";
    return `Take ${says(advice.square)}: ${coins}\u00a0coins${line}`;
  }
  if (advice.do === "nudge") return `One nudge here gives you ${says(advice.square)}`;
  if (advice.do === "skip") return "Nothing on the line. On to the next turn";
  const { drums, square } = advice;
  if (drums.length === 0 || square === null) return "Nothing here helps. Pull all five again";
  const chance = percent(chanceWith(g, square, drums));
  return `Hold ${these(drums)}: ${chance} for ${says(square)}`;
}
const these = (drums: readonly number[]) =>
  drums.length === 1 ? "this one" : `these ${drums.length}`;
const percent = (chance: number) => `${Math.round(chance * 100)}%`;

/** When somebody holds drums that were not in the advice: what that costs. `extra`: those drums. */
export function insteadOf(
  g: Game,
  { drums, square }: Advice & { do: "hold" },
  extra: readonly number[],
): string {
  if (square !== null) {
    const [less, more] = [[...drums, ...extra], drums].map((d) =>
      percent(chanceWith(g, square, d)),
    );
    if (Number.parseInt(less as string, 10) < Number.parseInt(more as string, 10)) {
      return `With ${these(extra)} held: ${less}. Without: ${more}`;
    }
  }
  return `Better let ${these(extra)} turn again`;
}
