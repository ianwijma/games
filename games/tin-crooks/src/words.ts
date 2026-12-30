/** What the game says, in words. Pure. */
import { CROOKS, type Happening, LENGTHS, THINGS, type Thing } from "@games/race";
import { type Ends, hasLast, LAST, type Mode, prizesIn, targetOf } from "./config";
import { type Config, CREW, tricksFor, type View, type Won } from "./game";

export const dollars = (n: number): string => `$${Math.round(n).toLocaleString("en-US")}`;
/** For on a small button: a big amount in thousands. */
export const short = (n: number): string =>
  n < 9999.5 ? dollars(n) : n < 999_500 ? `$${Math.round(n / 1000)}k` : "a lot";
export const percent = (chance: number): string =>
  chance > 0 && chance < 0.01 ? "<1%" : `${Math.round(chance * 100)}%`;
export const crook = (who: number): string => CROOKS[who]?.name ?? "";

/** Everybody in the room, by their seat. */
export function namesAt(
  { chairs }: Pick<View, "chairs">,
  nameOf: (player: string) => string | undefined,
): string[] {
  return chairs.map(({ player, guest }) =>
    player === null ? (CREW[guest ?? 0]?.name ?? "Somebody") : (nameOf(player) ?? "Somebody"),
  );
}
/** "Mo", or how many there are: more names do not fit on a phone. */
export const whoText = (names: readonly string[]): string =>
  names.length > 1 ? `${names.length} friends` : names.join();

const BAD: Record<Thing, string> = {
  rope: "Trips over ropes",
  puddle: "Slips on water",
  marbles: "Slides on marbles",
};
/** What somebody has to know about a crook before they choose it. */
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

export const MODE_NAMES: Record<Mode, string> = {
  jump: "Jump over",
  key: "The key",
  tricks: "Dirty tricks",
};
const MODE_SAYS: Record<Mode, string> = {
  jump: "bet, and switch halfway",
  key: "wind up your own",
  tricks: "bananas for the others",
};
export const modeText = (mode: Mode): string => `${MODE_NAMES[mode]}: ${MODE_SAYS[mode]}`;
export const END_NAMES: Record<Ends, string> = {
  races: "The most money at the end",
  goal: "The first with enough money",
  together: "All of you against the cop",
  never: "Nobody, it just goes on",
};
/** About how many minutes an evening of so many races takes, with some time to choose. */
export const minutesFor = (long: Config["long"], races: number): number =>
  Math.max(1, Math.round((races * (LENGTHS[long] + 22)) / 60));

/** What somebody has to know who comes in, in a few lines. */
export function howItGoes({
  config,
  chairs,
}: {
  config: Config;
  chairs?: View["chairs"];
}): string[] {
  const { mode, each, ends, races, goal } = config;
  const seats = chairs?.length ?? 4;
  const friends = chairs?.filter((c) => c.player !== null).length ?? 1;
  const [first, second, third] = prizesIn(config, 0).map(dollars);
  const ways: Record<Mode, string[]> = {
    jump: [
      `You get ${dollars(each)} for every race. Bet it on one of the six`,
      "While they run, tap another one and you jump over. Or take your money",
      "Every price is exactly fair: jumping costs nothing",
    ],
    key: [
      "One crook is yours. Tap to wind it up",
      "Tight is fast. When it creaks it is nearly too tight, and then it breaks",
      "It runs down on the way. Wind it again, but then it stands still",
      `The first three bring ${first}, ${second} and ${third}`,
    ],
    tricks: [
      `You get ${dollars(each)} for every race. Nobody sees who you bet it on`,
      `Then you have ${chairs ? tricksFor(seats) : "up to three"} tricks. Tap another crook: a banana. Tap yours: an extra turn of the key`,
    ],
  };
  const won: Record<Ends, string> = {
    races: `Who has the most after ${races} races wins`,
    goal: `Who has ${dollars(goal)} first wins`,
    together: chairs
      ? `Together you need ${dollars(targetOf(config, friends))} in ${races} races, or the cop has you all`
      : `Together you need ${dollars(targetOf(config, 1))} for each of you in ${races} races, or the cop has you all`,
    never: "It goes on until the owner of the room goes back to the lobby",
  };
  return [
    ...ways[mode],
    "Whoever is too slow is caught by the cop",
    `${won[ends]}${hasLast(config) ? `. The last race counts ${LAST} times` : ""}`,
  ];
}

export function endText(
  won: Won | null,
  money: readonly number[],
  own: number,
  names: readonly string[],
): string {
  if (won === "made") return "You all get away with it!";
  if (won === "lost") return "The cop has all of you";
  const best = Math.max(...money);
  if (money.length === 1) return `You have ${dollars(best)}`;
  const winners = [...money.keys()].filter((s) => money[s] === best);
  if (winners.length > 1) {
    return winners.includes(own)
      ? "You share the first place"
      : `${winners.length} share the first place`;
  }
  return winners[0] === own ? "You have the most" : `${names[winners[0] ?? 0]} has the most`;
}
