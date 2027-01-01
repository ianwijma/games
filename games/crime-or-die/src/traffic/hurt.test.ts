/**
 * What people on the street do when somebody hurts or scares them, step by step, as it was on the day somebody stored it. Each story puts
 * them where something only just counts and where it just does not: the hardest push that is no hit, the last metre from which they run.
 *
 * `people.test.ts` says what has to be true of it. Red here means that the same blow gives another evening.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { FOLK, lookOf } from "../people/folk";
import type { Kind, Look } from "../people/look";
import { dares, reactionTo, type Trouble, temperOf, toolOf } from "../people/temper";
import { PLAIN, testSpot } from "../play/testspot";
import { Body } from "./body";
import { Flow } from "./flow";
import { codeOf, filmOf, stateOf } from "./testfilm";
import type { Foe, State, Walker } from "./walker";

vi.setConfig({ testTimeout: 60_000 });
const holds = pinsIn(new URL("./hurt.json", import.meta.url));
const city = makeCity({ ...defaults(), ...PLAIN });
const { x, y } = testSpot(city);
const kindOf = (name: string) => FOLK.find((k) => k.name === name) as Kind;

/** The first one of a kind of whom this is true. */
function somebody(name: string, is: (look: Look) => boolean = () => true): Look {
  for (let i = 1; i < 20_000; i++) {
    const look = lookOf(kindOf(name), i * 7919);
    if (is(look)) return look;
  }
  throw new Error(`Nobody of ${name} is like that`);
}
const RUNS = somebody("walker", (l) => temperOf(l) === "runs");
const STARES = somebody("walker", (l) => temperOf(l) === "stares");
/** Goes for you with their fists, and not when you have something better. */
const FISTS = somebody(
  "walker",
  (l) => temperOf(l) === "fights" && toolOf(l) === "fists" && !dares(l, 1),
);
const BAT = somebody("walker", (l) => temperOf(l) === "fights" && toolOf(l) === "bat");
const GUN = somebody(
  "walker",
  (l) => temperOf(l) === "fights" && toolOf(l) === "pistol" && dares(l, 2),
);
const BLIND = somebody("cane", (l) => temperOf(l) === "fights");
/** Keep still where others run: right beside it, and only from further away. */
const FROZEN = somebody("walker", (l) => {
  return temperOf(l) === "runs" && reactionTo(l, "shot", true, null) === "freezes";
});
const ALL = [RUNS, STARES, FISTS, BAT, GUN, BLIND, FROZEN];

/** A street with nobody in it, and what the people tell the town. */
function street() {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  flow.advance(100, { x0: x - 60, y0: y - 60, x1: x + 60, y1: y + 60 });
  // Enough for a street with people, and too few for anybody to come by.
  flow.walkers = 1e-9;
  const { people } = flow;
  people.walkers = [];
  const told: unknown[] = [];
  people.onBlow = (w) => told.push(["blow", w.id, flow.now]);
  people.onHurt = (w, vx, vy) => told.push(["hurt", w.id, vx, vy]);
  people.onClash = (w, vx, vy) => told.push(["clash", w.id, vx, vy]);
  let last = 0;
  /** Puts somebody there, on their way over the pavement. */
  const puts = (look: Look, dx: number, dy: number, more: Partial<Walker> = {}): Walker => {
    const w = people.join(x + dx, y + dy, look, ++last);
    if (!w) throw new Error("No pavement here");
    return Object.assign(w, { state: "walk" }, more);
  };
  return { flow, people, told, puts };
}
/** On a zebra or before one, as far as somebody has to let it go. */
function onZebra(flow: Flow, w: Walker) {
  const crossing = {} as NonNullable<Walker["crossing"]>;
  Object.assign(w, { crossing, zebra: {} });
  return vi.spyOn(flow.junctions, "leave").mockImplementation(() => {});
}
const foeAt = (dx: number, dy: number, more: Partial<Foe> = {}): Foe => ({
  ...{ hero: { x: x + dx, y: y + dy, h: 0 }, fair: true, threat: 0 },
  ...more,
});

