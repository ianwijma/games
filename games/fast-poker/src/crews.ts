/**
 * Those whom the computer plays: five tables, each harder than the one before. At every table sit three
 * regulars with habits of their own, so you can learn to read them. Pure.
 */
import type { Habits } from "@games/cards/poker";

export interface Regular {
  name: string;
  habits: Omit<Habits, "dull">;
  /**
   * What gives them away. You only read this when you have beaten their table. It has to be true: measure it
   * after a change (`regulars.sh`, see `docs/fast-poker/README.md`).
   */
  tell: string;
}
export interface Crew {
  name: string;
  /** One line for the lobby. */
  line: string;
  /** How badly they judge what their cards are worth, from 0 to 1. */
  dull: number;
  regulars: readonly [Regular, Regular, Regular];
}

const who = (
  name: string,
  tell: string,
  brave: number,
  lies: number,
  stubborn: number,
): Regular => ({ name, tell, habits: { brave, lies, stubborn } });

export const CREWS: readonly Crew[] = [
  {
    name: "The Kitchen Table",
    line: "Family. They play for fun",
    dull: 0.7,
    regulars: [
      who("Nana", "Stays with anything, and never lies", 0, 0, 1),
      who("Uncle Joe", "Doubles with nothing, half of the time", 0.4, 0.34, 0),
      who("Pip", "Goes as soon as somebody doubles", -0.8, 0, -0.9),
    ],
  },
  {
    name: "The Corner Bar",
    line: "They know the rules, most of the evening",
    dull: 0.5,
    regulars: [
      who("Dot", "Follows every double, just to see", 0, 0.03, 0.9),
      who("Hank", "Loves to double. Do not go too soon", 0.9, 0.16, 0.3),
      who("Marge", "When she doubles, she has it", -0.4, 0, 0),
    ],
  },
  {
    name: "The Back Room",
    line: "No talking. They look at you",
    dull: 0.3,
    regulars: [
      who("Silas", "Waits, waits, and then lies once", -0.5, 0.14, -0.2),
      who("Queenie", "Lies more than anybody at this table", 0.3, 0.27, 0.1),
      who("Fitz", "Hard to chase away", 0, 0.06, 0.7),
    ],
  },
  {
    name: "The Riverboat",
    line: "They do this for a living",
    dull: 0.15,
    regulars: [
      who("Colette", "Doubles early, and means it", 0.5, 0.08, 0),
      who("Duke", "Goes when you double twice", 0, 0.12, -0.5),
      who("Mags", "Follows you to the end", 0.1, 0.07, 0.6),
    ],
  },
  {
    name: "The Top Floor",
    line: "Nobody has seen them lose",
    dull: 0,
    regulars: [
      who("Ivory", "Lies exactly often enough", 0, 0.13, 0.1),
      who("The Prof", "Plays the chances, and nothing else", 0, 0.07, 0),
      who("Nell", "Once she is in, she hardly lets go", 0.3, 0.1, 0.4),
    ],
  },
];

/** All of them, one table after the other. Their place in the list is their number. */
export const CAST: readonly Regular[] = CREWS.flatMap((crew) => crew.regulars);

/** Who sits there with so many: first those of the table itself, and then some from the ones beside it. */
export function guestsOf(crew: number, many: number): number[] {
  const near = CREWS.map((_, k) => k).sort((a, b) => Math.abs(a - crew) - Math.abs(b - crew));
  return near.flatMap((k) => [0, 1, 2].map((n) => k * 3 + n)).slice(0, many);
}

/** How somebody plays at this table: as well as the table does, with habits of their own. */
export const habitsOf = (crew: number, guest: number): Habits => ({
  ...(CAST[guest] as Regular).habits,
  dull: CREWS[crew]?.dull ?? 0,
});
