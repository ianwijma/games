/**
 * Step 3b: a second city or a few towns on an island that is big enough. Each has a core of its own with
 * its own streets of houses round it, open land between it and the big city, and a highway that joins
 * the two. See docs/crime-or-die/research/45.
 */
import type { Plan } from "./islands";
import { edgeOf } from "./mainroads";
import { clamp, cos, Rng, sin, TAU } from "./num";
import { type CutLine, split } from "./poly";
import { numberOf, type Settings } from "./settings";
import { ROAD } from "./types";

export interface Town {
  name: string;
  /** A city has a small downtown, a rich and a poor side and works of its own. A town has an old core. */
  city: boolean;
  /** Its middle on the map before it is bent, and how far its houses reach. */
  x: number;
  y: number;
  r: number;
  /** Where its rich side lies. The poor side is across. */
  rich: number;
}

const FIRST =
  "Ash Bell Cold Dun Elder Fern Grey Hollow Iron Lark Moss North Oak Pell Red Salt Thorn".split(
    " ",
  );
const LAST = "bridge bury combe field ford gate ham mere mill stead ton wick".split(" ");

/** How many metres an island needs from its middle to the water for a town, and for a second city. */
const [FOR_TOWN, FOR_CITY] = [950, 1300];
/** Metres of open land round a town, as a part of how far it reaches. */
export const BELT = 0.5;

/** What an island gets: a second city, and how many towns. */
function wanted(settings: Settings, plan: Plan, rng: Rng): { city: boolean; towns: number } {
  const chosen = String(settings["more-centres"]);
  const none = { city: false, towns: 0 };
  const roll = rng.next();
  if (plan.theme >= 0 || chosen === "none" || plan.mean < FOR_TOWN) return none;
  if (chosen === "city") return { city: true, towns: 0 };
  if (chosen === "towns") return { city: false, towns: plan.mean > FOR_CITY ? 2 : 1 };
  if (chosen === "both") return { city: true, towns: 1 };
  if (plan.mean < FOR_CITY) return roll < 0.45 ? { city: false, towns: 1 } : none;
  if (roll < 0.4) return { city: true, towns: 0 };
  if (roll < 0.55) return { city: true, towns: 1 };
  if (roll < 0.85) return { city: false, towns: roll < 0.7 ? 1 : 2 };
  return none;
}

/** Finds the spots, as far from downtown and from each other as they go. */
export function pickTowns(settings: Settings, plan: Plan, seed: number): Town[] {
  const rng = new Rng(seed, 25, plan.index);
  const { city, towns } = wanted(settings, plan, rng);
  const edge = edgeOf(plan);
  const cbd = Math.sqrt(numberOf(settings, "downtown-share") / 100) * plan.mean;
  const core = Math.max(cbd, plan.roads.loop) + 250;
  const names = new Set<string>();
  const out: Town[] = [];
  for (let n = 0; n < (city ? 1 : 0) + towns; n++) {
    const big = city && n === 0;
    const r = Math.max(300, plan.mean * (big ? 0.36 : 0.24));
    let [best, most]: [Town | null, number] = [null, 0];
    const name = nameOf(rng, names);
    for (let k = 0; k < 72; k++) {
      const angle = (k / 72) * TAU;
      for (const far of [0.5, 0.58, 0.66, 0.74]) {
        const d = edge(angle) * far;
        const [x, y] = [plan.x + cos(angle) * d, plan.y + sin(angle) * d];
        // Room for its houses up to the coast, and for open land on the side of the city.
        if (edge(angle) - d < r * 0.6 || d < core + r * (1 + BELT * 0.6)) continue;
        const between = out.map((t) => apart(t.x - x, t.y - y) - (t.r + r) * (1 + BELT * 0.6));
        if (between.some((free) => free < 0)) continue;
        const wet = plan.routes.some((route) =>
          route.x.some((rx, i) => apart(rx - x, (route.y[i] as number) - y) < r * 0.45),
        );
        if (wet) continue;
        const score = Math.min(d, ...between.map((free) => free + r * 2)) / plan.mean;
        const total = score + rng.range(0, 0.22);
        if (total > most) [best, most] = [{ name, city: big, x, y, r, rich: 0 }, total];
      }
    }
    const rich = rng.range(0, TAU);
    if (best) out.push({ ...best, rich });
  }
  return out;
}

const apart = (x: number, y: number): number => Math.sqrt(x * x + y * y);

function nameOf(rng: Rng, taken: Set<string>): string {
  for (let i = 0; i < 40; i++) {
    const name = `${FIRST[rng.int(FIRST.length)]}${LAST[rng.int(LAST.length)]}`;
    if (taken.has(name)) continue;
    taken.add(name);
    return name;
  }
  return "Newtown";
}

/**
 * The highway from coast to coast that joins downtown and a town. It runs beside both cores, not through
 * them, and in a wide bend from the one to the other.
 */
function joining(settings: Settings, plan: Plan, town: Town): CutLine {
  const [ex, ey] = [town.x - plan.x, town.y - plan.y];
  const long = apart(ex, ey);
  const [ux, uy] = [ex / long, ey / long];
  const cbd = Math.sqrt(numberOf(settings, "downtown-share") / 100) * plan.mean;
  // A loop round downtown is a highway already, so there it crosses that one at a good angle.
  const beside = plan.roads.loop > 0 ? plan.roads.loop * 0.5 : cbd * 1.1;
  const side = sin(town.rich) > 0 ? 1 : -1;
  const line: CutLine = { x: [], y: [], left: [], right: [] };
  const reach = plan.mean * 3;
  const steps = Math.round((reach * 2 + long) / 60);
  for (let k = 0; k <= steps; k++) {
    const s = -reach + ((reach * 2 + long) * k) / steps;
    const t = clamp(s / long, 0, 1);
    const off = side * (beside + (town.r * 0.5 - beside) * t * t * (3 - 2 * t));
    line.x.push(plan.x + ux * s - uy * off);
    line.y.push(plan.y + uy * s + ux * off);
    line.left.push(ROAD.highway);
    line.right.push(ROAD.highway);
  }
  return line;
}

/** Puts the highway between the big city and its towns in the plan of the roads. */
export function joinTowns(settings: Settings, plan: Plan) {
  if (["none", "main-street", "islet"].includes(plan.roads.kind)) return;
  // One is enough: the next town lies on the roads out of the city. The second city goes first.
  const [first] = plan.towns;
  if (!first) return;
  const line = joining(settings, plan, first);
  plan.roads.shapes = plan.roads.shapes.flatMap((p) => split(p, line));
}