describe("somebody is hit", () => {
  test("how hard it has to be, how far they fly, and who gets up again", () => {
    const { flow, people, told, puts } = street();
    const says: boolean[] = [];
    let k = 0;
    for (const v of [2.9, 3, 4.9, 5, 6.9, 12, 19, 21, 30]) {
      for (const [soft, blow] of [
        [false, null],
        [true, null],
        [false, true],
        [false, false],
      ] as const) {
        const w = puts(ALL[k % ALL.length] as Look, (k % 9) * 12 - 48, (k >> 3) * 12 - 24);
        k++;
        says.push(people.hit(w, v * 0.8, v * 0.6, soft, blow));
      }
    }
    holds("hit", codeOf([says, told, filmOf(flow, 90), told]));
  });

  test("not twice for the same person, and not who lies there already", () => {
    const { flow, people, told, puts } = street();
    const w = puts(RUNS, 0, 0);
    expect(people.hit(w, 4, 0)).toBe(true);
    expect(people.hit(w, 4, 0)).toBe(false);
    expect(told).toHaveLength(1);
    for (let i = 0; i < 80; i++) filmOf(flow, 1);
    expect(["fly", "lie"]).not.toContain(w.state);
    expect(w.paid).toBeGreaterThan(0);
    expect(people.hit(w, 4, 0)).toBe(false);
    expect(told).toHaveLength(2);
    Object.assign(w, { state: "lie" });
    expect(people.hit(w, 9, 0, false, true)).toBe(false);
    expect(told).toHaveLength(2);
  });

  test("lets go of the zebra they were on, and forgets that they were dazed", () => {
    const { flow, people, puts } = street();
    const w = puts(RUNS, 0, 0, { dazed: true });
    const leave = onZebra(flow, w);
    people.hit(w, 6, 0);
    expect(leave).toHaveBeenCalledTimes(1);
    expect([w.crossing, w.zebra, w.dazed]).toEqual([null, null, false]);
  });

  test("who flies into others takes them along", () => {
    const story = (v: number, more: Partial<Walker>, soft = false) => {
      const { flow, people, told, puts } = street();
      const w = puts(RUNS, 0, 0);
      Object.assign(w, { state: "fly", vx: v, vy: 0, z: 0, vz: 0, soft });
      const beside = [
        [0.88, 0],
        [0.92, 0],
        [0, 0.88],
        [0, 0.92],
      ] as const;
      for (const [dx, dy] of beside) puts(STARES, dx, dy, more);
      const film = filmOf(flow, 25);
      return [people.walkers.map(stateOf), told, film];
    };
    const own: unknown[] = [];
    for (const v of [3.9, 4.1, 7.2, 7.9, 12]) own.push(story(v, {}), story(v, {}, true));
    for (const low of [0.95, 1.05, -0.95, -1.05])
      own.push(story(12, { low, indoors: {} as never }));
    for (const state of ["fly", "lie", "work", "stand"] as State[]) own.push(story(12, { state }));
    holds("topple", codeOf(own));
  });

  test("not over the heads of others, and with a wall in between it hurts", () => {
    const own: unknown[] = [];
    for (const z of [1.2, 1.31, 1.6]) {
      const { flow, told, puts } = street();
      Object.assign(puts(RUNS, 0, 0), { state: "fly", vx: 9, vy: 2, z, vz: 0.98 });
      puts(RUNS, 0.5, 0);
      own.push(filmOf(flow, 1), told);
    }
    for (const hard of [6.9, 7.1]) {
      for (const soft of [true, false]) {
        const { flow, people, puts } = street();
        const w = puts(RUNS, 0, 0, { state: "fly", vx: 2, soft });
        people.glide = () => hard;
        filmOf(flow, 1);
        expect(w.hurt, `${hard} ${soft}`).toBe(hard > 7 && !soft);
      }
    }
    holds("over", codeOf(own));
  });

  test("whoever did it is still there when they get up", () => {
    const own = ALL.map((look) => {
      const { flow, told, puts } = street();
      const foe = foeAt(4, 1);
      puts(look, 0, 0, { state: "lie", left: 0.35, foe });
      return [filmOf(flow, 45), told];
    });
    holds("up again", codeOf(own));
  });
});

