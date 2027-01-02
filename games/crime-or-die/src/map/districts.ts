/**
 * Step 5b: big blocks of one zone that lie together become a district, with a name, a theme and one
 * landmark. A theme comes up twice on an island at most, and never next to itself.
 */
import { dryWords, needsSea } from "./inland";
import { Rng } from "./num";
import type { Plan } from "./plan";
import { area, centroid, type Poly } from "./poly";
import { AIRPORT, numberOf, PARKS, type Settings, ZONES } from "./settings";
import { AGAIN, THEMES, TRAITS } from "./themes";

export interface Quarter {
  name: string;
  zone: number;
  /** A place in `THEMES`, or -1 for a plain district. */
  theme: number;
  /** The big blocks it is made of. */
  cells: number[];
  /** The middle, on the map before it is bent. */
  x: number;
  y: number;
  /** The big block its landmark stands on. */
  heart: number;
}

const NONE = -1;
/** From one name in the list to the next. A prime, so every name comes up before one comes back. */
const STRIDE = 89;

/** Which big blocks lie next to each other, over a main road. */
function neighbours(cells: Poly[], at: (x: number, y: number) => number): Set<number>[] {
  const next = cells.map(() => new Set<number>());
  cells.forEach((p, i) => {
    const n = p.x.length;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const [ax, ay] = [p.x[k] as number, p.y[k] as number];
      const [ex, ey] = [(p.x[j] as number) - ax, (p.y[j] as number) - ay];
      const len = Math.sqrt(ex * ex + ey * ey);
      if (len < 60) continue;
      for (const t of [0.25, 0.5, 0.75]) {
        // Rivers and highways are wide, so a second look further away.
        for (const off of [18, 60]) {
          const o = at(ax + ex * t + (ey / len) * off, ay + ey * t - (ex / len) * off);
          if (o < 0 || o === i) continue;
          next[i]?.add(o);
          next[o]?.add(i);
          break;
        }
      }
    }
  });
  return next;
}

/** Cuts the blocks of one zone into groups that hang together, each about as big as wanted. */
function group(
  members: number[],
  next: Set<number>[],
  sizes: number[],
  spots: [number, number][],
  wanted: number,
): number[][] {
  const left = new Set(members);
  const out: number[][] = [];
  for (const first of members) {
    if (!left.has(first)) continue;
    // Everything that hangs together with this one.
    const whole = [first];
    left.delete(first);
    for (const i of whole) {
      for (const o of next[i] as Set<number>) {
        if (!left.has(o)) continue;
        left.delete(o);
        whole.push(o);
      }
    }
    const total = whole.reduce((sum, i) => sum + (sizes[i] as number), 0);
    const count = Math.max(1, Math.min(whole.length, Math.round(total / wanted)));
    // Seeds as far from each other as they go, and every block to the closest one.
    const far = (a: number, b: number) => {
      const [p, q] = [spots[a] as [number, number], spots[b] as [number, number]];
      return (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]);
    };
    const seeds = [whole[0] as number];
    while (seeds.length < count) {
      let best = -1;
      let most = -1;
      for (const i of whole) {
        const d = Math.min(...seeds.map((s) => far(i, s)));
        if (d > most) [best, most] = [i, d];
      }
      seeds.push(best);
    }
    const groups = seeds.map((): number[] => []);
    for (const i of whole) {
      let best = 0;
      seeds.forEach((s, k) => {
        if (far(i, s) < far(i, seeds[best] as number)) best = k;
      });
      groups[best]?.push(i);
    }
    out.push(...groups.filter((g) => g.length > 0));
  }
  return out;
}

