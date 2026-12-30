/** What somebody who is new at a table with a dome is told, one thing at a time and only when it is there to do. Pure. */
import { sum } from "../../casino/dome";
import type { DomeTableView } from "../../casino/table";
import { money } from "../dice/words";
import { guessText } from "./words";

/**
 * - shake, lift: how the dome goes. bet: at Streak, where it begins.
 * - field, move: where the money goes, and that it can go somewhere else.
 * - guess, take: that a rare guess brings more, and that they can stop.
 * - stake, look, say, judge: the four things of Liar.
 */
export const NEWS = [
  ...(["shake", "lift", "bet", "field", "move", "guess", "take"] as const),
  ...(["stake", "look", "say", "judge"] as const),
] as const;
export type News = (typeof NEWS)[number];

/** What they can do at this moment. */
export interface Now {
  /** The dome is theirs to shake, or to open. */
  shakes: boolean;
  lifts: boolean;
  /** `liar`: they looked under it. */
  looked: boolean;
}
/** The one thing to say now, or null: they know it all, or there is nothing to do. */
export function newsNow(
  knows: readonly News[],
  t: DomeTableView,
  { shakes, lifts, looked }: Now,
): News | null {
  const fresh = (one: News) => (knows.includes(one) ? null : one);
  if (t.way === "liar") {
    if (t.phase === "bet") return t.ready.length === 0 ? fresh("stake") : null;
    if (t.phase === "look" && t.turn === t.seat) return looked ? fresh("say") : fresh("look");
    if (t.phase === "judge" && t.judge === t.seat) return fresh("judge");
    return shakes ? fresh("shake") : lifts ? fresh("lift") : null;
  }
  if (t.way === "streak") {
    const calm = t.phase === "bet" || (t.phase === "shake" && t.asks);
    if (calm && t.pot > 0 && t.laid === 0) return fresh("take");
    if (calm && t.pot === 0) return fresh("bet");
    if (shakes) return fresh("shake");
    if (t.asks && t.pot > 0 && t.guess === null && !t.waits) return fresh("guess");
    return lifts ? fresh("lift") : null;
  }
  if (shakes) return fresh("shake");
  if (t.asks && !t.ready && t.pot === 0 && t.opened.length === 0) return fresh("field");
  if (t.asks && !t.ready && t.pot > 0 && t.opened.length > 0) return fresh("move");
  return lifts ? fresh("lift") : null;
}
/** What it points at: the dome, the first field from below, what stands low in the picture, or the buttons below that. */
export function placeOf(news: News): "dome" | "half" | "low" | "bar" {
  if (news === "field") return "half";
  if (news === "say") return "low";
  return ["shake", "lift", "look"].includes(news) ? "dome" : "bar";
}

/** First what it is about, and then the rest. */
export function newsText(news: News, t: DomeTableView): [string, string] {
  switch (news) {
    case "shake":
      return ["Drag the dome", "to shake it. Let go when you have enough."];
    case "lift":
      return ["Drag the dome up.", "It opens for one die at a time."];
    case "bet":
      return ["Bet once.", "Every right guess makes it more, and one wrong guess takes it all."];
    case "field":
      return ["Tap where your money goes.", "×2 is two times your money. What is rare pays more."];
    case "move": {
      const pot = t.way === "open" ? t.pot : 0;
      return [
        `Your money is worth ${money(pot)} now.`,
        "Leave it, move it for that much, or take it.",
      ];
    }
    case "guess": {
      const than = t.way === "streak" ? t.than : sum(t.opened);
      return [
        `${guessText(true, than)}, or ${guessText(false, than)}?`,
        "Rare brings more. Or lift first: that helps, and pays less.",
      ];
    }
    case "take":
      return ["Enough? Take it.", "Or shake again, with all of it."];
    case "stake":
      return [
        "Everybody puts in as much.",
        "You have two hearts. The last one with a heart takes it all.",
      ];
    case "look":
      return ["Drag the dome up to look.", "The others do not see it."];
    case "say":
      return [
        "Say how much there is at least.",
        "True or not! They only see the die that you show.",
      ];
    case "judge":
      return [
        "Do you believe it?",
        "Then you have to say more. If not, open it: who is wrong loses a heart.",
      ];
  }
}