describe("a blow that does not knock them over", () => {
  test("they stand there, and then it depends on who they are and who did it", () => {
    const foes = [
      null,
      foeAt(-2, 0),
      foeAt(-2, 0, { threat: 1 }),
      foeAt(-2, 0, { threat: 2 }),
      foeAt(-2, 0, { fair: false }),
      foeAt(-16.7, 0),
      foeAt(-17.3, 0),
    ];
    const own = foes.map((foe) => {
      const { flow, people, told, puts } = street();
      ALL.forEach((look, k) => {
        // Apart from each other, so nobody looks at the blow of the next one.
        const w = puts(look, 0, 0, { foe });
        people.stagger(w, 0.6, 0.8, 0.45);
        w.steps = k;
      });
      return [told, filmOf(flow, 40)];
    });
    holds("stagger", codeOf(own));
  });

  test("others close by look, but not who has something else on their mind", () => {
    const { flow, people, told, puts } = street();
    const w = puts(RUNS, 0, 0);
    const around: Partial<Walker>[] = [
      ...[{}, { state: "stand" as const }, { state: "wait" as const }, { state: "back" as const }],
      ...[{ dazed: true }, { foe: foeAt(3, 0) }],
    ];
    // They step back a bit, so what counts is less than a hand closer than this.
    for (const far of [0.5, 4.8, 5.1, 5.4]) {
      for (const look of [RUNS, STARES, FISTS, FROZEN]) {
        for (const more of around) puts(look, far * 0.6, far * -0.8, more);
      }
    }
    const leave = onZebra(flow, w);
    people.stagger(w, 1, 0, 0.6);
    expect(leave).toHaveBeenCalledTimes(1);
    const now = people.walkers.map(stateOf);
    holds("beside a blow", codeOf([now, told]));
    for (const state of ["fly", "lie"] as const) {
      Object.assign(w, { state });
      people.stagger(w, 1, 0, 0.6);
      expect(w.state).toBe(state);
    }
    expect(told).toHaveLength(1);
  });
});

describe("something bad happens", () => {
  /** When somebody holds a gun or is killed they do the same as after a shot. */
  const WHAT: Trouble[] = ["blow", "shot", "blast"];
  const FAR = 18;
  const DISTANCES = [0, 0.6, 4.9, 5.1, 10.9, 11.1, 17.9, 18.1, 28.7, 28.9];
  /** Everybody at every distance, each the other way. */
  const crowd = (puts: ReturnType<typeof street>["puts"], more: Partial<Walker> = {}) => {
    let k = 0;
    for (const look of [...ALL, somebody("statue"), somebody("wheelchair")]) {
      for (const d of DISTANCES) {
        const turn = k++ * 0.7;
        puts(look, Math.cos(turn) * d, Math.sin(turn) * d, more);
      }
    }
  };

  test.each(WHAT)("a %s: who runs, who keeps still, who looks and who joins in", (what) => {
    const foes = [
      null,
      foeAt(0, 0),
      foeAt(0, 0, { threat: 1 }),
      foeAt(0, 0, { threat: 2 }),
      foeAt(0, 0, { fair: false }),
    ];
    const { people, puts } = street();
    const own = foes.map((foe, k) => {
      people.walkers = [];
      crowd(puts);
      people.alarm(x, y, FAR, k % 2 ? 3 : 0, what, foe);
      return people.walkers.map(stateOf);
    });
    holds(what, codeOf(own));
  });

  test("who is busy with something else", () => {
    const busy: Partial<Walker>[] = [
      ...(
        ["fly", "lie", "cross", "work", "fight", "stand", "wait", "back", "flee", "call"] as const
      ).map((state) => ({ state })),
      ...[{ duty: true }, { foe: foeAt(1, 1) }],
      ...[{ home: { x, y, dx: 1, dy: 0, tx: x, ty: y, roams: false } }],
    ];
    const { people, puts } = street();
    const own = busy.flatMap((more) =>
      (["blow", "shot"] as const).map((what) => {
        people.walkers = [];
        crowd(puts, more);
        people.alarm(x, y, FAR, 0, what);
        return people.walkers.map(stateOf);
      }),
    );
    holds("busy", codeOf(own));
  });

  test("when nobody says what it was, it is a blast, and they do not run any longer than that", () => {
    const { flow, people, puts } = street();
    crowd(puts);
    people.alarm(x, y, FAR);
    holds("run away", codeOf(filmOf(flow, 40)));
  });

  test("the longer it lasts, the more corners they take", () => {
    const { flow, people, puts } = street();
    for (const look of [RUNS, BLIND]) for (const dx of [-3, 2, 9]) puts(look, dx, 1);
    people.alarm(x, y, FAR, 9);
    expect(people.walkers.every((w) => w.round)).toBe(true);
    holds("corners", codeOf(filmOf(flow, 130)));
  });

  test("somebody on fire runs too, whatever they are doing", () => {
    const { flow, people, puts } = street();
    const w = puts(FISTS, 0, 0, { state: "work" });
    const leave = onZebra(flow, w);
    people.panic(w, 3, 4);
    expect([w.state, w.crossing, w.zebra, leave.mock.calls.length]).toEqual([
      "flee",
      null,
      null,
      1,
    ]);
    const home = { x, y, dx: 1, dy: 0, tx: x, ty: y, roams: false };
    const at = puts(BLIND, 1, 1, { home });
    people.panic(at, 3, 4);
    holds("panic", codeOf([people.walkers.map(stateOf), filmOf(flow, 45)]));
    for (const state of ["fly", "lie"] as const) {
      Object.assign(w, { state });
      people.panic(w, 1, 0);
      expect(w.state).toBe(state);
    }
  });
});

