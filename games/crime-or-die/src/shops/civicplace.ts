/**
 * Where the things of a drawing stand: which way they look, how close to the wall behind them, and in which room. Walls
 * are thinner than their signs, so whatever has its back to one moves up to it. No screen.
 */
import type { CivicSite } from "./buildingsites";
import type { FloorPlan, Sign, Way } from "./civicplan";
import { DOORS } from "./civicsite";
import { SOLID } from "./civicwalk";
import { THICK } from "./civicwalls";
import { type Fit, type Patch, type Plan, patchesOf } from "./plan";
import type { Rect, Turn } from "./spots";

/** Which way a direction of the drawing goes in the room. */
export function headingOf(way: Way, mirror: boolean): [da: number, db: number] {
  if (way === "^") return [0, 1];
  if (way === "v") return [0, -1];
  return [(way === ">") === mirror ? 1 : -1, 0];
}
function turnOf(way: Way, mirror: boolean): Turn {
  const [da, db] = headingOf(way, mirror);
  if (db !== 0) return db < 0 ? 0 : 2;
  return da > 0 ? 1 : 3;
}
/** Its right end at the right of the drawing. One that stands across has its right end at the back. */
const alongTurn = (r: Rect, mirror: boolean): Turn =>
  r.a1 - r.a0 >= r.b1 - r.b0 - 0.2 ? (mirror ? 0 : 2) : 1;

