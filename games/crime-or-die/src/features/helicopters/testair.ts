/**
 * An empty sky, for the tests of the helicopters: police of paper, who answer what it asks and write down what it does. There is no city and
 * no street, so somebody can stand exactly where its light just falls.
 *
 * What is a rule in the game is one in here too: their dice are the real ones, and they are alone when nobody who plays is closer than that.
 */
import { STEP } from "../../drive/car";
import { hash, unit } from "../../map/num";
import type { Guest } from "../../play/guest";
import type { Headquarters } from "../../play/headquarters";
import type { File } from "../../play/policefile";
import { Chopper } from "./rules";

/** Where whoever plays stands. Not on a round number, and not as far along one street as along the other. */
export const AT = { x: 500, y: 300 };

/** A car that somebody sits in. */
export const carAt = (x: number, y: number, vx = 0, vy = 0) => ({ x, y, vx, vy }) as never;

/** Somebody who plays, and what the police know of them. They were just seen where they are. */
export function wanted(heat: number, { x = AT.x, y = AT.y, h = 0 } = {}) {
  const hero = { x, y, h, car: null, rides: null };
  const who = { hero, away: false, gone: false } as unknown as Guest;
  const last = { x, y, h, vx: 0, vy: 0 };
  return { who, heat, last, hidden: 0, circle: null } as unknown as File;
}

export function paperSky(...files: File[]) {
  /** What it did, in the order in which it did that. */
  const said: unknown[][] = [];
  const says = { hides: false, knows: true, covered: false };
  /** What it asked about somebody. */
  const asked: unknown[][] = [];
  const guests = files.map(({ who }) => who);
  let thrown = 0;
  const town = {
    covered(...all: unknown[]) {
      asked.push(["covered", ...all]);
      return says.covered;
    },
    burst: (...all: unknown[]) => void said.push(["burst", ...all]),
    bang: (...all: unknown[]) => void said.push(["bang", ...all]),
    systems: {
      helicopters: { rains: (x: number, y: number) => void said.push(["rains", x, y]) },
    },
  };
  const police = {
    ...{ now: 100, town },
    dice: () => unit(hash(thrown++, 41, 7, 503)),
    alone: ({ x, y }: { x: number; y: number }, far: number) =>
      guests.every(({ hero }) => Math.hypot(hero.x - x, hero.y - y) > far),
    hides(who: Guest) {
      asked.push(["hides", who]);
      return says.hides;
    },
    recognises(who: Guest) {
      asked.push(["recognises", who]);
      return says.knows;
    },
    provoked: (...all: unknown[]) => void said.push(["provoked", ...all]),
    enraged: (...all: unknown[]) => void said.push(["enraged", ...all]),
  };
  const chopper = new Chopper(police as unknown as Headquarters);
  /** So many steps of the town. The clock goes first, as in the game. */
  const steps = (many: number, each?: (k: number) => void) => {
    for (let k = 0; k < many; k++) {
      police.now += STEP;
      chopper.fly(files, STEP);
      each?.(k);
    }
  };
  /** After how many steps something is so. */
  const until = (isSo: () => boolean, most = 6000): number => {
    for (let k = 0; k < most; k++) {
      if (isSo()) return k;
      steps(1);
    }
    throw new Error("It is never so");
  };
  const asHeadquarters = police as unknown as Headquarters;
  return { chopper, police: asHeadquarters, says, said, asked, files, steps, until };
}
export type Sky = ReturnType<typeof paperSky>;

/** Of a long row: everything in one number, by the millimetre. */
export function codeOf(rows: readonly (readonly (number | string | boolean)[])[]): string {
  let code = 0x811c9dc5;
  const text = rows
    .map((row) => row.map((v) => (typeof v === "number" ? v.toFixed(3) : v)).join(" "))
    .join("\n")
    .replaceAll("-0.000", "0.000");
  for (let k = 0; k < text.length; k++) {
    code = Math.imul(code ^ text.charCodeAt(k), 0x01000193);
  }
  return `${rows.length} rows ${(code >>> 0).toString(36)}`;
}
