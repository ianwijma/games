/** The rules: turns, stars, what is open and what you have. No physics and no pictures. Pure. */
import {
  canFire,
  canSwitch,
  fire,
  KINDS,
  type Kind,
  PLACES,
  SHELVES,
  type Tool as ToolId,
  type Turns,
} from "@games/tumble/cans";

export const id = "uncanny";

export type { ToolId };
export interface Tool extends Kind {
  /** Yours with so many stars. */
  stars: number;
}
/** In the order in which you get them. */
export const TOOLS: readonly Tool[] = [
  { ...KINDS.leather, stars: 0 },
  { ...KINDS.cork, stars: 5 },
  { ...KINDS.golf, stars: 13 },
  { ...KINDS.beach, stars: 24 },
  { ...KINDS.shot, stars: 36 },
  { ...KINDS.iron, stars: 50 },
];
export const toolOf = (id: ToolId) => TOOLS.find((t) => t.id === id) ?? (TOOLS[0] as Tool);

/** You have so many turns more than somebody needs for three stars. */
export const SPARE = 2;
export const MOST = 3;

/** One go at one shelf. */
export type Round = Turns;
export const newRound = (best: number): Round => ({ turns: best + SPARE, used: 0, shots: 0 });
export { canFire, canSwitch, fire };
/** What a shelf that is empty gives: three with `best` turns, and one less for each turn more. */
export const starsFor = (best: number, used: number) =>
  Math.max(1, MOST - Math.max(0, used - best));

/** What you did: your stars on every shelf (0: not cleared yet), and what you play now. */
export interface Progress {
  stars: number[];
  shelf: number;
  tool: ToolId;
}
export const newProgress = (): Progress => ({
  ...{ stars: SHELVES.map(() => 0), shelf: 0, tool: "leather" },
});
export const total = ({ stars }: Pick<Progress, "stars">) => stars.reduce((a, b) => a + b, 0);
export const MOST_STARS = SHELVES.length * MOST;

/** You may always go past one shelf that you cannot do: nobody gets stuck. */
const AHEAD = 2;
export function isOpen({ stars }: Pick<Progress, "stars">, shelf: number): boolean {
  const last = stars.reduce((last, s, i) => (s > 0 ? i : last), -1);
  return shelf >= 0 && shelf < SHELVES.length && shelf <= last + AHEAD;
}
export const hasTool = (progress: Pick<Progress, "stars">, tool: Tool) =>
  tool.stars <= total(progress);
/** The next thing to get. Null when you have it all. */
export const nextTool = (progress: Pick<Progress, "stars">) =>
  TOOLS.find((tool) => !hasTool(progress, tool)) ?? null;

/** What clearing a shelf changed. */
export interface Cleared {
  stars: number;
  /** More than you ever had here. */
  better: boolean;
  /** What is yours from now on. */
  tools: readonly Tool[];
  /** A place that you can go to from now on. */
  place: string | null;
}
/** Writes it down. Your most stars on a shelf stay. */
export function clear(progress: Progress, shelf: number, stars: number): Cleared {
  const before = { stars: [...progress.stars] };
  const better = stars > (progress.stars[shelf] ?? 0);
  if (better) progress.stars[shelf] = stars;
  const tools = TOOLS.filter((tool) => !hasTool(before, tool) && hasTool(progress, tool));
  const first = (place: number) => place * (PLACES[0]?.shelves.length ?? 0);
  const place = PLACES.find((_, i) => !isOpen(before, first(i)) && isOpen(progress, first(i)));
  return { stars, better, tools, place: place?.name ?? null };
}