describe("somebody goes after who did it", () => {
  type Story = {
    look: Look;
    foe: Foe;
    more?: Partial<Walker>;
    each?: (step: number, foe: Foe, w: Walker) => void;
  };
  const plays = ({ look, foe, more = {}, each }: Story, steps = 60) => {
    const { flow, people, told, puts } = street();
    const w = puts(look, 0, 0);
    people.provoke(w, foe);
    Object.assign(w, more);
    const film = filmOf(flow, steps, (k) => each?.(k, foe, w));
    return [told, film];
  };
  const moves =
    (vx: number, vy: number) =>
    (_: number, { hero }: Foe) => {
      [hero.x, hero.y] = [hero.x + vx * 0.1, hero.y + vy * 0.1];
    };

  test("until they are close enough, and then blow after blow", () => {
    const own = [FISTS, BAT, GUN, BLIND, somebody("older")].flatMap((look) => [
      plays({ look, foe: foeAt(6, 2) }),
      plays({ look, foe: foeAt(0.4, 0.3) }),
      plays({ look, foe: foeAt(5, 0), each: moves(2, 1) }),
    ]);
    holds("fight", codeOf(own));
  });

  test("they let it be when it takes too long, is too far, or is on another floor", () => {
    const own = [FISTS, GUN, BLIND].flatMap((look) => [
      plays({ look, foe: foeAt(3, 0), more: { rage: 0.35 } }, 12),
      plays({ look, foe: foeAt(16.9, 0) }, 4),
      plays({ look, foe: foeAt(17.1, 0) }, 4),
      ...[0.95, 1.05, -0.95, -1.05].map((h) =>
        plays({ look, foe: foeAt(0.9, 0, { hero: { x: x + 0.9, y, h } }) }, 14),
      ),
      plays({ look, foe: foeAt(0.9, 0, { fair: false }) }, 14),
      plays({ look, foe: foeAt(1, 0), more: { foe: null } }, 4),
    ]);
    holds("lets it be", codeOf(own));
  });

  test("most of them think again when you have something better in your hands", () => {
    const own = [FISTS, BAT, GUN, BLIND].flatMap((look) =>
      [1, 2].map((threat) => {
        const foe = foeAt(4, 1);
        const each = (k: number) => {
          if (k === 6) Object.assign(foe, { threat });
        };
        return plays({ look, foe, each }, 30);
      }),
    );
    holds("thinks again", codeOf(own));
  });

  test("they go for the car you sit in, but nobody runs after one", () => {
    const ride = (v: number) => ({
      ...{ x: x + 7, y: y + 1, dir: 0.4, long: 4.4, wide: 1.8 },
      ...{ vx: v * 0.6, vy: v * 0.8 },
    });
    const own = [FISTS, BAT, GUN].flatMap((look) =>
      [0, 3.9, 4.1].map((v) => {
        const foe = foeAt(7, 1, { fair: false, sitsIn: ride(v) });
        return plays({ look, foe }, 45);
      }),
    );
    holds("your car", codeOf(own));
  });

  test("round what stands in between, and out of the walls", () => {
    const own = [FISTS, GUN, BLIND].flatMap((look) =>
      [0, 1].map((blocked) => {
        const { flow, people, told, puts } = street();
        const foe = foeAt(5, 0);
        const w = puts(look, 0, 0);
        people.provoke(w, foe);
        const asked: unknown[] = [];
        people.detour = (_, to, but) => {
          asked.push([to.x, to.y, but]);
          return asked.length < 12 ? { x: x + 1, y: y + 3 } : null;
        };
        people.keepOut = (one) => {
          asked.push([one.x, one.y]);
          // Against a wall: they do not get any further that way.
          if (blocked) one.x = Math.min(one.x, x + 0.4);
        };
        return [told, asked, filmOf(flow, 50)];
      }),
    );
    holds("round it", codeOf(own));
  });

  test("somebody blind goes straight on, whoever is there", () => {
    const own = [0.5, 1.6, 1.8].map((far) =>
      plays({
        look: BLIND,
        foe: foeAt(far, 0),
        each: (_, { hero }, w) => Object.assign(hero, { x: w.x + far, y: w.y }),
      }),
    );
    holds("blind", codeOf(own));
    const { flow, people, puts } = street();
    const lying = puts(BLIND, 0, 0, { state: "lie", left: 0.05, foe: foeAt(1, 0) });
    people.keepOut = () => {};
    holds("blind and up", codeOf([filmOf(flow, 30), stateOf(lying)]));
  });
});

