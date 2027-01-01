/**
 * What one kind of police, or one patrol, may ask of the police as a whole. Only types. The police themselves stand in a feature, and a feature
 * never uses another one: so the army and the helicopters know them by this, and so does a patrol.
 *
 * - **Who needs less says so:** `Pick<Headquarters, "town" | "dice">`.
 * - **Nobody here knows what they want somebody for, or who calls.** That stays with the police.
 * - **Somebody asks for one thing more?** It goes here first, in the group of who asks it.
 */
import type { Steering } from "../drive/car";
import type { Gun } from "../features/army/types";
import type { Walker } from "../traffic/walker";
import type { Floor } from "./floor";
import type { Guest } from "./guest";
import type { Force, Strength } from "./law";
import type { End } from "./lives";
import type { Loose } from "./loose";
import type { Officer } from "./officer";
import type { Patrol } from "./patrol";
import type { PatrolName, PoliceCar } from "./policecar";
import type { File } from "./policefile";
import type { Premises, Spot } from "./premises";
import type { Shot } from "./shove";
import type { Town } from "./town";

export interface Headquarters {
  // --- All kinds of police ---

  readonly town: Town;
  readonly now: number;
  /** All of them share one row of dice: one throw more is another evening. */
  dice(): number;
  /** Whether nobody who plays is within so many metres. */
  alone(at: Spot, far: number): boolean;
  /** Every car with its officers, and who walks a beat. Who makes one puts it in there. */
  readonly units: Patrol[];

  // --- The helicopters, and who shoots back at them ---

  /** They sit in a big bin, and nobody of the police saw them get in there. */
  hides(who: Guest): boolean;
  /** Whether they know somebody they search for from afar. */
  recognises(who: Guest): boolean;
  /** Somebody hits one of them. `car`: which one it was. */
  provoked(by: Guest | null, car?: Loose | null): void;
  /** Somebody they want wrecked one of theirs, or put an officer in the hospital. A boat and a patrol say that too. */
  enraged(by: Guest | null): void;

  // --- The army, and who walks a beat ---

  readonly strength: Strength;
  /** What they know about everybody who plays. */
  readonly files: ReadonlyMap<Guest, File>;
  /** One car from out of sight. Null: there is no way there now. */
  dispatch(to: Spot, name?: PatrolName): Patrol | null;
  /** What comes next for somebody. */
  nextFor(file: File): PatrolName;

  // --- A patrol, a boat and the army ---

  /** Whether no building stands between two spots. `into`: the second one lies in there, so they look through its window. */
  clear(a: Spot, b: Spot, into?: Floor | null): boolean;
  /** The next spot on the way somebody went. `own` remembers which piece that is. Null: there is no trail here, or this was its end. */
  follow(file: File, at: Spot, own: { crumb: number }, reach?: number): Spot | null;
  /** Whom this officer, or whoever sits in this car, shoots at. Null: nobody within `reach` metres. */
  targetFor(from: Walker | Loose, floor: Premises | null, reach: number): File | null;
  /** One of them shoots. `shaky`: which part of the usual chance they have. `how`: the police, the FBI or the army. */
  fires(from: Spot & { h: number }, who: Guest, shaky: number, how: End, at?: Shot): void;

  // --- Only a patrol ---

  /** The line of a car in the list of police cars. Undefined: it is not one of theirs. */
  listed(name: string | undefined): PoliceCar | undefined;
  /** Whether this car drives into theirs now. And that it did. */
  rams(file: File, unit: Patrol): boolean;
  rammed(file: File): void;
  /** Whether one more officer can go into this shop after somebody. */
  hasRoom(file: File): boolean;
  /** The closest station. They are there. Or somebody stopped the car on the way. */
  stationNear(at: Spot): Spot | null;
  jails(who: Guest): void;
  frees(who: Guest): void;
  readonly army: Soldiers;
}

/**
 * The army comes in the cars of the police, and has no turn of its own. So it is called by name, each time at the one moment where that counts.
 * Who calls what, and when, is a table at the top of `branches.ts`.
 */
export interface Soldiers {
  begins(file: File, wait: number): void;
  mobilises(file: File, force: Force): void;
  lends(): void;
  inWar(at: Spot): boolean;
  gun(): Gun;
  arms(unit: Patrol): void;
  tends(unit: Patrol, o: Officer, w: Walker): boolean;
  rolls(unit: Patrol, car: Loose, file: File): Steering;
}
