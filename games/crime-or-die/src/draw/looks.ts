/** How whoever plays looks: their own clothes, or those of a hospital or a cell. */
import { FOLK } from "../people/folk";
import type { Look } from "../people/look";
import { inBoiler } from "../play/boiler";
import type { World } from "../play/world";
import { GOWN, SUIT } from "../shops/jobs";
import { OWN } from "../shops/wear";
import type { Other } from "./other";
import type { Colour } from "./solids";

/** The character you walk around with. Bright, so you find yourself in a crowd. */
export const HERO: Look = {
  kind: FOLK.find((k) => k.name === "walker") as Look["kind"],
  skin: [208, 158, 118],
  hair: [40, 30, 30],
  ...OWN,
  head: "beanie",
  item: "none",
  thing: [214, 64, 58],
  size: 1.05,
  dice: 0.5,
};
/** The blanket of a cell. */
export const BUNK: Colour = [104, 108, 122];

/** In the gown of a hospital, with bare legs (row 308). */
export const inGown = (look: Look): Look => ({ ...look, top: GOWN, legs: look.skin });
/** In the orange suit of a cell (row 321). */
const inSuit = (look: Look): Look => ({ ...look, top: SUIT[0], legs: SUIT[1] });
/** White, so you see it on everybody. */
const withHelmet = (look: Look): Look => ({ ...look, head: "helmet", thing: [240, 240, 246] });
/** Red as an old locomotive, with legs and gloves of black iron: a walking steam boiler. What is on it: `folk/boiler.ts`. */
const BOILER = {
  ...{ top: [158, 34, 36], legs: [46, 46, 56], skin: [66, 68, 80], thing: [186, 42, 42] },
  ...{ head: "boiler", size: 1.25 },
} satisfies Partial<Look>;
/** Whoever plays here. What they bought shows. */
export function lookOfMe(me: World): Look {
  const { style, colour, gown, helmet } = me;
  const { top, hair, legs } = style;
  if (inBoiler(me)) return { ...HERO, ...BOILER };
  const wears = { top: top ?? colour ?? HERO.top, legs: legs ?? HERO.legs };
  const look: Look = { ...HERO, ...wears, hair: hair ?? HERO.hair };
  if (hair) look.head = "hair";
  if (helmet) return withHelmet(look);
  return gown === "gown" ? inGown(look) : gown === "suit" ? inSuit(look) : look;
}
export const lookOfOther = (o: Other): Look => {
  if (o.boiler) return { ...HERO, ...BOILER };
  const wears = { top: o.top ?? o.colour, legs: o.legs ?? HERO.legs };
  const look: Look = { ...HERO, ...wears, hair: o.hair ?? HERO.hair };
  if (o.hair) look.head = "hair";
  if (o.helmet) return withHelmet(look);
  if (o.state === "bunk" || o.state === "suit") return inSuit(look);
  return o.state === "bed" || o.state === "gown" ? inGown(look) : look;
};
