/**
 * What somebody hears who never saw a race machine: a few words with an arrow, in their first race of each kind. This browser keeps
 * which kinds they know, for all casinos together. Pure, but for that.
 */
import type { Way } from "../../casino/crooksview";

const KEPT = "crime-or-die:crooks";
const WAYS: readonly Way[] = ["jump", "tricks"];
export type Known = Readonly<Record<Way, boolean>>;

export function knownFrom(text: string | null): Known {
  let kept: unknown = null;
  try {
    kept = JSON.parse(text ?? "null");
  } catch {
    // Somebody else wrote there.
  }
  const list = Array.isArray(kept) ? kept : [];
  return { jump: list.includes("jump"), tricks: list.includes("tricks") };
}
export function knownNow(): Known {
  try {
    return knownFrom(localStorage.getItem(KEPT));
  } catch {
    // A private window: then everybody is new.
    return knownFrom(null);
  }
}
export function learned(way: Way) {
  try {
    const known = { ...knownNow(), [way]: true };
    localStorage.setItem(KEPT, JSON.stringify(WAYS.filter((w) => known[w])));
  } catch {
    // Then they hear it once more the next time.
  }
}

/** What the arrow goes to: the button, the one that wins most often, or who is in front and not theirs. */
export type Aim = "go" | "likely" | "leader";
export interface Hint {
  id: string;
  aim: Aim;
  title: string;
  text: string;
}
/** From this tick of a race on there is something to say, and until this one: by then they saw it. */
const [FROM, UNTIL] = [4, 24] as const;

/** What to tell them now, or null. */
export function hintFor({
  way,
  stage,
  bets,
  put,
  tick,
  rides,
  did,
}: {
  way: Way;
  stage: "bet" | "race" | "home";
  /** They can bet now. */
  bets: boolean;
  put: number;
  tick: number;
  /** They have a ticket on somebody who still runs. */
  rides: boolean;
  /** They jumped, took their money or did a trick in this race: then they know how. */
  did: boolean;
}): Hint | null {
  if (stage === "bet" && bets) {
    if (put === 0) {
      return {
        ...{ id: "bet", aim: "likely", title: "Who gets to the car first?" },
        text: "Tap one. The % is how often it wins. Who wins less often pays more.",
      };
    }
    const more = way === "jump" ? "jump to another one, or take your money" : "throw bananas";
    return { id: "go", aim: "go", title: "Go, and they run", text: `On the way you can ${more}.` };
  }
  if (stage !== "race" || !rides || did || tick < FROM || tick > UNTIL) return null;
  if (way === "jump") {
    return {
      ...{ id: "take", aim: "go", title: "This is what it is worth now" },
      text: "Take it, or wait for more. Or tap another one: your bet goes along.",
    };
  }
  return {
    ...{ id: "trick", aim: "leader", title: "Tap another one: a banana" },
    text: "Tap yours: an extra turn. The price stands on it.",
  };
}