export function layDistricts(
  settings: Settings,
  plan: Plan,
  cells: Poly[],
  zones: Uint8Array,
  at: (x: number, y: number) => number,
  seed: number,
): { quarters: Quarter[]; of: Int16Array } {
  const of = new Int16Array(cells.length).fill(NONE);
  if (cells.length === 0) return { quarters: [], of };
  const rng = new Rng(seed, 60, plan.index);
  const wanted = numberOf(settings, "district-size") * 1e6;
  const themed = numberOf(settings, "district-themes");
  const next = neighbours(cells, at);
  const sizes = cells.map(area);
  const spots = cells.map(centroid) as [number, number][];
  const quarters: Quarter[] = [];
  ZONES.forEach((_, zone) => {
    if (zone === AIRPORT) return;
    const members = [...zones.keys()].filter((i) => zones[i] === zone);
    for (const own of group(members, next, sizes, spots, wanted)) {
      const total = own.reduce((sum, i) => sum + (sizes[i] as number), 0);
      const mean = (k: 0 | 1) =>
        own.reduce((sum, i) => sum + (spots[i] as [number, number])[k] * (sizes[i] as number), 0) /
        total;
      const [x, y] = [mean(0), mean(1)];
      // The landmark stands near the middle, on a block with some room.
      let heart = own[0] as number;
      let least = Infinity;
      for (const i of own) {
        const [cx, cy] = spots[i] as [number, number];
        const d = Math.sqrt((cx - x) * (cx - x) + (cy - y) * (cy - y));
        let score = d - Math.sqrt(sizes[i] as number) * 0.7;
        // Two landmarks next to each other do not tell you where you are.
        for (const other of quarters) {
          const [ox, oy] = spots[other.heart] as [number, number];
          const gap = Math.sqrt((cx - ox) * (cx - ox) + (cy - oy) * (cy - oy));
          score += Math.max(0, 640 - gap) * 1.5;
        }
        if (score < least) [least, heart] = [score, i];
      }
      for (const i of own) of[i] = quarters.length;
      quarters.push({ name: "", zone, theme: NONE, cells: own, x, y, heart });
    }
  });

  // The big ones choose first, so a small one never takes the only theme that fits.
  const order = [...quarters.keys()].sort((a, b) => {
    const size = (q: number) =>
      (quarters[q] as Quarter).cells.reduce((sum, i) => sum + (sizes[i] as number), 0);
    return size(b) - size(a) || a - b;
  });
  const used = THEMES.map(() => 0);
  for (const q of order) {
    const me = quarters[q] as Quarter;
    const roll = rng.next() * 100;
    const pick = rng.next();
    if (me.zone === PARKS || plan.theme >= 0 || roll >= themed) continue;
    const beside = new Set<number>();
    for (const i of me.cells) {
      for (const o of next[i] as Set<number>) {
        const other = quarters[of[o] as number];
        if (other && other !== me) beside.add(other.theme);
      }
    }
    const zone = ZONES[me.zone] as (typeof ZONES)[number];
    const room = Math.sqrt(sizes[me.heart] as number);
    // A racecourse or a pit needs flat ground.
    const { hill } = plan;
    const [hx, hy] = spots[me.heart] as [number, number];
    const reach = hill ? Math.max(hill.along, hill.deep) : 0;
    const steep =
      hill && (hx - hill.x) * (hx - hill.x) + (hy - hill.y) * (hy - hill.y) < reach * reach;
    const weights = THEMES.map((t, k) => {
      // One racecourse is enough for an island.
      if (beside.has(k) || (used[k] as number) >= (t.big ? 1 : 2)) return 0;
      if (t.big && (room < 330 || steep)) return 0;
      if (plan.gates && needsSea(t)) return 0;
      return (t.zones[zone] ?? 0) / (1 + 5 * (used[k] as number));
    });
    let left = pick * weights.reduce((a, b) => a + b, 0);
    for (let k = 0; k < weights.length; k++) {
      left -= weights[k] as number;
      if (left >= 0 || weights[k] === 0) continue;
      me.theme = k;
      (used[k] as number)++;
      break;
    }
  }

  // Names never come back on a map: every district of every island has its own number.
  const plain: Partial<Record<number, string>> = {
    [PARKS]: "Park Common Woods Gardens",
    [ZONES.indexOf("suburbs")]: "Hill Side End Grove Lea",
    [ZONES.indexOf("industry")]: "Works Yards Mills Dock",
    [ZONES.indexOf("countryside")]: "Fields Farm Vale Acres",
  };
  const start = new Rng(seed, 61).int(TRAITS.length);
  const islands = numberOf(settings, "island-count") + numberOf(settings, "islet-count");
  quarters.forEach((q, k) => {
    const number = plan.index + k * islands;
    const trait = TRAITS[(start + number * STRIDE) % TRAITS.length] as string;
    const all = (THEMES[q.theme]?.words ?? plain[q.zone] ?? "Side Cross Corner End Hill").split(
      " ",
    );
    const words = plan.gates ? dryWords(all) : all;
    const round = Math.floor(number / TRAITS.length);
    const again = round === 0 ? "" : `${AGAIN[(round - 1) % AGAIN.length]} `;
    q.name = `${again}${trait} ${words[rng.int(words.length)]}`;
  });
  return { quarters, of };
}
