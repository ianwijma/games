/**
 * Tying a boat up and dropping its anchor: when somebody can, and which boat it is about. A guest does it at a pier, and lets it go from
 * beside it. A friend does it out on the water, and their map knows where they left the boat, until it is gone.
 */
import type { Loose } from "../door";
import { holding, ifs, leavesNothing, says, when } from "../ifs";
import type { Scene } from "../kit";
import { boatAt, CALM, harbourOf, least, own, takes } from "./hands";

/** Metres of a rope, and from the side of a boat that somebody can reach it. */
const [ROPE, REACH] = [25, 3.9];

export const MOOR: Scene = {
  name: "water/moor",
  players: 2,
  world: CALM,
  from: harbourOf,
  play(on, { SHIP, vehicleOf, waterOf }) {
    const { moored, wet } = waterOf(on.town);
    const [me, friend] = [on.me(1), on.me(0)];
    const berth = me.boats(20).find((b) => b.label === "Splashback");
    if (!berth) throw new Error("No Splashback in this harbour");
    // Far out, where no pier is within reach.
    const ways = Array.from({ length: 48 }, (_, k) => (k / 48) * Math.PI * 2);
    const isOpen = (x: number, y: number) =>
      ways.every((w) => [20, 45, 70].every((r) => wet(x + Math.cos(w) * r, y + Math.sin(w) * r)));
    const spots = [200, 300, 400, 500].flatMap((r) =>
      ways.map((w) => ({ x: berth.x + Math.cos(w) * r, y: berth.y + Math.sin(w) * r })),
    );
    const sea = spots.find(({ x, y }) => isOpen(x, y));
    if (!sea) throw new Error("No open water here");
    // Three for the friend, so far apart that they are never about another one.
    const at_ = (dx: number, dy: number) =>
      boatAt(on, "splashback", { x: sea.x + dx, y: sea.y + dy }, 0.6);
    const [first, second, third] = [at_(0, 0), at_(0, 40), at_(40, 20)];
    const [ship, road] = [vehicleOf(SHIP.name), vehicleOf("merrow")];

    on.put(1, berth.x, berth.y);
    on.run(0.3);
    says(
      on,
      "nothing before it is a real one",
      [me.canMoor(), me.moors(), me.ownBoat],
      [null, false, null],
    );
    on.does(1, "Steal Splashback");
    on.run(0.3);
    const tied = own(on, 1);
    const does = () => me.canMoor()?.does ?? null;
    says(on, "at a pier", does(), "tie");
    const race = (mine: boolean) => ({ raceOf: () => ({ mine, phase: "counts" }) });
    ifs(on, does, [
      ["a wreck", tied, { damage: 100 }, null],
      ["too fast", tied, { vx: 1.8, vy: 2.4 }, null],
      ["just not too fast", tied, { vx: 1.4, vy: 2 }, "tie"],
      ["a container ship", tied, { vehicle: ship }, null],
      ["a car", tied, { vehicle: road }, null],
      ["in a race", me.town, race(true), null],
      ["beside a race", me.town, race(false), "tie"],
      ["at what floats itself", me.town.rafts, { under: () => ({}) }, "anchor"],
    ]);
    says(
      on,
      "nor does it then",
      when(on, tied, { damage: 100 }, () => me.moors()),
      false,
    );
    Object.assign(tied, { vx: 0.6, vy: 0.4, spin: 0.2 });
    const { x, y } = tied;
    says(on, "they tie it up", me.moors(), true);
    says(on, "it lies still", [tied.vx, tied.vy, tied.spin], [0, 0, 0]);
    says(
      on,
      "at the pier",
      [tied.moor, me.ownBoat],
      [
        { x, y, rope: 0 },
        { x, y, name: "Splashback" },
      ],
    );
    says(on, "and can go again", does(), "free");
    on.run(0.4);
    Object.assign(tied, { vx: 0.5, vy: 0.3, spin: 0.1 });
    says(on, "they let it go", [me.moors(), tied.moor], [true, null]);
    says(on, "it goes on as it went", [tied.vx, tied.vy, tied.spin], [0.5, 0.3, 0.1]);
    // From far away they would not see it, so then they only know what they remember.
    ifs(on, () => me.ownBoat, [["they forget it", me.hero, { x: x + 90, y: y + 90 }, null]]);
    me.moors();
    on.run(0.2);
    on.does(1, "Get out");
    on.run(0.4);

    // From beside it, whichever way it lies.
    const { hero } = me;
    const lies = { x: hero.x, y: hero.y, dir: 0.6 };
    /** So many metres from the end of the boat, and from its side. */
    const beside = (end: number, side: number) => {
      const [a, b] = [end && tied.long / 2 + end, side && tied.wide / 2 + side];
      const [c, s] = [Math.cos(lies.dir), Math.sin(lies.dir)];
      return { x: lies.x - a * c + b * s, y: lies.y - a * s - b * c };
    };
    /** What they can do so far from its end and from its side. */
    const from = (end: number, side: number, so: object = {}) =>
      holding(tied, { ...lies, ...beside(end, side), ...so }, does);
    leavesNothing(on, () => {
      for (const way of [1, -1]) {
        const [near, far] = [way * (REACH - 0.04), way * (REACH + 0.04)];
        const end = (d: number) => (way > 0 ? d : d - tied.long);
        const over = (d: number) => (way > 0 ? d : d - tied.wide);
        says(on, "before its end", [from(end(near), 0), from(end(far), 0)], ["free", null]);
        says(on, "at its side", [from(0, over(near)), from(0, over(far))], ["free", null]);
      }
      says(on, "off a corner", [from(2.5, 2.5), from(3, 3)], ["free", null]);
      for (const so of [{ damage: 100 }, { driven: true }, { vehicle: ship }, { vehicle: road }]) {
        says(on, `not ${Object.keys(so)[0]}`, from(0, 1, so), null);
      }
    });
    const at = beside(0, 1);
    const close = () => holding(tied, { ...lies, ...at }, does);
    ifs(on, close, [
      ["on their feet", hero, {}, "free"],
      ["while they lie there", hero, { down: 0.5 }, null],
      ["while they fall", hero, { z: 0.7 }, null],
      ["while they ride along", hero, { rides: tied }, null],
      ["in a station", me.travels ?? {}, { now: { kind: "ride" } }, null],
      ["when the police have them", me, { arrested: true }, null],
      ["while somebody steers it", me.town, { driverOf: () => friend }, null],
    ]);
    // Of two boats it is about the one that is closest.
    const [free] = ways
      .map((w) => ({ x: x + Math.cos(w) * 16, y: y + Math.sin(w) * 16 }))
      .filter((p) => wet(p.x, p.y));
    if (!free) throw new Error("No water beside that pier");
    boatAt(on, "bobber", free, 0);
    on.run(0.3);
    const isAbout = () => me.canMoor()?.car.vehicle.name;
    const theirs = me.loose.find((c) => c.vehicle.name === "bobber");
    if (!theirs) throw new Error("They do not know the other boat");
    const away = (side: number) => ({ x: hero.x, y: hero.y - theirs.wide / 2 - side, dir: 0 });
    ifs(on, () => holding(tied, { ...lies, ...at }, isAbout), [
      ["the other one is closer", theirs, away(0.4), "bobber"],
      ["the other one is further", theirs, away(1.6), "splashback"],
    ]);

    // Out on the water there is only the anchor.
    const knows = () => friend.ownBoat !== null;
    const off = (from: { x: number; y: number }, d: number) => ({
      ...{ x: from.x + d * 0.6, y: from.y - d * 0.8 },
    });
    /** The friend leaves this one at its anchor and swims beside it. */
    const leaves = (one: Loose) => {
      takes(on, 0, one);
      says(on, "out at sea", friend.canMoor()?.does, "anchor");
      on.does(0, "Drop the anchor");
      const boat = own(on, 0);
      says(on, "on a rope", boat.moor?.rope, ROPE);
      on.run(0.3);
      on.sure("they jump in the water", friend.leave());
      on.run(0.3);
      const left = friend.ownBoat;
      if (!left) throw new Error("They forgot where it lies");
      return { boat, left };
    };
    const { boat, left } = leaves(first);
    ifs(on, () => holding(boat, off(left, ROPE + 5), knows), [
      ["close by they see it", friend.hero, {}, true],
      ["from here they still would", friend.hero, off(left, 50), true],
    ]);
    // Far away they only believe that it is there.
    ifs(on, () => holding(boat, { moor: null }, knows), [
      ["far away", friend.hero, off(left, 66), true],
    ]);
    // What really happens to it they see, and then they forget it. Somebody else left this one a bit further on, at its anchor too.
    const further = off(left, ROPE + 9);
    Object.assign(first, further, { moor: { ...further, rope: ROPE } });
    // Their page does not hear of that at once, and lets the boat glide there.
    on.run(1.5);
    says(on, "further than its rope", knows(), false);
    leaves(second);
    second.damage = 100;
    on.run(0.3);
    says(on, "a wreck", knows(), false);
    leaves(third);
    // For two seconds their page does not believe what the town says of a boat that they held themselves.
    on.run(1.6);
    on.town.moors(on.guest(0), third, null);
    on.run(0.3);
    says(on, "loose", knows(), false);
    // As soon as they sail it comes loose by itself, and then it is no boat that they left somewhere.
    takes(on, 0, third);
    on.does(0, "Drop the anchor");
    on.run(0.3);
    const lay = { x: own(on, 0).x, y: own(on, 0).y };
    // From far away they only say what they remember.
    const remembers = () => when(on, friend.hero, off(lay, 66), knows);
    says(on, "at anchor", [own(on, 0).moor?.rope, remembers()], [ROPE, true]);
    on.wish(0, { gas: 1 });
    on.run(0.3);
    says(on, "under way", [own(on, 0).moor, remembers()], [null, false]);
    on.wish(0);
    const pier = least(moored, (k) => Math.hypot(k.x - x, k.y - y));
    on.sure("the first one is still at its pier", Math.hypot(pier.x - x, pier.y - y) < 12);
    on.run(0.5);
  },
};
