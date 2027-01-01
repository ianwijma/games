/** The water between this island and the next ones, for lines that go on over there. */
import type { Point } from "../extras";
import type { Plan } from "../plan";
import { ROAD } from "../types";
import { systemsOf } from "./input";
import type { Planner } from "./planner";

/**
 * The straits to the next big islands: where the bridge lands here, and the middle of the water. When
 * both sides have a metro, also how deep its tunnel lies, or else 0. Both islands work out the same
 * depth, and no other line lies at that depth on either of them. The depth right below the street is
 * kept free for a line that stays on the island.
 */
export function straitsOf(
  planner: Planner,
): { head: Point; half: Point; other: Plan; layer: number }[] {
  const { bridges, plan, plans, settings, seed } = planner.o;
  const taken = plans.map((p) =>
    systemsOf(settings, seed, p).includes("metro") ? new Set([0]) : null,
  );
  const seen = new Set<string>();
  return bridges.flatMap(({ from, to, line, road }) => {
    const key = `${Math.min(from, to)} ${Math.max(from, to)}`;
    if (road !== ROAD.highway || seen.has(key)) return [];
    seen.add(key);
    const [here, there] = [taken[from], taken[to]];
    let layer = 0;
    if (here && there) {
      do layer++;
      while (here.has(layer) || there.has(layer));
      here.add(layer);
      there.add(layer);
    }
    if (from !== plan.index && to !== plan.index) return [];
    const n = line.length / 3;
    const at = (i: number): Point => [line[i * 3] as number, line[i * 3 + 1] as number];
    const head = at(from === plan.index ? 0 : n - 1);
    const other = plans[from === plan.index ? to : from] as Plan;
    return [{ head, half: at(Math.floor(n / 2)), other, layer }];
  });
}
