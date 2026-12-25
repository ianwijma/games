/**
 * Who works in a public building, and who is only there. You look straight down on shoulders and a head, so every job
 * has one colour of its own. The ideas are in docs/crime-or-die/research/49-inside-a-full-police-station.md.
 */
import { CREW, FOLK, type Head, type Item, type Kind, type Look, lookOf } from "../traffic/folk";
import type { Rgb } from "./kinds";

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
}
const BARE: readonly Head[] = ["hair", "bun", "long", "bald"];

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
  prisoner: { tops: [[246, 122, 28]], legs: [232, 110, 24], heads: BARE },
} as const satisfies Record<string, Clothes>;

export type JobName = keyof typeof CLOTHES | "officer" | "visitor" | "reporter";

/** Works there: they do not run when something bangs, and they get up and go on after a blow. */
export const works = (who: JobName): boolean =>
  who !== "visitor" && who !== "reporter" && who !== "lawyer";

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
    legs: [...own.legs],
    head: pick(own.heads, look.dice * 97),
    item: item ?? own.item ?? "none",
    ...(own.cap && { thing: [...own.cap] }),
  };
}
