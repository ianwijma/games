/** One car, tram or bus in the traffic, the way it drives, and the timetable of a line. `flow.ts` drives them. */
import type { Rgb, TrailerName, Vehicle } from "../drive/vehicles";
import type { Crossing, Mover } from "./junctions";
import type { Lane } from "./lanes";
import type { Dot, Line } from "./line";
import type { Walker } from "./walker";

export interface Phase {
  time: number;
  leg: number;
  from: number;
  to: number;
}
/** A line of trams or buses with its timetable. */
export interface Service {
  /** Its own number, for `riding`. */
  id: number;
  kind: "tram" | "bus";
  colour?: Rgb;
  /** The whole thing, all cars together. */
  long: number;
  wide: number;
  count: number;
  /** Seconds until one is back where it was. */
  round: number;
  legs: { long: number; ring: boolean; spot: (s: number) => readonly number[] }[];
  /** It stands still when `from` and `to` are the same. In order of time. */
  phases: Phase[];
  /** How far one is in its round, in seconds. */
  timeOf: (number: number, now: number) => number;
  /** Where the timetable wants it. */
  place: (number: number, now: number) => { leg: number; at: number } | null;
}

export interface Piece {
  line: Line;
  /** Where on the way it starts, and how far along the line that is. */
  start: number;
  skip: number;
  lane?: Lane;
}

/** One car, tram or bus. */
export class Body implements Mover {
  s = 0;
  /** Where it was one step ago. */
  was = 0;
  v = 0;
  /** How fast it wants to go. */
  top = 10;
  /** The junctions it comes to, the first one first. */
  crossings: Crossing[] = [];
  /** Its middle and where it looks. */
  x = 0;
  y = 0;
  dx = 1;
  dy = 0;
  /** Metres above the street. */
  h = 0;
  /** Who it waits for, and for how many seconds it stands still. */
  behind: Body | Walker | null = null;
  gap = Infinity;
  still = 0;
  braking = false;
  /** It may squeeze past this one, because they wait for each other. */
  past: Body | Walker | null = null;
  pieces: Piece[] = [];
  /** For trams and buses. */
  service: Service | undefined;
  number = 0;
  phase = 0;
  leg = -1;
  stood = 0;
  changing = 0;
  /** How many junctions it chose a way at: the dice of the next one follow from it. */
  turns = 0;
  /** For an ambulance on its way: where it has to be. It keeps to its way and drives through red. */
  stop: number | null = null;
  /** For a lorry in a yard: where it stands still, without a siren. */
  halt: number | null = null;
  /** For cars: what it is. */
  vehicle: Vehicle | undefined;
  colour: Rgb = [200, 200, 200];
  trailer: TrailerName | null = null;
  /** For something that is only in the crowd: the loose car it stands for. See `play/town/minding.ts`. */
  loose: object | null = null;
  /** And whoever drives that leans on the horn, so whoever is before it steps aside. */
  horns = false;
  constructor(
    /** For a car the number of its place, so it is the same car on every device. */
    readonly id: number,
    readonly kind: "car" | "heavy" | "tram" | "bus",
    readonly long: number,
    readonly wide: number,
    /** 0 to 1, for its small differences. */
    readonly dice: number,
  ) {}
  get car(): boolean {
    return this.service === undefined;
  }
  locate(s: number, out: Dot): Dot {
    const { pieces } = this;
    let i = pieces.length - 1;
    while (i > 0 && (pieces[i] as Piece).start > s) i--;
    const p = pieces[i] as Piece;
    return p.line.locate(s - p.start + p.skip, out);
  }
  /** Metres above the street at a spot on its way. */
  highAt(s: number): number {
    const { pieces } = this;
    let i = pieces.length - 1;
    while (i > 0 && (pieces[i] as Piece).start > s) i--;
    const p = pieces[i] as Piece;
    return p.line.highAt(s - p.start + p.skip);
  }
  get end(): number {
    const p = this.pieces[this.pieces.length - 1] as Piece;
    return p.start + p.line.long - p.skip;
  }
}

/** One leg of a tram or bus line, with the junctions it comes over. */
export interface Way {
  line: Line;
  crossings: Crossing[];
}

/** Below zero, so it is never the number of a car. */
export const busId = (service: number, number: number) => -(service * 1000 + number + 1);

/** Something that is not in here but stands in the way, such as the car of a player. */
export interface Obstacle {
  x: number;
  y: number;
  r: number;
  who: Body;
  /** Metres above the street. */
  h?: number;
}
