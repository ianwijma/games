/** How the places in this folder are written, and what they share. */
import type { Fixture, Rgb, Rule, ShopKind, ThingName } from "../kind";
import type { Variant } from "../variant";

type Zones = ShopKind["zones"];
type Count = readonly [number, number];
export type Short = [ThingName, Rule, (Count | number)?];
const things = (list: readonly Short[]): Fixture[] =>
  list.map(([thing, rule, much]) => ({
    thing,
    rule,
    ...(typeof much === "number" ? { fill: much } : much ? { count: much } : {}),
    ...(rule === "rows" ? { aisle: 2 } : {}),
  }));

/** One in the city, or nearly: sometimes there, mostly not. */
export const RARE: Count = [0, 1];
export const FEW: Count = [1, 2];
export const SOME: Count = [2, 4];

interface Place {
  id: string;
  name: string;
  slogan: string;
  sign: string;
  colours: readonly [Rgb, Rgb];
}
export const place = (
  id: string,
  name: string,
  slogan: string,
  sign: string,
  board: Rgb,
  letters: Rgb,
): Place => ({
  id,
  name,
  slogan,
  sign,
  colours: [board, letters],
});

export const LOUD: Rgb[] = [
  [186, 40, 60],
  [40, 90, 180],
  [120, 50, 160],
  [230, 160, 40],
  [30, 130, 110],
];

export type Style = Omit<
  Variant,
  "id" | "name" | "slogan" | "sign" | "colours" | "things" | "like"
> & {
  list: readonly Short[];
  zones: Zones;
};
/** Every place gets the style, and leaves out other machines than the one before it. */
export const all = (
  style: Style,
  places: readonly (Place & { more?: readonly Short[] } & Partial<
      Pick<Style, "casino" | "wide" | "deep" | "back" | "staff" | "guests">
    >)[],
): Variant[] =>
  places.map(({ more = [], ...p }) => {
    const { list, ...rest } = style;
    const own = new Set(more.map(([thing]) => thing));
    return {
      like: "video",
      ...rest,
      ...p,
      things: things([...more, ...list.filter(([t]) => !own.has(t))]),
    };
  });
