/** The buttons at the bottom of the screen while somebody plays. */
import { type Action, keysOf } from "../play/actions";
import type { Does } from "../play/keys";
import { wordFor } from "./ownkeys";

/** The order of the buttons with words, for who has keys. The one they need most is closest to the corner. */
const ORDER: Action["place"][] = ["transit", "deal", "machine", "friend", "pick up", "vehicle"];
/** Dropping your bag is always possible, so it is no button but only a key, beside the cash. */
export function wordsOf(all: readonly Action[]): (Action & { does: Does | null })[] {
  const keys = keysOf(all, (does) => wordFor(does) !== null);
  return all
    .map((a, i) => ({ ...a, does: keys[i] ?? null }))
    .filter((a) => a.place !== "put down")
    .sort((a, b) => ORDER.indexOf(a.place) - ORDER.indexOf(b.place))
    .flatMap(({ does, more, ...a }) =>
      more ? more.map((o, i) => ({ ...a, ...o, does: i === 0 ? does : null })) : [{ ...a, does }],
    );
}
