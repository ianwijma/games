/** What somebody who is new at a money wheel is told, one thing at a time and only when it is there to do. Pure. */
import type { WheelTableView } from "../../casino/table";
import { money } from "../dice/words";

/**
 * - colour: where the money goes. bet: at Stay on, that there is only one place for it.
 * - swing: how the wheel goes. choose: that they can stop, and what the wheel does when they do not.
 */
export const NEWS = ["colour", "bet", "swing", "choose"] as const;
export type News = (typeof NEWS)[number];

/** The one thing to say now, or null: they know it all, or there is nothing to do. `swings`: they can swing it now. */
export function newsNow(knows: readonly News[], t: WheelTableView, swings: boolean): News | null {
  const fresh = (one: News) => (knows.includes(one) ? null : one);
  if (t.way === "stay" && t.phase === "choose") return t.pot > 0 ? fresh("choose") : null;
  if (swings) return fresh("swing");
  if (t.phase !== "bet" || t.ready) return null;
  if (t.way === "stay") return t.pot === 0 ? fresh("bet") : null;
  return t.mine.length === 0 ? fresh("colour") : null;
}
/** What it points at: the wheel, the colours below it, or the buttons below that. */
export const placeOf = (news: News): "wheel" | "low" | "bar" =>
  news === "swing" ? "wheel" : news === "colour" ? "low" : "bar";

/** First what it is about, and then the rest. */
export function newsText(news: News, t: WheelTableView): [string, string] {
  switch (news) {
    case "colour":
      return ["Tap a colour.", "×2 is two times your money. What is rare pays more."];
    case "bet":
      return ["Bet once.", "Where it stops is what your money becomes. On red it is gone."];
    case "swing":
      return ["Swing it with your thumb,", "as you would a real one. Or use the button."];
    case "choose": {
      const pot = t.way === "stay" ? t.pot : 0;
      return [
        `Take ${money(pot)}, or stay on?`,
        "Where it stopped is red now, and all the rest is worth more.",
      ];
    }
  }
}
