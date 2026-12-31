/** For tests of the wire: messages made by hand, without a town. Every value is another one, so two that change places show. */
import { FLEET, type Rgb } from "../drive/vehicles";
import { testCity } from "../level/testcity";
import { codeOf } from "../map/code";
import { type City, type Island, PATH } from "../map/types";
import type { Look } from "../people/folk";
import { noLaw } from "../play/law";
import type { Near, NearBody, NearCar, NearWalker, Seen } from "./wire";

/** Where whoever hears it stands. Everything else lies round that. */
export const HERE = { x: 1234.56, y: -789.01 };
export const near = (dx: number, dy: number) => ({ x: HERE.x + dx, y: HERE.y + dy });

/** Somebody alone in the dark: there is nothing to hear of. */
export const quiet = (more: Partial<Near> = {}): Near => ({
  ...{ ack: 0, money: 0, health: 100, armour: 0, helped: 0, asks: false, gear: [0] },
  ...{ ups: { body: 0, vest: 0, aid: 0, bag: 0 }, law: noLaw(), jails: 0 },
  ...{ car: 0, along: 0, load: 0, ...HERE },
  ...{ bodies: [], walkers: [], cars: [], trailers: [], rafts: null, oil: [] },
  ...{ fires: [], jets: [], cranes: [], missing: [], drops: [], pools: [], hoses: [] },
  ...{ strips: [], closed: [], bags: [], air: null },
  ...{ table: null, watched: null, barred: [], job: null, locked: 0, race: null },
  ...more,
});

export const body = (id: number, more: Partial<NearBody> = {}): NearBody => ({
  ...{ id, ...near(id % 50, -(id % 30)), h: 0, dir: 1, tail: 1, v: 9.2 },
  ...{ braking: false, siren: false, line: null, look: null },
  ...more,
});
export const walker = (id: number, more: Partial<NearWalker> = {}): NearWalker => ({
  ...{ id, ...near(-(id % 40), id % 25), z: 0, low: 0, dir: 2, v: 1.4 },
  ...{ state: "walk", hurt: false, burns: false, look: null },
  ...more,
});
export const car = (id: number, more: Partial<NearCar> = {}): NearCar => ({
  ...{ id, ...near(id % 35, id % 20), h: 0, dir: 3, vx: 0, vy: 0, spin: 0, damage: 0, mends: 0 },
  ...{ tilt: null, braking: false, fuse: false, doused: false, held: false, flat: false },
  ...{ burst: false, dim: false, arm: null, locks: false, load: 0, police: null },
  ...{ driver: null, along: 0, trailer: null, look: null },
  ...more,
});

const PAINT: Rgb = [11, 22, 33];
export const carLook = (more: Partial<NonNullable<NearCar["look"]>> = {}) => ({
  ...{ vehicle: FLEET.findIndex((v) => v.name === "goliard"), colour: PAINT, dice: 0.2 },
  ...{ trailer: null, was: 0xdeadbeef, aboard: 2, mates: 3, moor: null },
  ...more,
});
export const folkLook = (kind: Look["kind"], more: Partial<Look> = {}): Look => ({
  ...{ kind, skin: [1, 2, 3], hair: [4, 5, 6], top: [7, 8, 9], legs: [10, 11, 12] },
  ...{ thing: [13, 14, 15], size: 1.05, dice: 0.4, item: kind.item, head: "hair" },
  ...more,
});

export const seen = (more: Partial<Seen> = {}): Seen => ({
  ...{ ...HERE, h: 1.25, z: 2.5, dir: 0.75, v: 5.25, state: "stand", shop: 0xcafebabe },
  ...{ burns: false, sprays: false, helmet: false, health: 87, armour: 45, left: 21 },
  ...{ arm: 13, blows: 201, sound: 9, car: 40_001, cash: false, flashy: false },
  ...more,
});

/**
 * The city of `level/testcity.ts` with a pier far out at sea: four pieces in a row, 12 metres long, from this spot to the east. They
 * are called `pier:0:0:0:0` to `pier:0:0:3:0`.
 */
export function pierCity(x: number, y: number): City {
  const city = testCity();
  const [hub, ...others] = city.islands as [Island, ...Island[]];
  const paths = {
    start: Uint32Array.from([0, 4]),
    xy: Float32Array.from([x, y, x + 12, y, x + 12, y + 3, x, y + 3]),
    tag: new Uint8Array(4),
    kind: Uint8Array.from([PATH.planks]),
  };
  const own = { ...city, islands: [{ ...hub, paths, lotPaths: new Uint32Array(4) }, ...others] };
  return { ...own, code: codeOf(own) };
}

/** The bytes of a message. */
export const bytesOf = (text: string): number[] => [...atob(text)].map((c) => c.charCodeAt(0));

/** What stands in the one byte in which these messages differ. So it does not matter where in the message that is. */
export function numbersIn(messages: readonly string[]): number[] {
  const all = messages.map(bytesOf);
  const [first = []] = all;
  if (all.some((m) => m.length !== first.length)) throw new Error("not as long as each other");
  const differ = first.flatMap((v, i) => (all.some((m) => m[i] !== v) ? [i] : []));
  if (differ.length !== 1) throw new Error(`they differ in ${differ.length} bytes`);
  return all.map((m) => m[differ[0] as number] as number);
}