describe("only just", () => {
  test("others see it when somebody is hit: up to twelve metres, and never longer than that", () => {
    const { flow, people, told, puts } = street();
    const looks = [...ALL, somebody("walker", (l) => temperOf(l) === "runs" && l.dice > 0.9)];
    for (const look of looks) for (const d of [3, 11.9, 12.2, 15]) puts(look, d * 0.6, d * 0.8);
    const w = puts(RUNS, 0, 0, { paid: 0.5 });
    // Not told how, it is a car. This one they do not get up from, and somebody paid for them a moment ago.
    expect(people.hit(w, 9, 0)).toBe(false);
    expect(w.hurt).toBe(true);
    holds("seen", codeOf([told, people.walkers.map(stateOf), filmOf(flow, 20)]));
  });

  test("who flies on stops at the first one they touch", () => {
    const own: unknown[] = [];
    // After one step they are 1.2 metres further.
    for (const [dx, dy] of [
      [2.08, 0],
      [2.12, 0],
      [0.32, 0],
      [0.28, 0],
      [1.2, 0.88],
      [1.2, -0.92],
    ] as const) {
      const { flow, told, puts } = street();
      puts(RUNS, 0, 0, { state: "fly", vx: 12 });
      puts(STARES, dx, dy, { state: "stand", left: 9 });
      filmOf(flow, 1);
      own.push(told);
    }
    const { flow, told, puts } = street();
    puts(RUNS, 0, 0, { state: "fly", vx: 12, low: 5, indoors: {} as never });
    puts(STARES, 1.2, 0, { state: "stand", left: 9, low: 5, indoors: {} as never });
    filmOf(flow, 1);
    expect(told.length).toBeGreaterThan(0);
    holds("touch", codeOf([own, told]));
  });

  test("a fight on a bridge, and one with somebody who stands in the same spot", () => {
    const own = [FISTS, GUN, BLIND, STARES].flatMap((look) =>
      [
        { low: 5, h: 5 },
        { low: -3, h: -3 },
      ].map(({ low, h }) => {
        const { flow, people, told, puts } = street();
        const foe = foeAt(0.9, 0, { hero: { x: x + 0.9, y, h } });
        const w = puts(look, 0, 0, { low, indoors: {} as never });
        people.provoke(w, foe);
        const film = filmOf(flow, 12);
        const { flow: other, people: them, puts: place } = street();
        them.provoke(place(look, 0, 0), foeAt(0, 0));
        return [told, film, filmOf(other, 3)];
      }),
    );
    holds("bridge", codeOf(own));
  });

  test("with a gun they aim at the car, and with their fists they go for its side", () => {
    const own = [FISTS, GUN].map((look) => {
      const { flow, people, puts } = street();
      const sitsIn = { x: x + 9, y: y + 2, dir: 0.3, long: 4.4, wide: 1.8, vx: 0, vy: 0 };
      people.provoke(puts(look, 0, 0), foeAt(9, 2, { fair: false, sitsIn }));
      const asked: unknown[] = [];
      people.detour = (_, to, but) => {
        asked.push([to.x, to.y, but === sitsIn]);
        return null;
      };
      return [filmOf(flow, 20), asked];
    });
    holds("aims", codeOf(own));
  });

  test("somebody blind who only stares does not turn round for it", () => {
    const look = somebody("cane", (l) => temperOf(l) === "stares");
    const { flow, puts } = street();
    puts(look, 0, 0, { state: "lie", left: 0.05, foe: foeAt(2, 0) });
    holds("blind stare", codeOf(filmOf(flow, 12)));
  });

  test("who jumps aside while they run does that first", () => {
    const { flow, puts } = street();
    puts(RUNS, 0, 0, { state: "dodge", round: true, left: 0.45, vx: 3, vy: 2 });
    holds("jumps", codeOf(filmOf(flow, 8)));
  });

  test("what they had in mind is gone when they run, and nobody lets go of a zebra they are not on", () => {
    const { flow, people, puts } = street();
    const errand = { x, y, s: 0, arrives: () => {} };
    const w = puts(RUNS, 2, 0, { errand, dazed: true, v: 1.5 });
    const looks = puts(STARES, 3, 0, { v: 1.5 });
    people.alarm(x, y, 18, 0.5);
    expect([w.errand, w.dazed, w.round, w.state]).toEqual([null, false, true, "flee"]);
    Object.assign(looks, { state: "walk", v: 1.5 });
    people.alarm(x, y, 18, 0, "blow");
    expect([looks.state, looks.v]).toEqual(["stand", 0]);
    const leave = vi.spyOn(flow.junctions, "leave");
    people.panic(w, 1, 0);
    people.hit(w, 9, 0);
    expect(leave).not.toHaveBeenCalled();
  });

  test("along a pavement that goes askew they run away from it too, and not towards it", () => {
    const { flow, people } = street();
    const { finder } = flow;
    // The first block round here with a side that is not straight up or across.
    const blocks = [...finder.blocksIn(x - 700, y - 700, x + 700, y + 700)];
    const askew = blocks.flatMap((block) => {
      const { x: px, y: py } = block.shape;
      return px.flatMap((ax, i) => {
        const j = (i + 1) % px.length;
        const [bx, by] = [px[j] as number, py[j] as number];
        const [ex, ey] = [bx - ax, by - (py[i] as number)];
        const isLong = Math.hypot(ex, ey) > 60;
        const isAskew = Math.min(Math.abs(ex), Math.abs(ey)) / Math.hypot(ex, ey) > 0.4;
        return isLong && isAskew ? [{ x: ax + ex / 2, y: (py[i] as number) + ey / 2 }] : [];
      });
    });
    expect(askew.length).toBeGreaterThan(2);
    let id = 0;
    for (const at of askew.slice(0, 6)) {
      for (let k = 0; k < 8; k++) {
        const w = people.join(at.x, at.y, RUNS, ++id);
        if (!w) throw new Error("No pavement here");
        w.state = "walk";
        people.panic(w, Math.cos(k * 0.8 + 0.1) * 4, Math.sin(k * 0.8 + 0.1) * 4);
        const own = people.join(at.x, at.y, FISTS, ++id) as Walker;
        const hero = { x: at.x + Math.cos(k * 0.8) * 3, y: at.y + Math.sin(k * 0.8) * 3, h: 0 };
        people.provoke(own, { hero, fair: true, threat: 2 });
      }
    }
    holds("askew", codeOf(filmOf(flow, 6)));
  });
});

