/**
 * Every kind of shop you can walk into, in one list. The shops that all others are made from are in `kinds/`, a file for each
 * sector. The others say only what is different from one of those: `chains.ts`, `family.ts`, `streets.ts` and more.
 *
 * Which shop stands where is a roll over this list in its order. So whatever changes the order, or a weight of a kind, or adds one,
 * gives every city other shops. `kinds.test.ts` is red then.
 *
 * `layout.ts` turns a kind into a room, `draw/shopthings.ts` draws the things. The names and the ideas are in
 * docs/crime-or-die/research/31-shops-and-interiors.md.
 */
import { BACK } from "./back";
import { CHAINS } from "./chains";
import { withDining } from "./dining";
import { FAMILY } from "./family";
import { GADGETS } from "./gadgets";
import { NIGHT } from "./games";
import type { ShopKind } from "./kind";
import { AIMLESS, CLUB, DEPARTMENT, FURNITURE } from "./kinds/bigstores";
import { BAKERY, BAR, BRUNCH, BUBBLETEA, CAFE, COFFEE, DINER, ICECREAM } from "./kinds/cafes";
import { CORNER, DRUGS, GAS, LIQUOR, SUPERMARKET } from "./kinds/daily";
import { BURGER, CHICKEN, NOODLES, PIZZA, WRAPS } from "./kinds/fastfood";
import {
  CARPARTS,
  ELECTRONICS,
  GUNS,
  HARDWARE,
  PAWN,
  PETS,
  SURPLUS,
  TOYS,
  VIDEO,
} from "./kinds/goods";
import { BARBER, FASHION, JEWELLER, LAUNDRY, SHOES, TATTOO, THRIFT } from "./kinds/style";
import { BOTTLES, GREEN, HIGH_END, TRAINS } from "./special";
import { STREETS } from "./streets";
import { made } from "./variant";

/** The shops all others are made from. Not sorted by sector, and never to be: every city follows from this order. */
const OWN: ShopKind[] = [
  GUNS,
  SURPLUS,
  SUPERMARKET,
  CORNER,
  GAS,
  CHICKEN,
  BURGER,
  PIZZA,
  WRAPS,
  NOODLES,
  COFFEE,
  CAFE,
  BAKERY,
  ICECREAM,
  BUBBLETEA,
  BRUNCH,
  BAR,
  DINER,
  AIMLESS,
  CLUB,
  FURNITURE,
  DEPARTMENT,
  FASHION,
  SHOES,
  THRIFT,
  DRUGS,
  LIQUOR,
  PAWN,
  JEWELLER,
  ELECTRONICS,
  HARDWARE,
  CARPARTS,
  BARBER,
  TATTOO,
  LAUNDRY,
  TOYS,
  PETS,
  VIDEO,
];

export const SHOP_KINDS: ShopKind[] = [
  ...OWN,
  ...made(CHAINS, OWN, 1.5),
  ...made(FAMILY, OWN, 1.2),
  ...made(HIGH_END, OWN, 1.2),
  ...made(TRAINS, OWN, 1.6),
  ...made(BOTTLES, OWN, 1),
  ...made(GREEN, OWN, 0.35),
  ...made(GADGETS, OWN, 1.4),
  ...made(BACK, OWN, 1),
  ...made(STREETS, OWN, 1.3),
  ...made(NIGHT, OWN, 1),
].map(withDining);

export const shopKind = (id: string): ShopKind =>
  SHOP_KINDS.find((k) => k.id === id) ?? (SHOP_KINDS[0] as ShopKind);
