/** How the shops in this folder are written, and the colours that they share. */
import type { Fixture, Goods, Rgb, Rule, ShopKind, ThingName } from "../kind";
import type { Variant } from "../variant";

export type Zones = ShopKind["zones"];
/** Thing, rule, and either from-to or how full. Then the tone. */
export type Short = [ThingName, Rule, (readonly [number, number] | number)?, number?];
export const FEW: readonly [number, number] = [1, 2];

const TABLES = new Set<ThingName>(["cafe", "linen", "grilltable", "booth", "highbar"]);
const things = (list: readonly Short[]): Fixture[] =>
  list.flatMap(([thing, rule, much, tone]): Fixture[] => {
    const table = rule === "rows" && TABLES.has(thing);
    const own: Fixture = {
      thing,
      rule,
      ...(typeof much === "number" ? { fill: much } : much ? { count: much } : {}),
      ...(rule === "rows" ? { aisle: table ? 1 : 1.5 } : {}),
      ...(tone === undefined ? {} : { tone }),
    };
    if (!table) return [own];
    // Rows leave corners empty. There stand loose tables, more of them where it is cheap.
    const more = (typeof much === "number" ? much : 0.8) > 0.75 ? [4, 9] : [2, 5];
    return [own, { ...own, rule: "island", count: more as [number, number] }];
  });

export function shop(
  like: string,
  id: string,
  name: string,
  slogan: string,
  sign: string,
  [board, letters]: readonly [Rgb, Rgb],
  zones: Zones,
  wide: readonly [number, number],
  list: readonly Short[],
  goods: readonly Goods[],
  more: Partial<Omit<Variant, "like" | "id">> = {},
): Variant {
  const own = { like, id, name, slogan, sign, colours: [board, letters] as const, zones, wide };
  return { ...own, things: things(list), goods, ...more };
}

export const WHITE: Rgb = [244, 242, 238];
export const CREAM: Rgb = [248, 234, 206];
export const INK: Rgb = [26, 24, 34];
export const GOLD: Rgb = [232, 190, 96];
export const tiles = (colour: Rgb) => ({ floor: { colour, pattern: "tiles" as const } });
export const check = (colour: Rgb) => ({ floor: { colour, pattern: "check" as const } });
export const planks = (colour: Rgb) => ({ floor: { colour, pattern: "planks" as const } });

/** A place where you sit down. One made from the diner is wider than the others. */
export const eat = (
  like: "noodles" | "brunch" | "diner" | "bar",
  id: string,
  name: string,
  slogan: string,
  sign: string,
  colours: readonly [Rgb, Rgb],
  zones: Zones,
  list: readonly Short[],
  goods: readonly Goods[],
  more: Partial<Omit<Variant, "like" | "id">> = {},
) =>
  shop(
    like,
    id,
    name,
    slogan,
    sign,
    colours,
    zones,
    like === "diner" ? [14, 26] : [8, 16],
    list,
    goods,
    more,
  );
