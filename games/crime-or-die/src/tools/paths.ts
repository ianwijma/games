/**
 * To try cut paths before there is a machete: somebody who cuts wherever they walk, and 20 km of path at once. **Only in a test build,** and it
 * goes when there is a real one. What is cut: `play/paths.ts`.
 */
import { cos, Rng, sin } from "../map/num";
import type { World } from "../play/world";

/** The button for 20 km. */
export const LONG_PATH = "20 km of cut paths, from here";
/** Metres: how long that one is, how far from where it begins it turns round, and how wide everything here is cut. */
const [LONG, FAR, WIDE] = [20_000, 1500, 3];
/** Milliseconds between two cuts. Somebody who runs does 35 cm in that time. */
const EVERY = 50;

const cutting = new WeakMap<World, ReturnType<typeof setInterval>>();
export const isCutting = (w: World) => cutting.has(w);
/** From now on they cut wherever they are, or not any more. */
export function cutsAlong(w: World, on: boolean) {
  const old = cutting.get(w);
  if (old !== undefined) clearInterval(old);
  cutting.delete(w);
  if (!on) return;
  const cut = () => {
    if (!w.away) w.town.paths.cut(w.hero.x, w.hero.y, WIDE);
  };
  cutting.set(w, setInterval(cut, EVERY));
}

/** Every half metre of a way that bends. `far`: so many metres from its beginning it turns round. `bend`: 0.05 is somebody who knows where to go. */
export function way(
  from: { readonly x: number; readonly y: number },
  long = LONG,
  far = FAR,
  bend = 0.05,
): [x: number, y: number][] {
  const dice = new Rng(9, 12);
  const out: [number, number][] = [];
  let [x, y, dir] = [from.x, from.y, 0.7];
  for (let m = 0; m < long; m += 0.5) {
    dir += (dice.next() - 0.5) * bend;
    if ((x - from.x) ** 2 + (y - from.y) ** 2 > far * far) dir += 0.02;
    [x, y] = [x + cos(dir) * 0.5, y + sin(dir) * 0.5];
    out.push([x, y]);
  }
  return out;
}
/** Cuts all of it. For the owner's device: a page could only say so cut by cut. Gives how much of it lies on a land. */
export function cutsLong(paths: World["town"]["paths"], from: { x: number; y: number }): number {
  const all = way(from);
  for (const [x, y] of all) paths.cut(x, y, WIDE);
  return all.filter(([x, y]) => paths.isCut(x, y)).length / all.length;
}
