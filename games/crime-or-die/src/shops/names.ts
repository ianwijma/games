/**
 * Names for shops of one family. A chain is called the same everywhere, but no two pizzerias are. The name
 * comes from the number of the shop, so everybody reads the same one.
 */
import { Rng } from "../map/index";
import type { ShopKind } from "./kinds";

export interface Family {
  /** Whose shop it is. At most eight letters, because it goes on the sign too. */
  owners: readonly string[];
  /** The whole name: `{o}` becomes the owner, `{a}` and `{b}` a word from those lists. */
  names: readonly string[];
  a?: readonly string[];
  b?: readonly string[];
  slogans: readonly string[];
}

export interface Title {
  name: string;
  slogan: string;
  sign: string;
}

export const ownSign = (owner: string): string => `${owner.toUpperCase()}'S`;

export function titleFor(kind: ShopKind, seed: number): Title {
  const { family } = kind;
  if (!family) return kind;
  const rng = new Rng(seed, 5);
  const one = (list: readonly string[]) => list[rng.int(list.length)] ?? "";
  const owner = one(family.owners);
  const pattern = one(family.names);
  const name = pattern
    .replace("{o}", owner)
    .replace("{a}", one(family.a ?? []))
    .replace("{b}", one(family.b ?? []));
  // Half of them have their own name on the front, the others what they sell.
  const own = pattern.includes("{o}") && rng.next() < 0.5;
  return { name, slogan: one(family.slogans), sign: own ? ownSign(owner) : kind.sign };
}
