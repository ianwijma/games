/**
 * What somebody did in one life, for the bill at the end of it and for the app Stats (rows 412 to 414). A life begins when they
 * wake up, and ends when an ambulance or the police take them. Whoever a friend helps up goes on with the same one. Only
 * counting: the device that runs the town does it for everybody, see `room/city.ts`. No screen.
 */
import { isSoldier } from "./army";

/** Who they put on the ground for good, bullets out of their guns, and dollars that all their damage paid. */
export const COUNTS = ["people", "police", "fbi", "army", "bullets", "damage"] as const;
export type Counts = Record<(typeof COUNTS)[number], number>;
export interface Life extends Counts {
  /** How long it took, and the most heat they had in it. */
  seconds: number;
  heat: number;
}
/** What was the last bit for them. A new one goes at the end: it goes over the wire by its number, and is in every save. */
export const ENDS = [
  ...(["other", "arrest", "police", "fbi", "street", "friend"] as const),
  ...(["car", "crash", "fall", "blast", "fire", "wire", "casino", "army"] as const),
  ...(["guard", "drown"] as const),
] as const;
export type End = (typeof ENDS)[number];
export const SAYS: Readonly<Record<End, string>> = {
  ...{ other: "Out of luck", arrest: "Arrested" },
  ...{ police: "Shot by the police", fbi: "Shot by the FBI", army: "Shot by the army" },
  ...{ street: "Somebody hit back", friend: "Taken down by a friend" },
  ...{ car: "Run over", crash: "A crash", fall: "A bad fall" },
  ...{ blast: "Blown up", fire: "Burned", wire: "Barbed wire" },
  ...{ casino: "Thrown out of a casino", guard: "Hit by a hospital guard" },
  ...{ drown: "Drowned in a car" },
};
export interface Past extends Life {
  how: End;
}
export interface Stats {
  /** How many lives are over, and everything in all of those. */
  lives: number;
  all: Counts;
  /** The one that goes on now. */
  now: Life;
  /** The last ones that are over, the newest first. */
  past: readonly Past[];
}
/** So many lives stay on the list (row 414). */
export const KEPT = 20;

const nothing = (): Counts => {
  return { people: 0, police: 0, fbi: 0, army: 0, bullets: 0, damage: 0 };
};
export const newLife = (): Life => ({ ...nothing(), seconds: 0, heat: 0 });
export const noStats = (): Stats => ({ lives: 0, all: nothing(), now: newLife(), past: [] });

const sum = (a: Counts, b: Counts): Counts => {
  const all = nothing();
  for (const c of COUNTS) all[c] = a[c] + b[c];
  return all;
};
/** Everything they ever did, with what they do now. */
export const totalOf = ({ all, now }: Stats): Counts => sum(all, now);

/** They put somebody on the ground who does not get up again. `who`: what kind of person, see `CREW` in `traffic/folk.ts`. */
export function kills(life: Life, who: string) {
  life.people++;
  const side = shooterOf(who);
  if (side !== "street") life[side]++;
}
/** What it is called when this kind of person has them. */
export const shooterOf = (who: string): "police" | "fbi" | "army" | "street" =>
  isSoldier(who) ? "army" : who === "officer" ? "police" : who === "agent" ? "fbi" : "street";
/** This life is over, and the next one begins. */
export function endOf(stats: Stats, how: End): Stats {
  const { lives, all, now, past } = stats;
  const last: Past = { ...now, seconds: Math.round(now.seconds), how };
  return {
    ...{ lives: lives + 1, all: sum(all, now), now: newLife() },
    past: [last, ...past].slice(0, KEPT),
  };
}

/** "40 s", "12 min", "1 h 5 min". */
export function lastsText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return `${Math.floor(seconds)} s`;
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest > 0 ? ` ${rest} min` : ""}`;
}