describe("all sorts of people together", () => {
  const STATES: State[] = [
    ...(["fly", "lie", "work", "cross", "fight", "call", "flee", "dodge", "wait"] as const),
    ...(["back", "stand", "walk"] as const),
  ];

  test("somebody on foot pushes them aside, and is pushed a bit too", () => {
    const own: unknown[] = [];
    for (const run of [false, true]) {
      for (const busy of STATES) {
        const { people, puts } = street();
        puts(RUNS, 0.3, 0.1, { state: "walk" });
        puts(STARES, -0.2, 0.25, { state: busy, left: 2 });
        puts(FISTS, 0.1, -0.35, { state: "stand", left: 2 });
        puts(BAT, -0.3, -0.3, { state: "back" });
        // Right in the same spot, only just in reach, and only just not.
        puts(GUN, 0, 0, { state: "walk" });
        puts(BLIND, 0.69, 0, { state: "walk" });
        puts(FROZEN, 0, 0.78, { state: "walk" });
        const { bumped, ...at } = people.bump(x, y, 0.35, run);
        own.push([at, bumped?.id, people.walkers.map(stateOf)]);
      }
    }
    const { people, puts } = street();
    puts(RUNS, 2, 0);
    expect(people.bump(x, y, 0.35, true)).toEqual({ x, y, bumped: null });
    holds("bump", codeOf(own));
  });

  test("who does nothing stands before who does something, and that changes nothing", () => {
    /** Everybody who has a reason to do nothing, and behind them two who have none. */
    const crowd = (puts: ReturnType<typeof street>["puts"]) => {
      for (const state of STATES.slice(0, -1)) puts(STARES, 2, 0.4, { state, left: 3 });
      puts(RUNS, 2, 0.4, { duty: true });
      puts(RUNS, 2, 0.4, { foe: foeAt(1, 1) });
      puts(RUNS, 2, 0.4, { dazed: true });
      puts(somebody("statue"), 2, 0.4);
      puts(RUNS, 40, 0.4);
      puts(RUNS, 22, 0.4);
      puts(RUNS, 2.2, 0.4);
      puts(somebody("pram"), 2.4, 0.4);
    };
    const own: unknown[] = [];
    for (const what of ["blow", "shot"] as const) {
      const { people, puts } = street();
      crowd(puts);
      people.alarm(x, y, 18, 0, what, foeAt(0, 0));
      own.push(people.walkers.map(stateOf));
    }
    {
      const { people, puts } = street();
      const w = puts(RUNS, 2.1, 0.2);
      crowd(puts);
      people.stagger(w, 1, 0, 0.5);
      own.push(people.walkers.map(stateOf));
    }
    {
      // The first two cars do nobody any harm: one is too slow, and one drives away from them.
      const { flow, puts } = street();
      crowd(puts);
      const cars = [4, 15, 15].map((v, k) => {
        const who = new Body(-1e9 - k, "car", 4.5, 1.9, 0);
        return Object.assign(who, { v, dx: k === 1 ? -1 : 1 });
      });
      flow.others = cars.map((who) => ({ x, y, r: 0.95, who }));
      own.push(filmOf(flow, 3));
      expect(flow.people.walkers.at(-1)?.state).toBe("dodge");
    }
    {
      const { flow, puts, told } = street();
      const w = puts(RUNS, 1.3, 0.4, { state: "fly", vx: 9 });
      crowd(puts);
      own.push(filmOf(flow, 4), told);
      expect(told.length).toBeGreaterThan(0);
      expect(w.state).toBe("fly");
    }
    holds("mixed", codeOf(own));
  });

  test("somebody goes in at a door while the others walk on, and somebody comes out of it", () => {
    const { flow, people, puts } = street();
    const all = [RUNS, STARES, FISTS, BAT].map((look, k) => puts(look, k * 2, 0));
    const [, second, third] = all as [Walker, Walker, Walker];
    let came: Walker | null = null;
    const goesIn = (w: Walker, arrives: () => void) => {
      Object.assign(w, { state: "back", errand: { x: w.x, y: w.y, s: 0, arrives } });
    };
    goesIn(second, () => {
      came = people.bursts(x + 3, y + 1, GUN, 1, 0, 1);
    });
    goesIn(third, () => {});
    const film = filmOf(flow, 1);
    expect(people.walkers).not.toContain(second);
    expect(people.walkers).not.toContain(third);
    expect(people.walkers).toContain(came);
    // The last one had their turn in that same step.
    expect(all[3]?.steps).toBeGreaterThan(0);
    holds("leaves", codeOf([film, filmOf(flow, 8)]));
  });
});

