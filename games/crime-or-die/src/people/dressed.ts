/**
 * Who somebody is in words: the name of what kind of person that is, and how they look. For news that says who came in, where every
 * device knows the kinds already. In as few bytes as it needs: `room/wire/looks.ts`.
 */
import { ALLEY_FOLK, CREW, FOLK, YARD_FOLK } from "./folk";
import type { Kind, Look } from "./look";

/** Everybody there is. **The order is part of the wire:** there a kind is its number in here. */
export const KINDS: readonly Kind[] = [
  ...FOLK,
  ...Object.values(ALLEY_FOLK),
  ...Object.values(YARD_FOLK),
  ...Object.values(CREW),
];

/** How somebody looks, with the name of what kind of person that is. */
export interface Dressed {
  kind: string;
  look: Omit<Look, "kind">;
}
export const dressedAs = ({ kind, ...look }: Look): Dressed => ({ kind: kind.name, look });
/** And back again. Null: this page knows nobody like that. */
export function lookFrom({ kind, look }: Dressed): Look | null {
  const own = KINDS.find((k) => k.name === kind);
  return own ? { ...look, kind: own } : null;
}
