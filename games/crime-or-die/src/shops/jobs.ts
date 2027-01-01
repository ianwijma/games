/**
 * Who works in a public building, and who is only there. You look straight down on shoulders and a head, so every job
 * has one colour of its own. The ideas are in docs/crime-or-die/research/48-inside-a-full-hospital.md and
 * 49-inside-a-full-police-station.md.
 */
import { CREW, FOLK, lookOf } from "../people/folk";
import type { Head, Item, Kind, Look } from "../people/look";
import type { Rgb } from "./kind";

const [NAVY, DARK, BLACK]: Rgb[] = [
  [34, 42, 78],
  [36, 38, 54],
  [30, 30, 38],
];
interface Clothes {
  tops: readonly Rgb[];
  legs: Rgb;
  heads: readonly Head[];
  /** The colour of a cap. */
  cap?: Rgb;
  item?: Item;
  /** Their own legs, under a gown. */
  bare?: true;
}
const BARE: readonly Head[] = ["hair", "bun", "long", "bald"];
/** What everybody wears who lies in a hospital, also who plays (row 308). */
export const GOWN: Rgb = [168, 204, 230];
/** What everybody in a cell wears, above and below. */
export const SUIT: readonly [Rgb, Rgb] = [
  [246, 122, 28],
  [232, 110, 24],
];
const [GREEN, GREY]: Rgb[] = [
  [44, 146, 108],
  [122, 126, 138],
];

const CLOTHES = {
  desk: { tops: [[146, 188, 226]], legs: NAVY as Rgb, heads: BARE },
  sergeant: { tops: [[238, 240, 246]], legs: NAVY as Rgb, heads: BARE },
  helper: { tops: [[134, 138, 150]], legs: DARK as Rgb, heads: BARE },
  detective: {
    tops: [
      [128, 94, 62],
      [104, 106, 118],
      [150, 128, 96],
    ],
    legs: [70, 62, 58],
    heads: BARE,
  },
  dispatcher: { tops: [[40, 158, 160]], legs: DARK as Rgb, heads: ["band"], cap: [28, 30, 38] },
  lab: { tops: [[244, 246, 250]], legs: [226, 230, 238], heads: ["hood"] },
  clerk: { tops: [[176, 156, 104]], legs: [92, 82, 62], heads: ["bald"] },
  armourer: { tops: [BLACK as Rgb], legs: BLACK as Rgb, heads: ["cap"], cap: [22, 22, 28] },
  doctor: { tops: [[244, 246, 250]], legs: DARK as Rgb, heads: BARE },
  chief: { tops: [[26, 32, 70]], legs: [22, 24, 44], heads: ["drivercap"] },
  cleaner: {
    tops: [[246, 142, 44]],
    legs: DARK as Rgb,
    heads: ["cap"],
    cap: [246, 142, 44],
    item: "broom",
  },
  mechanic: { tops: [[62, 98, 158]], legs: [54, 86, 140], heads: ["cap"], cap: [214, 60, 50] },
  cook: { tops: [[240, 240, 240]], legs: [96, 98, 110], heads: ["chef"] },
  lifter: {
    tops: [
      [206, 52, 58],
      [44, 46, 58],
    ],
    legs: [40, 42, 54],
    heads: BARE,
  },
  handler: { tops: [NAVY as Rgb], legs: [22, 24, 38], heads: ["patrolcap"], item: "dog" },
  special: { tops: [BLACK as Rgb], legs: BLACK as Rgb, heads: ["helmet"], cap: [40, 42, 52] },
  lawyer: { tops: [[34, 34, 40]], legs: [34, 34, 40], heads: BARE, item: "case" },
  prisoner: { tops: [SUIT[0]], legs: SUIT[1], heads: BARE },
  // In a hospital. Real ones wear eight shades of blue: these you can tell apart from above.
  nurse: { tops: [[24, 158, 160]], legs: [18, 124, 128], heads: BARE },
  matron: { tops: [NAVY as Rgb], legs: [26, 32, 62], heads: ["bun"] },
  carer: { tops: [[178, 138, 214]], legs: [148, 110, 184], heads: BARE },
  student: { tops: [[244, 246, 250]], legs: [142, 188, 232], heads: BARE },
  surgeon: { tops: [GREEN as Rgb], legs: [38, 128, 94], heads: ["hood"] },
  sleeper: { tops: [[40, 66, 140]], legs: [34, 56, 122], heads: ["beanie"], cap: [226, 120, 180] },
  radiographer: { tops: [[170, 32, 72]], legs: [138, 26, 60], heads: BARE },
  pharmacist: { tops: [[18, 96, 64]], legs: DARK as Rgb, heads: BARE },
  analyst: { tops: [[244, 232, 160]], legs: [214, 204, 150], heads: ["hood"] },
  porter: { tops: [GREY as Rgb], legs: [92, 96, 108], heads: ["cap"], cap: [70, 74, 88] },
  launderer: { tops: [[140, 96, 60]], legs: [112, 78, 50], heads: ["cap"], cap: [226, 214, 190] },
  medic: { tops: [[250, 128, 30]], legs: [40, 92, 72], heads: BARE },
  guard: { tops: [[44, 48, 72]], legs: [30, 32, 48], heads: ["patrolcap"] },
  mortician: { tops: [BLACK as Rgb], legs: BLACK as Rgb, heads: ["bald"] },
  volunteer: { tops: [[246, 148, 190]], legs: [92, 88, 104], heads: BARE },
  patient: { tops: [GOWN], legs: GOWN, heads: BARE, bare: true },
  // New Faces (row 317), and somebody who tried to wear their dinner.
  newface: { tops: [GOWN], legs: GOWN, heads: ["bandage"], bare: true },
  pan: { tops: [[214, 120, 60]], legs: DARK as Rgb, heads: ["pan"] },
  cone: { tops: [[70, 150, 90]], legs: DARK as Rgb, heads: ["cone"] },
  clown: {
    tops: [[250, 206, 60]],
    legs: [214, 44, 48],
    heads: ["party"],
    cap: [240, 70, 110],
    item: "balloons",
  },
  director: { tops: [[118, 50, 128]], legs: [84, 36, 94], heads: ["bald"] },
  // A surgeon with a paper hat on, and somebody who only comes at night and looks at the blood.
  partier: {
    tops: [GREEN as Rgb],
    legs: [38, 128, 94],
    heads: ["party"],
    cap: [246, 196, 60],
  },
  count: { tops: [[96, 14, 26]], legs: BLACK as Rgb, heads: ["hood"] },
} as const satisfies Record<string, Clothes>;

