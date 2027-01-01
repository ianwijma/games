/**
 * What the phone has to say about the day by itself, and what they can answer (feedback 278). No screen: when it comes is in `buzz.tsx`, and
 * how it is drawn in `features/day/hud-message.tsx`.
 */
import { isWaiting, madeIt, type Run } from "../play/run";

/** What a button on it does: they want the day to end, they take that back, or they only put the card away. */
export type Answer = "yes" | "back" | "away";
export interface Card {
  /** Another one is another card, so it comes up again. */
  key: string;
  title: string;
  about: string;
  /** What can be answered, the first one in bright. */
  answers: readonly (readonly [label: string, does: Answer])[];
}
interface Mate {
  id: string;
  name: string;
}

const dollars = (n: number): string => `$${Math.round(n).toLocaleString("en")}`;
/** "Ann", "Ann and Bo", "Ann, Bo and Cy". */
export function listed(all: readonly Mate[]): string {
  const names = all.map((p) => p.name);
  const last = names.pop() ?? "";
  return names.length === 0 ? last : `${names.join(", ")} and ${last}`;
}

/**
 * What it says now. `here`: who is connected, `stands`: they stand still on NEXT DAY, and `cash`: what they have on them. Null:
 * nothing.
 */
export function cardOf(
  run: Run,
  me: string,
  here: readonly Mate[],
  stands: boolean,
  cash: number,
): Card | null {
  const { day, quota, banked, yes } = run;
  if (run.phase !== "day" || isWaiting(run)) return null;
  if (!madeIt(run)) {
    if (!stands) return null;
    const about = `${dollars(quota - banked)} to go for the quota`;
    return { key: `early ${day}`, title: "Too early for the next day", about, answers: [] };
  }
  const others = here.filter((p) => p.id !== me);
  const want = others.filter((p) => yes.includes(p.id));
  const wait = others.filter((p) => !yes.includes(p.id));
  if (yes.includes(me)) {
    // Then it is over in a moment.
    if (wait.length === 0) return null;
    return {
      ...{ key: `mine ${day} ${wait.length}`, title: "You call it a day" },
      about: `Waiting for ${listed(wait)}`,
      answers: [["Not yet after all", "back"]],
    };
  }
  // Whatever is not in the bank then is gone.
  const lose = cash >= 1 ? `. The ${dollars(cash)} on you is not in the bank yet` : "";
  if (want.length > 0) {
    return {
      key: `asks ${day} ${want.map((p) => p.id).join(" ")}`,
      title: `${listed(want)} ${want.length > 1 ? "call" : "calls"} it a day`,
      about: `${want.length} of ${here.length} want to go to the next day${lose}`,
      answers: [
        ["Me too", "yes"],
        ["Not yet", "away"],
      ],
    };
  }
  if (stands) {
    const about = `Stay here for a moment to end day ${day}${lose}`;
    return { key: `stands ${day}`, title: "Call it a day?", about, answers: [] };
  }
  return {
    ...{ key: `made ${day}`, title: "Quota hit!" },
    about: `${others.length > 0 ? "You can all" : "You can"} call it a day early${lose}`,
    answers: [
      ["End the day", "yes"],
      ["Keep going", "away"],
    ],
  };
}

/** What the whole board knows of it: the message itself and the app about the day both get this. */
export interface Buzz {
  /** Null: nothing now. */
  card: Card | null;
  /** There is something new about it in the app. */
  news: boolean;
  /** They looked at the app, or answered. */
  read: () => void;
}
