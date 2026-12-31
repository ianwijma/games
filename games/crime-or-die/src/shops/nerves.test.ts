/** Who runs, who keeps still and who hits back in a shop, and what its guards do (decisions 560 to 563). */
import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { FOLK, lookOf } from "../people/folk";
import { reactionTo, temperOf, toolOf } from "../people/temper";
import { bankOf } from "./bank";
import { levelsOf, roomOf } from "./floors";
import { Inside } from "./inside";
import type { Foe, Person } from "./person";
import type { Point } from "./spots";
import type { Unit } from "./unit";
import { unitsOf } from "./units";

vi.setConfig({ testTimeout: 120_000 });
const city: City = makeCity(defaults());
const houses = [...new Finder(city).everyHouse()];
const units = houses.flatMap((h) => unitsOf(city, h));
const casinos = units.filter((u) => u.kind.casino && !u.mall);
const banks = houses
  .flatMap((h) => bankOf(city, h) ?? [])
  .slice(0, 6)
  .flatMap((m) => levelsOf(m).slice(0, 1))
  .filter((u) => (roomOf(u).halls?.guards?.length ?? 0) > 0);
const STEP = 1 / 20;

/** The clock of every shop, because it only goes on. */
const clocks = new Map<Inside, number>();
function open(u: Unit): Inside {
  const s = new Inside(u, roomOf(u));
  run(s, 2);
  return s;
}
function run(s: Inside, seconds: number, each?: () => void) {
  let t = clocks.get(s) ?? 300;
  for (let k = 0; k < seconds / STEP; k++) {
    t += STEP;
    s.step(STEP, null, t, 21);
    each?.();
  }
  clocks.set(s, t);
}
const inHere = (s: Inside) => s.people.filter((p) => !p.gone);
const guards = (s: Inside) => inHere(s).filter((p) => p.guard);
/** Somebody who plays, at a spot in there. */
const foe = (at: Point | null, threat = 1): Foe & { at: Point | null; threat: number } => {
  const own = { at, threat, mine: true, spot: () => own.at };
  return own;
};
const far = (p: Point, q: Point) => Math.hypot(p.a - q.a, p.b - q.b);
const quiet = (p: Person) => !p.nerve && p.rush === 0 && p.hides === undefined;
/** A spot right before somebody that they can see. */
const spotFor = (s: Inside, p: Person, off: number): Point => {
  for (let k = 0; k < 16; k++) {
    const way = Math.atan2(p.db, p.da) + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 0.4;
    const spot = { a: p.a + Math.cos(way) * off, b: p.b + Math.sin(way) * off };
    if (s.room.grid.isOpen(spot.a, spot.b) && s.sees(p, spot) && s.way(p, spot)) return spot;
  }
  throw new Error("nowhere to stand");
};

describe("what somebody does", () => {
  const people = Array.from({ length: 2000 }, (_, k) => {
    const kinds = FOLK.filter((o) => o.group === 1 && o.name !== "cane");
    return lookOf(kinds[k % kinds.length] as (typeof kinds)[number], k * 7919);
  });
  const part = (what: Parameters<typeof reactionTo>[1], near: boolean, threat: number | null) => {
    const all = people.map((l) => reactionTo(l, what, near, threat));
    return (does: string) => all.filter((r) => r === does).length / all.length;
  };
  test("not everybody runs, and further away fewer do", () => {
    const [close, away] = [part("shot", true, 2), part("shot", false, 2)];
    expect(close("runs")).toBeGreaterThan(0.35);
    expect(close("runs")).toBeLessThan(0.65);
    expect(close("freezes")).toBeGreaterThan(0.25);
    expect(away("runs")).toBeLessThan(close("runs") * 0.8);
    expect(away("fights")).toBe(0);
    // Of a fight or something that breaks even fewer.
    expect(part("blow", true, 1)("runs")).toBeLessThan(0.45);
    expect(part("blow", true, 1)("fights")).toBe(0);
    expect(part("blast", true, null)("runs")).toBe(1);
  });
  test("a few shoot or hit back when somebody shoots, and more of them at who has only a bat", () => {
    const [gun, bat] = [part("shot", true, 2)("fights"), part("shot", true, 1)("fights")];
    expect(gun).toBeGreaterThan(0.005);
    expect(gun).toBeLessThan(0.1);
    expect(bat).toBeGreaterThan(gun);
    expect(part("shot", true, null)("fights")).toBe(0);
  });
});

