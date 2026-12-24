/**
 * What somebody hits with, as data: how fast, how far, and what it does. The first guess of every number, to be
 * tuned by playing. See docs/crime-or-die/weapons.md. No screen.
 */
export interface Arm {
  id: "fists" | "bat";
  label: string;
  /** What the button says. */
  verb: string;
  /** Seconds from one blow to the next, and from the button until it lands. */
  every: number;
  lands: number;
  /** Metres from the middle of who hits, and how far to each side, in radians. */
  reach: number;
  wide: number;
  /** How many people one blow takes. */
  most: number;
  /** What it does to somebody on the street, who goes down at 100. */
  people: number;
  /** To another player, of the 100 they have, and to a car, of 100 too. */
  player: number;
  car: number;
  /** Metres per second whoever goes down flies off with. */
  push: number;
  /** Things on the street, wooden fences and food carts break. */
  breaks: boolean;
}

/** A new one goes at the end: they go over the wire by their number. */
export const ARMS: readonly Arm[] = [
  {
    ...{ id: "fists", label: "Fists", verb: "Punch" },
    ...{ every: 0.36, lands: 0.09, reach: 1.3, wide: 0.9, most: 1 },
    // Not hard enough for an ambulance: see `HARD` in `traffic/people.ts`.
    ...{ people: 34, player: 7, car: 1, push: 4.5, breaks: false },
  },
  {
    ...{ id: "bat", label: "Bat", verb: "Swing" },
    ...{ every: 0.6, lands: 0.2, reach: 1.9, wide: 1.25, most: 3 },
    ...{ people: 100, player: 20, car: 7, push: 9, breaks: true },
  },
];
export const FISTS = ARMS[0] as Arm;
export const armOf = (number: number): Arm => ARMS[number] ?? FISTS;
/** What you have from the start (row 54). */
export const OWN = [0, 1] as const;
/** Seconds after a blow in which the next one still counts with it. */
export const DAZED = 0.5;
/** From this much on another player falls over. */
export const FLOORS = 15;