export const plain = ({ a0, a1, b0, b1 }: Rect): Rect => ({ a0, a1, b0, b1 });
const inset = (r: Rect, less: number): Rect => ({
  a0: r.a0 + less,
  a1: r.a1 - less,
  b0: r.b0 + less,
  b1: r.b1 - less,
});
/** A thin wall in the middle of its place. */
export function thin(r: Rect, thick: number, flat: boolean): Rect {
  const [a, b] = [(r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2];
  if (flat) return { a0: r.a0, a1: r.a1, b0: b - thick / 2, b1: b + thick / 2 };
  return { a0: a - thick / 2, a1: a + thick / 2, b0: r.b0, b1: r.b1 };
}
/** At its back, so deep. */
function against(own: Rect, turn: Turn, deep: number): Rect {
  if (turn === 0) return { ...own, b0: own.b1 - deep };
  if (turn === 2) return { ...own, b1: own.b0 + deep };
  return turn === 1 ? { ...own, a1: own.a0 + deep } : { ...own, a0: own.a1 - deep };
}
/** So many pieces of the same size, one after the other along it, or beside each other. */
function pieces(r: Rect, count: number, alongA: boolean): Rect[] {
  const each = (alongA ? r.a1 - r.a0 : r.b1 - r.b0) / count;
  return Array.from({ length: count }, (_, k) =>
    alongA
      ? { ...r, a0: r.a0 + k * each, a1: r.a0 + (k + 1) * each }
      : { ...r, b0: r.b0 + k * each, b1: r.b0 + (k + 1) * each },
  );
}

/** One floor in one building, and where on it something is. */
export class Places {
  constructor(
    private readonly plan: Plan,
    private readonly site: CivicSite,
  ) {}
  readonly char = (line: number, column: number): string => this.plan[line]?.[column] ?? " ";

  /** How many signs long and high it is on the drawing. */
  cellsOf(p: Patch): [long: number, high: number] {
    const { plan, site } = this;
    return [
      Math.round(((p.a1 - p.a0) * (plan[0]?.length ?? 1)) / site.wide),
      Math.round(((p.b1 - p.b0) * plan.length) / site.deep),
    ];
  }
  /** Whether what stands there is a piece of a wall along the front, and not of one that goes inwards. */
  isFlat(p: Patch): boolean {
    const [long, high] = this.cellsOf(p);
    if (long !== high) return long > high;
    const wall = (column: number) => (SOLID + DOORS).includes(this.char(p.line, column));
    return wall(p.column - 1) || wall(p.column + long);
  }

  /** Every piece this is made of, which way they look, and how far they moved up to the wall. */
  stand(p: Patch, sign: Sign): { turn: Turn; pieces: Rect[]; moved: [da: number, db: number] } {
    const { mirror } = this.site;
    const back = sign.look ? turnOf(sign.look, mirror) : this.backTurn(p, sign.ends);
    const [da, db] = this.toWall(p, back);
    const own = { a0: p.a0 + da, a1: p.a1 + da, b0: p.b0 + db, b1: p.b1 + db };
    const [long, high] = this.cellsOf(p);
    const turn = sign.along ? alongTurn(p, mirror) : back;
    const out = (sign.flat && long >= high ? pieces(own, high, false) : [own]).flatMap((r) => {
      const place = inset(r, 0.04);
      const slim = sign.slim ? against(place, turn, sign.slim) : place;
      if (!sign.every) return [slim];
      const most = Math.max(long, high);
      return pieces(slim, Math.max(1, Math.round(most / sign.every)), long >= high);
    });
    return { turn, pieces: out, moved: [da, db] };
  }

  /**
   * Away from the side with the most wall. A long thing only looks away from one of its long sides, or, when its back is
   * one of its `ends`, from a short one.
   */
  private backTurn(p: Patch, ends = false): Turn {
    const { char } = this;
    const [long, high] = this.cellsOf(p);
    const part = (count: number, at: (k: number) => string) => {
      let walls = 0;
      for (let k = 0; k < count; k++) if (SOLID.includes(at(k))) walls++;
      return walls / count;
    };
    const sides: { way: Way; share: number; flat: boolean }[] = [
      { way: "v", share: part(long, (k) => char(p.line - 1, p.column + k)), flat: true },
      { way: "^", share: part(long, (k) => char(p.line + high, p.column + k)), flat: true },
      { way: ">", share: part(high, (k) => char(p.line + k, p.column - 1)), flat: false },
      { way: "<", share: part(high, (k) => char(p.line + k, p.column + long)), flat: false },
    ];
    const fits = sides.filter((s) => long === high || (s.flat === long > high) !== ends);
    const [best] = fits.sort((s, t) => t.share - s.share);
    return turnOf(best?.way ?? "v", this.site.mirror);
  }

  /** How many metres there are between the back of a thing and the wall behind it. */
  private toWall(p: Patch, turn: Turn): [da: number, db: number] {
    const { char, plan, site } = this;
    const [long, high] = this.cellsOf(p);
    const [da, db] = turn % 2 === 0 ? [0, turn === 0 ? 1 : -1] : [turn === 1 ? -1 : 1, 0];
    const right = da * (site.mirror ? 1 : -1);
    const at = (far: number): string => {
      if (db !== 0) return char(db > 0 ? p.line - far : p.line + high - 1 + far, p.column);
      return char(p.line, right > 0 ? p.column + long - 1 + far : p.column - far);
    };
    if (!"#=".includes(at(1))) return [0, 0];
    // An outer wall lies along the edge of the building.
    const gap = at(2) === " " ? 1 - THICK : (1 - THICK) / 2;
    return [(da * gap * site.wide) / (plan[0]?.length ?? 1), (db * gap * site.deep) / plan.length];
  }
}

/** Which room every spot of a floor belongs to: everything between walls and doors round its name. */
export function nameRooms(plan: Plan, { rooms }: FloorPlan, site: CivicSite, fit: Fit) {
  const { lines, columns } = fit;
  const across = plan[0]?.length ?? 1;
  /** For every sign the number of its room, from 1. */
  const own = new Uint8Array(across * plan.length);
  const shut = SOLID + DOORS;
  rooms.forEach(([line, column], n) => {
    // A narrow or shallow building does not have all of them.
    const [l, c] = [lines.indexOf(line), columns.indexOf(column)];
    const queue = l < 0 || c < 0 ? [] : [l * across + c];
    for (let head = 0; head < queue.length; head++) {
      const at = queue[head] as number;
      const what = plan[Math.floor(at / across)]?.[at % across];
      if (what === undefined || own[at] !== 0 || shut.includes(what)) continue;
      own[at] = n + 1;
      queue.push(at + across, at - across, at + 1, at - 1);
    }
  });
  // The floor of every room at once, as a drawing with a letter for each.
  const letter = (n: number) => String.fromCharCode(0x100 + n);
  const text = plan.map((line, l) =>
    [...line].map((_, c) => letter(own[l * across + c] as number)).join(""),
  );
  const floors = rooms.map(([, , name, zone]) => ({ name, zone, rects: [] as Rect[] }));
  // The walls are thinner than their signs, so the floor goes on to the middle of them.
  const [a, b] = [site.wide / across / 2, site.deep / plan.length / 2];
  for (const r of patchesOf(text, site, rooms.map((_, n) => letter(n + 1)).join(""))) {
    const grown = { a0: r.a0 - a, a1: r.a1 + a, b0: r.b0 - b, b1: r.b1 + b };
    floors[r.what.charCodeAt(0) - 0x101]?.rects.push(grown);
  }
  const at = (line: number, column: number) => {
    const inside = line >= 0 && line < plan.length && column >= 0 && column < across;
    return inside ? (floors[(own[line * across + column] as number) - 1] ?? null) : null;
  };
  return {
    floors,
    at: (line: number, column: number) => at(line, column)?.name ?? null,
    zoneAt: (line: number, column: number) => at(line, column)?.zone ?? null,
  };
}