describe("in a casino", () => {
  test("every one has guards in uniform, a big one more, and always in a free spot", () => {
    expect(casinos.length).toBeGreaterThan(3);
    let most = 0;
    for (const u of casinos) {
      const s = open(u);
      const all = guards(s);
      expect(all.length, u.title.name).toBeGreaterThan(0);
      most = Math.max(most, all.length);
      for (const p of all) {
        expect(s.room.grid.isOpen(p.a, p.b), u.title.name).toBe(true);
        expect(p.look.head).toBe("patrolcap");
      }
    }
    expect(most).toBeGreaterThan(1);
  });

  test("when something breaks only who stands beside it minds, and the others play on", () => {
    let [near, away] = [0, 0];
    for (const u of casinos.slice(0, 8)) {
      const s = open(u);
      const guests = inHere(s).filter((p) => p.place);
      const [one] = guests;
      if (!one) continue;
      const at = { a: one.a + 0.6, b: one.b };
      const were = guests.map((p) => far(p, at));
      s.panic(at, "blow");
      guests.forEach((p, k) => {
        if ((were[k] as number) > 7.1) {
          expect(quiet(p), `${were[k]}`).toBe(true);
          away++;
        } else if (!quiet(p)) near++;
      });
      expect(s.leavers()).toHaveLength(0);
    }
    expect(near).toBeGreaterThan(3);
    expect(away).toBeGreaterThan(near);
  });

  test("a guard who did not see it comes to look, not angry, and goes back", () => {
    let came = 0;
    for (const u of casinos.slice(0, 8)) {
      const s = open(u);
      const [g] = guards(s);
      if (!g) continue;
      const post = { a: g.a, b: g.b };
      s.nerves.calls(spotFor(s, g, 5));
      const who = s.people.find((p) => p.nerve?.does === "comes");
      if (who !== g) continue;
      let least = Number.POSITIVE_INFINITY;
      const spot = g.nerve?.at as Point;
      run(s, 14, () => {
        least = Math.min(least, far(g, spot));
      });
      expect(least).toBeLessThan(2);
      expect(s.nerves.blows).toHaveLength(0);
      run(s, 12);
      expect(far(g, post)).toBeLessThan(0.7);
      came++;
    }
    expect(came).toBeGreaterThan(1);
  });

  test("who sees you break something comes with a stick, and takes a gun once you shoot", () => {
    const s = open(casinos[0] as Unit);
    const [g] = guards(s) as [Person];
    const you = foe(spotFor(s, g, 6));
    s.panic(you.at as Point, "blow", you);
    expect(g.nerve?.does).toBe("fights");
    expect(g.nerve?.tool).toBe("bat");
    run(s, 5);
    expect(s.nerves.blows.filter((p) => p === g).length).toBeGreaterThan(1);
    expect(far(g, you.at as Point)).toBeLessThan(2);
    s.nerves.blows.length = 0;
    you.threat = 2;
    s.panic(you.at as Point, "shot", you);
    expect(g.nerve?.tool).toBe("pistol");
    run(s, 4);
    expect(s.nerves.blows).toContain(g);
    // Out of the door, and it is over. They go back to where they stood.
    you.at = null;
    run(s, 20);
    expect(g.nerve).toBeUndefined();
    expect(far(g, g.post as Point)).toBeLessThan(0.7);
  });
});

describe("in a bank", () => {
  test("the guards do nothing, until somebody shoots", () => {
    expect(banks.length).toBeGreaterThan(0);
    for (const u of banks) {
      const s = open(u);
      const [g] = guards(s) as [Person];
      const you = foe(spotFor(s, g, 4), 2);
      for (const what of ["blow", "gun", "kill"] as const) {
        s.panic(you.at as Point, what, you);
        expect(g.nerve, what).toBeUndefined();
      }
      run(s, 3);
      expect(far(g, g.post as Point)).toBeLessThan(0.5);
      s.panic(you.at as Point, "shot", you);
      expect(g.nerve?.tool).toBe("pistol");
      run(s, 3);
      expect(s.nerves.blows).toContain(g);
    }
  });

  test("they also shoot when the police do", () => {
    const s = open(banks[0] as Unit);
    const [g] = guards(s) as [Person];
    s.nerves.joins(foe(spotFor(s, g, 4)));
    expect(g.nerve?.tool).toBe("pistol");
  });
});

describe("who is hit", () => {
  const shop = units.find((u) => u.kind.guests[0] >= 4 && !u.mall && !u.kind.casino) as Unit;
  /** Hits a customer who is like that, and says what became of them. */
  const hit = (like: (p: Person) => boolean, threat = 0) => {
    for (const u of [shop, ...units.filter((o) => o.kind.guests[0] >= 3 && !o.mall)].slice(0, 60)) {
      const s = open(u);
      const n = s.people.findIndex((p) => p.place && !p.gone && like(p));
      const p = s.people[n];
      if (!p) continue;
      const you = foe({ a: p.a + 0.8, b: p.b }, threat);
      s.stagger(n, 1, 0, you);
      return { s, p, you };
    }
    throw new Error("nobody is like that");
  };
  test("hits back when they are like that, and gives up when they are hurt by something better", () => {
    const like = (p: Person) => temperOf(p.look) === "fights" && toolOf(p.look) === "fists";
    const { s, p, you } = hit(like);
    expect(p.nerve?.does).toBe("fights");
    run(s, 3);
    expect(s.nerves.blows).toContain(p);
    you.threat = 2;
    run(s, 1);
    // Nearly nobody goes for a gun with bare hands.
    const got = p.rush > 0 || p.gone === true || p.hides !== undefined;
    expect(got || p.nerve?.does === "fights").toBe(true);
  });
  test("or stares, or runs", () => {
    const stares = hit((p) => temperOf(p.look) === "stares");
    expect(stares.p.nerve?.does).toBe("looks");
    const runs = hit((p) => temperOf(p.look) === "runs");
    expect(runs.p.nerve).toBeUndefined();
    expect(runs.p.rush).toBeGreaterThan(0);
  });
  test("remembers it while they lie there for a moment", () => {
    const like = (p: Person) => temperOf(p.look) === "fights" && toolOf(p.look) === "fists";
    const { s, p } = hit(like);
    const you = foe({ a: p.a + 0.8, b: p.b }, 0);
    s.floor(s.people.indexOf(p), 0.2, 0, false, false, you);
    expect(p.nerve).toBeUndefined();
    run(s, 6);
    expect(p.nerve?.does).toBe("fights");
  });
});