describe("a car comes at them", () => {
  type Spot = readonly [ahead: number, side: number];
  /** These people, each at every spot so many metres before a car and beside its middle, one step long. */
  const meets = (
    looks: readonly Look[],
    spots: readonly Spot[],
    { v = 12, horns = false, r = 0.95 } = {},
    more: Partial<Walker> = {},
  ) => {
    const { flow, puts } = street();
    const car = new Body(-1e9, "car", 4.5, 1.9, 0);
    Object.assign(car, { v, horns, dx: 0.8, dy: 0.6 });
    flow.others = [{ x, y, r, who: car }];
    for (const look of looks) {
      for (const [ahead, side] of spots) {
        puts(look, ahead * 0.8 - side * 0.6, ahead * 0.6 + side * 0.8, more);
      }
    }
    filmOf(flow, 1);
    return flow.people.walkers.map(stateOf);
  };

  test("how far before it, how far beside it, and how fast", () => {
    const looks = [somebody("pram"), RUNS, BLIND, somebody("wheelchair"), STARES];
    const before = [-0.1, 0.1, 2, 2.9, 4, 7, 8.4, 8.9, 13, 16, 16.3, 22.1, 22.3];
    const beside = [-1.9, -1.8, -1, 0, 0.6, 1.8, 1.9].map((side): Spot => [3, side]);
    const own = [0, 4.9, 5.1, 12].flatMap((v) =>
      [false, true].map((horns) =>
        meets(
          looks,
          before.map((ahead) => [ahead, 0.3]),
          { v, horns },
        ),
      ),
    );
    own.push(meets(looks, beside), meets(looks, beside, { r: 1.4 }));
    own.push(meets(looks, beside, { r: 3 }));
    holds("dodge", codeOf(own));
  });

  test("nobody who lies there, is at work or jumps already", () => {
    const pram = somebody("pram");
    const states: State[] = ["fly", "lie", "dodge", "work", "stand", "back", "flee"];
    const own = states.map((state) => meets([pram], [[3, 0.3]], {}, { state, left: 3 }));
    holds("no dodge", codeOf([own, meets([pram], [[3, 0.3]], {}, { duty: true })]));
    const { flow, puts } = street();
    const car = new Body(-1e9, "car", 4.5, 1.9, 0);
    car.v = 12;
    flow.others = [{ x, y, r: 0.95, who: car }];
    const w = puts(pram, 4, 0.2);
    const leave = onZebra(flow, w);
    filmOf(flow, 1);
    expect([w.state, w.crossing, w.zebra, leave.mock.calls.length]).toEqual([
      ...["dodge", null, null, 1],
    ]);
  });

  test("not everybody sees it in time: by one throw for each person, and three seconds long the same", () => {
    const { flow, puts } = street();
    const car = new Body(-1e9, "car", 4.5, 1.9, 0);
    car.v = 14;
    const own: unknown[] = [];
    for (let k = 0; k < 60; k++) puts(RUNS, 2 + (k % 12) * 1.2, 0.4);
    flow.others = [{ x, y, r: 0.95, who: car }];
    for (const now of [101, 101.9, 102.1, 105.1]) {
      for (const w of flow.people.walkers) w.state = "stand";
      flow.now = now;
      flow.people.step();
      own.push(flow.people.walkers.map((w) => w.state));
    }
    holds("in time", codeOf(own));
  });
});
