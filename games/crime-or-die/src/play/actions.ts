/**
 * What somebody can do where they are, besides walking, driving and hitting. Every action has a place of its own on the
 * wheel, always the same one (row 339). No screen: `designer/actionwheel.tsx` has that.
 *
 * **It is one list, written by hand: `OFFERS`.** Nothing adds itself when its file loads. What a line may do is in `actionpart.ts`, and the
 * lines are in `actions/`, a file for each thing that they are about. A feature has its own in `actions.ts` of its folder.
 */
import { deposits } from "../features/banks/actions";
import { climbsOut, hides } from "../features/bins/actions";
import { climbsUp, jumpsOver, moors, stepsOff, walksOn } from "../features/boats/actions";
import { coughs, plays } from "../features/casino/actions";
import { reads } from "../features/day/actions";
import { sells } from "../features/dealers/actions";
import { climbsDown, worksCrane } from "../features/docks/actions";
import { drops, picksUp, robs } from "../features/finds/actions";
import { helps } from "../features/health/actions";
import { lifts, putsDown, talks, works } from "../features/jobs/actions";
import { races } from "../features/races/actions";
import { usesWaterDoor } from "../features/safehouses/actions";
import { pullsOpen } from "../features/ships/actions";
import { boards, boardsLater } from "../features/transit/actions";
import { loads, opensGate } from "../features/warehouses/actions";
import type { ActionOf, ActionPart, HoldPart, Look, Place } from "./actionpart";
import { dropsTrailer, getsIn, getsOut, takesWheel, wears } from "./actions/driving";
import type { Does } from "./keys";
import type { World } from "./world";

/** From where they are they can do nothing else: the first of these that is there is all there is. */
export const ENDS = [climbsOut] as const satisfies readonly ActionPart<string>[];

/**
 * Everything they can do now. What they most likely want comes first (row 340).
 *
 * **The order is a part of the game.** A short tap does the first of them. Many share one key, and only the first has it. The wheel
 * shows the first of every place. So a line never changes its place, and a new one says why it stands where it does.
 *
 * **Every question is asked once in a look.** A line that wants to know what another one asks shares its question: `look.once(jobCan)`, from
 * a file that both of them may use. `actions.test.ts` counts them, and is red when a line asks the job, a ladder or the trams by itself.
 */
export const OFFERS = [
  picksUp,
  // What the job is about comes before everything else here.
  lifts,
  loads,
  putsDown,
  climbsUp,
  pullsOpen,
  jumpsOver,
  usesWaterDoor,
  opensGate,
  boards,
  deposits,
  reads,
  talks,
  races,
  sells,
  takesWheel,
  getsOut,
  // Only when nothing before it is at its place on the wheel.
  wears,
  getsIn,
  walksOn,
  stepsOff,
  boardsLater,
  worksCrane,
  coughs,
  plays,
  hides,
  climbsDown,
  dropsTrailer,
  moors,
  robs,
  drops,
] as const satisfies readonly ActionPart<string>[];

/** Beside a friend who is down that key helps them up, and at a door that they have to force it does that. */
export const HOLDS: readonly HoldPart[] = [helps, works];

type SignOf<Line> = Line extends ActionPart<infer Sign> ? Sign : never;
/** The picture of an action: all that the lines above can have. */
export type Sign = SignOf<(typeof OFFERS)[number] | (typeof ENDS)[number]>;
export type Action = ActionOf<Sign>;

/** This runs at every look at the game, so it makes no more than it needs: two short lists find an answer as fast as a map. */
class Looks implements Look {
  readonly before: Action[] = [];
  private readonly asks: unknown[] = [];
  private readonly answers: unknown[] = [];
  constructor(private readonly me: World) {}
  once<T>(ask: (me: World) => T): T {
    const { asks, answers } = this;
    const at = asks.indexOf(ask);
    if (at >= 0) return answers[at] as T;
    const answer = ask(this.me);
    asks.push(ask);
    answers.push(answer);
    return answer;
  }
}

export function actionsOf(me: World): Action[] {
  // While they play the whole screen is about that: see `designer/casino.tsx`.
  if (me.helpless || me.held || me.seat) return [];
  const look = new Looks(me);
  for (const line of ENDS) {
    const only = line(me, look);
    if (only) return [only];
  }
  const all = look.before;
  for (const line of OFFERS) {
    const one = line(me, look);
    if (one) all.push(one);
  }
  return ownKeys(all, HOLDS.some((holds) => holds(me, look)) ? ["use"] : []);
}

/** Many things share one key, and it does the first of them. Whoever wants to can give each kind one of its own (feedback 253). */
export const ONLY = {
  ...{ vehicle: "vehicle", pick: "pick up", ride: "transit", work: "machine" },
} as const satisfies Partial<Record<Does, Place>>;
export type Kind = keyof typeof ONLY;
const KINDS = Object.keys(ONLY) as Kind[];
/** What that key does here. */
export const onlyOf = (kind: Kind, all: readonly Action[]): Action | null =>
  all.find((a) => a.place === ONLY[kind] && !a.off) ?? null;
/** The key to show for each of them. `has`: whether they gave it one. The shared key stays with what has nothing else. */
export function keysOf(all: readonly Action[], has: (does: Does) => boolean): (Does | null)[] {
  return all.map((a) => {
    const kind = KINDS.find((k) => ONLY[k] === a.place);
    const own = kind && a.key !== "wear" && has(kind) && onlyOf(kind, all) === a;
    return own ? kind : (a.key ?? null);
  });
}

/** What a short tap on the button does, or null when there is nothing they clearly want. */
export const wanted = (all: readonly Action[]): Action | null =>
  all.find((a) => !a.off && !a.rare) ?? null;

/** One key does one thing: the first that has it. */
function ownKeys(all: Action[], used: string[]): Action[] {
  const taken = new Set(used);
  return all.map(({ key, ...a }) => {
    if (!key || a.off || taken.has(key)) return a;
    taken.add(key);
    return { ...a, key };
  });
}