export type JobName = keyof typeof CLOTHES | "officer" | "visitor" | "reporter";

const GUESTS: ReadonlySet<JobName> = new Set<JobName>([
  "visitor",
  "reporter",
  "lawyer",
  "pan",
  "cone",
]);
/**
 * Works there, or lies there: they do not run when something bangs, and they get up and go on after a blow.
 */
export const works = (who: JobName): boolean => !GUESTS.has(who);

const plain = FOLK.filter((k) => k.item === "none" && !k.runs && k.group === 1 && !k.rain);
const kindOf = (seed: number): Kind => plain[seed % plain.length] as Kind;

/** What somebody with this job looks like, always the same for the same number. */
export function lookFor(who: JobName, seed: number, item?: Item): Look {
  const number = Math.abs(Math.floor(seed));
  if (who === "officer") return { ...lookOf(CREW.officer, number), ...(item && { item }) };
  const look = lookOf(kindOf(number), number);
  if (who === "visitor") return { ...look, ...(item && { item }) };
  if (who === "reporter") return { ...look, item: "phone" };
  const own: Clothes = CLOTHES[who];
  const pick = <T>(list: readonly T[], k: number): T => list[Math.floor(k) % list.length] as T;
  return {
    ...look,
    top: [...pick(own.tops, number)],
    legs: own.bare ? [...look.skin] : [...own.legs],
    head: pick(own.heads, look.dice * 97),
    item: item ?? own.item ?? "none",
    ...(own.cap && { thing: [...own.cap] }),
  };
}
