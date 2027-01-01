/**
 * What somebody can ask of a round. A list by hand: nothing adds itself. What an act is: `act.ts`.
 *
 * **Every action has one act.** The compiler says so here when one has none, or has two. Which file comes first does not matter: an act is
 * found by its name.
 */
import { GameError } from "@games/game";
import { DAY_ACTS } from "../features/day/round";
import { JOB_ACTS } from "../features/jobs/round";
import type { Act, Acts, HostSide } from "./act";
import { RULES_ACTS } from "./acts/rules";
import { isBag } from "./checks";
import type { Action, Head } from "./head";
import type { Tick } from "./roundpart";
import type { Some, WrongFor } from "./table";

const LIST = [
  // Each on a line of its own, so two features that come at the same time do not change the same one.
  DAY_ACTS,
  RULES_ACTS,
  JOB_ACTS,
] as const;

/** What is wrong with such a list: the actions that nobody does, and those that two of them do. */
export type WrongActs<List extends Some> = WrongFor<Action["type"], List>;
const together = <List extends Some>(list: List, _wrong: Record<WrongActs<List>, never>): Acts =>
  Object.assign({}, ...list);
export const ACTS = together(LIST, {});

/** The one with the name of an action takes that action. TypeScript only knows that when it knows which one it is. */
const actOf = (type: Action["type"]) => ACTS[type] as Act<Action["type"]>;

/** What came in from a device. Whatever is no action is refused. */
export function parseAction(raw: unknown): Action {
  if (isBag(raw) && typeof raw.type === "string" && Object.hasOwn(ACTS, raw.type)) {
    const type = raw.type as Action["type"];
    const more = actOf(type).parses(raw);
    if (more) return { type, ...more } as Action;
  }
  throw new GameError("Nothing to do");
}
/** Does it, or throws why not. */
export function doAction(head: Head, who: string, action: Action, ctx: Tick, side: HostSide) {
  const act = actOf(action.type);
  if (act.owner && who !== ctx.owner) throw new GameError("Only the owner can change this");
  act.does(head, who, action, ctx, side);
}
