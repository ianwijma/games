/** What every toy looks like on the shelf, and the shadow of those that you do not have yet. */
import { portraits, type ToyLook } from "@games/claw";
import { siteLook } from "./look";
import { TOYS } from "./toys";

export interface Pictures {
  /** For `src` of an image, in the order of `TOYS`. */
  toys: readonly string[];
  shadows: readonly string[];
}

const GROUND = "#1f6b4a";
const SHADOW = "#113b29";
const inShadow = ({ pieces }: ToyLook): ToyLook => ({
  pieces: pieces.map(({ limbs }) => ({ limbs, colour: SHADOW, cloth: "plush" })),
});

let made: Pictures | null = null;

/** Drawn once. It takes about a fifth of a second, so do it while something loads anyway. */
export function pictures(): Pictures {
  if (made) return made;
  const { light } = siteLook();
  const looks = TOYS.map((toy) => toy.look);
  const all = portraits([...looks, ...looks.map(inShadow)], { size: 224, ground: GROUND, light });
  made = { toys: all.slice(0, looks.length), shadows: all.slice(looks.length) };
  return made;
}
