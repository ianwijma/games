/** What the game says, in words. Pure. */
import { MOST } from "@games/wheels/upright";
import { asksOf, type Brought, PIECES, SWINGS } from "./build";
import type { Config, Mode } from "./config";
import { CREW, type Said, type View } from "./game";
import { LAST, offBy, RINGS } from "./hand";
import { WEDGES } from "./stay";

export const dollars = (n: number): string => `$${Math.round(n).toLocaleString("en-US")}`;
/** "3 of 24", as a part of a hundred that is never better than it is. */
export const safePart = (reds: number): string => `${Math.floor((1 - reds / WEDGES) * 100)}%`;

/** Everybody in the room, by their seat. */
export function namesAt(
  { chairs }: Pick<View, "chairs">,
  nameOf: (player: string) => string | undefined,
): string[] {
  return chairs.map(({ player, guest }) =>
    player === null ? (CREW[guest ?? 0]?.name ?? "Somebody") : (nameOf(player) ?? "Somebody"),
  );
}
/** "You", "Mo", "Mo and Bea", or how many there are: more names do not fit on a phone. */
export function whoText(seats: readonly number[], names: readonly string[], own: number): string {
  const all = [...seats]
    .sort((a, b) => Number(b === own) - Number(a === own))
    .map((s) => (s === own ? "You" : (names[s] ?? "Somebody")));
  if (all.length <= 2) return all.join(" and ");
  return all[0] === "You" ? `You and ${all.length - 1} others` : `${all.length} of them`;
}

export const MODE_NAMES: Record<Mode, string> = {
  stay: "Stay on",
  build: "Your wheel",
  hand: "By hand",
  words: "Your own words",
};
const MODE_SAYS: Record<Mode, string> = {
  stay: "one wheel that gets redder",
  build: "you decide what is on it",
  hand: "hit the gold yourself",
  words: "for who does the dishes",
};
export const modeText = (mode: Mode): string => `${MODE_NAMES[mode]}: ${MODE_SAYS[mode]}`;
/** About how many minutes it takes. */
export const minutesFor = (mode: Mode, many: number): number =>
  Math.max(1, Math.round((many * (mode === "stay" ? 75 : 24)) / 60));

/** What somebody has to know who comes in, in a few lines. */
export function howItGoes({ config }: { config: Config }): string[] {
  const { rounds, throws } = config;
  const ways: Record<Mode, string[]> = {
    stay: [
      "All of you are on the same wheel. You take turns to swing it",
      "What it stops on is shared by who is on. Then that wedge turns red",
      "After every swing you choose, in secret: stay on, or take your money",
      "On red, whoever is still on loses what they did not take",
      `Who has the most after ${rounds} rounds wins. The last round counts three times`,
    ],
    build: [
      "What goes past the leather pays a little. Where it stops pays a lot",
      "After every swing you put something new on your wheel",
      `Every evening has ${SWINGS} swings, and asks for more: ${[1, 2, 3].map(asksOf).join(", ")} coins and so on`,
      "The further you get, the more there is to put on it",
      "With more of you everybody has a wheel of their own",
    ],
    hand: [
      "Nothing is drawn here: the same swing always ends the same",
      `The gold is worth ${dollars(RINGS[0])}, beside it ${dollars(RINGS[1])}, and one further ${dollars(RINGS[2])}`,
      "The wheel has to go round at least once",
      `Who has the most after ${throws} swings wins. The last one counts ${LAST} times`,
    ],
    words: ["Anybody can swing it", "Every word is on it as often as the others", "It never ends"],
  };
  return ways[config.mode];
}

/** How hard somebody swung, from 0 to 100. */
export const strengthOf = (speed: number): number => Math.round((Math.abs(speed) / MOST) * 100);
/** How a swing by hand ended, seen from the way it went. */
export function offText(wedge: number, gold: number, speed: number): string {
  const off = offBy(wedge, gold);
  if (off === 0) return "Gold!";
  const far = off * Math.sign(speed) > 0;
  const by = Math.abs(off);
  // Almost round the other way: then it was not close at all.
  return by > 9 ? "Far off" : `${by} too ${far ? "far" : "short"}`;
}

/** What to say about it, and how it feels. */
export interface Told {
  text: string;
  kind: "" | "good" | "bad";
}
export function saidText(said: Said, names: readonly string[], own: number): Told | null {
  switch (said.what) {
    case "again":
      return { text: "Red, but the first swing does not count", kind: "" };
    case "red": {
      const lost = whoText(said.lost, names, own);
      return {
        text: `Red! ${lost} lose${lost === "You" || said.lost.length > 1 ? "" : "s"} it`,
        kind: "bad",
      };
    }
    case "prize":
      return said.riders === 1
        ? { text: `${dollars(said.each)}, for one`, kind: "good" }
        : { text: `${dollars(said.each)} each`, kind: "good" };
    case "left": {
      if (said.seats.length === 0) return { text: "Everybody stays on", kind: "" };
      const who = whoText(said.seats, names, own);
      const much = said.seats.length === 1 ? ` ${dollars(said.took[0] ?? 0)}` : " the money";
      return {
        text: `${who} take${who === "You" || said.seats.length > 1 ? "" : "s"}${much}`,
        kind: "",
      };
    }
  }
}
export function broughtText({ kind, got, past, free }: Brought): Told {
  if (!kind) return { text: got > 0 ? `Empty, but ${got} went past` : "Empty", kind: "" };
  const name = PIECES[kind].name;
  const from = past > 0 && kind !== "double" ? `, ${past} from what went past` : "";
  const text = free
    ? `${name}: ${got} coins, and a free swing`
    : kind === "double"
      ? `Double! ${got} coins`
      : `${name}: ${got} coins${got > past ? from : ""}`;
  return { text, kind: got > 0 ? "good" : "" };
}

export function endText(money: readonly number[], own: number, names: readonly string[]): string {
  const best = Math.max(...money);
  if (money.length === 1) return `You have ${dollars(best)}`;
  const winners = [...money.keys()].filter((s) => money[s] === best);
  if (winners.length > 1) {
    return winners.includes(own)
      ? "You share the first place"
      : `${winners.length} share the first place`;
  }
  return winners[0] === own ? "You win" : `${names[winners[0] ?? 0]} wins`;
}
