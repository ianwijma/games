/** What there is to say about the crooks and their race, the same in every game that has one. Pure. */
import { CROOKS, THINGS, type Thing } from "./crooks";
import type { Happening } from "./race";

export const crook = (who: number): string => CROOKS[who]?.name ?? "";
export const percent = (chance: number): string =>
  chance > 0 && chance < 0.01 ? "<1%" : `${Math.round(chance * 100)}%`;

const BAD: Record<Thing, string> = {
  rope: "Trips over ropes",
  puddle: "Slips on water",
  marbles: "Slides on marbles",
};
/** What somebody has to know about a crook before they choose it. `past`: their last places, and 0 when the cop had them. */
export function aboutCrook(who: number, past: readonly number[]): { habit: string; more: string } {
  const own = CROOKS[who];
  if (!own) return { habit: "", more: "" };
  const worst = THINGS.slice().sort((a, b) => own.falls[b] - own.falls[a])[0] as Thing;
  const last = past.map((place) => (place === 0 ? "✕" : place)).join(" ");
  return { habit: own.habit, more: `${BAD[worst]}${last ? `. Last: ${last}` : ""}` };
}

const OVER: Record<string, string> = {
  rope: "trips over the rope",
  puddle: "slips on the water",
  marbles: "slips on the marbles",
  banana: "slips on the banana",
};
/** What there is to say about something that happened, or null: a lot of it you only see. */
export function happened({ what, who, on }: Happening): string | null {
  const name = crook(who);
  if (what === "falls") return `${name} ${OVER[on ?? "rope"]}`;
  if (what === "breaks") return `The spring of ${name} breaks!`;
  if (what === "caught") return `The cop has ${name}!`;
  return null;
}
