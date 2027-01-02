/**
 * A city out of a file, in the same parts as the map maker hands out, to send to another thread. Nothing is in two of them: what goes over is
 * a copy, and a page keeps every part for as long as somebody plays. Within one thread `stepsOf` of `map/generate.ts` is enough.
 */
import { stepsOf } from "../map/generate";
import type { Built, City, Coast, Ground, Island, Step } from "../map/types";

/** Every field of a part. The compiler misses one that is new. */
type Names<T> = Readonly<Record<keyof T, true>>;
const COAST: Names<Coast> = {
  ...{ index: true, name: true, theme: true, x: true, y: true, shore: true, shoreKind: true },
  ...{ city: true, sand: true, rock: true, drop: true, quays: true, groynes: true, far: true },
  gates: true,
};
const GROUND: Names<Ground> = {
  ...{ index: true, blocks: true, waters: true, crossings: true, districts: true },
  ...{ blockDistrict: true, roads: true, streets: true, transit: true, viaducts: true },
  ...{ station: true, labels: true, walks: true },
};

const only = (island: object, has: (name: string) => boolean) =>
  Object.fromEntries(Object.entries(island).filter(([name]) => has(name)));
const coastOf = (island: Coast) => only(island, (name) => name in COAST) as unknown as Coast;
const groundOf = (island: Ground) => only(island, (name) => name in GROUND) as unknown as Ground;
/** All the rest, so a field that nobody thought of is never lost. */
const builtOf = (island: Built) =>
  only(
    island,
    (name) => name === "index" || !(name in COAST || name in GROUND),
  ) as unknown as Built;

export function* partsOf(city: City): Generator<Step, void> {
  for (const step of stepsOf(city)) {
    if (step.type === "coast") yield { ...step, coasts: step.coasts.map(coastOf) };
    else if (step.type === "ground") yield { ...step, ground: groundOf(step.ground as Island) };
    else if (step.type === "built") yield { ...step, built: builtOf(step.built as Island) };
    else yield step;
  }
}
