/**
 * Trams, metro and stations: a guest walks down the stairs of the metro and over the edge of the platform, gets on the train and off
 * again, and rides along in a tram. A friend waits on the same platform, and then drives a tank into that tram until it burns.
 */
import type { City, Station } from "../door";
import { EMPTY, PLAIN, type Scene } from "../kit";
import { goes, takes } from "./moves";

/** Where a metro stands four seconds after a scene begins, and where a tram leaves after six. The stops are numbers of the map. */
const [METRO, TRAM] = [
  { island: 1, stop: 4 },
  { island: 2, stop: 10 },
] as const;
const stationAt = (city: City, { island, stop }: { island: number; stop: number }): Station => {
  const own = city.islands[island]?.transit.stations.find((s) => s.stop === stop);
  if (!own) throw new Error(`No station ${stop} on island ${island}`);
  return own;
};
/** The first stairs from the street, from their top to their foot. */
const stairsOf = (s: Station) => {
  const way = s.ways.find((w) => w.kerb !== undefined && w.from[2] === 0);
  if (!way) throw new Error("No way in");
  return way;
};

export const STATIONS: Scene = {
  name: "road/stations",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: (city, { onMap }) => {
    const metro = stationAt(city, METRO);
    const { from, to } = stairsOf(metro);
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [a, b] = [0, 1].map((k) => {
      return (from[k] as number) - (((to[k] as number) - (from[k] as number)) / far) * 1.2;
    }) as [number, number];
    const [x, y] = onMap(metro, a, b);
    return { x, y };
  },
  play(on, { onMap, onPlatform, testSpot, wayOf }) {
    const { city, town } = on;
    const me = on.me(1);
    const friend = on.me(0);
    const metro = stationAt(city, METRO);
    const { from, to } = stairsOf(metro);
    const [[fx, fy], [tx, ty]] = [onMap(metro, from[0], from[1]), onMap(metro, to[0], to[1])];
    onPlatform(friend, METRO.island, metro, 4, 4.6);

    // Over the edge of the platform, where the train comes in: it pushes them back up there.
    onPlatform(me, METRO.island, metro, -30, 4.6);
    const [px, py] = [me.hero.x, me.hero.y];
    const [rx, ry] = onMap(metro, -30, 0);
    on.wish(1, { toward: Math.atan2(ry - py, rx - px), push: 1 });
    on.until("the train runs into them", 1.5, () => me.hero.down > 0);
    on.wish(1);
    on.run(0.4);
    on.until("they are on their feet", 3, () => me.hero.down <= 0 && me.hero.z <= 0);

    // In from the street, down the stairs.
    if (me.travels) me.travels.now = null;
    on.put(1, on.spot.x, on.spot.y);
    on.wish(1, { toward: Math.atan2(ty - fy, tx - fx), push: 1, run: true });
    on.until("the guest is on the stairs", 1, () => wayOf(me) === "way");
    on.run(0.4);
    on.wish(1);
    on.sure("below the street", me.hero.h < -0.5);
    on.sure("the station has people", (friend.hall?.people.length ?? 0) > 10);
    on.until("the train stands at the platform", 3, () => friend.choices().length > 0);
    on.does(0, friend.choices()[0]?.label ?? "Get on");
    onPlatform(me, METRO.island, metro, 0, 4.6);
    on.run(0.4);
    on.does(1, me.choices()[0]?.label ?? "Get on");
    on.run(0.3);
    on.sure("both are on board", wayOf(me) === "ride" && wayOf(friend) === "ride");
    on.sure("the guest sees the friend there", on.page(1).others[0]?.state === "ride");
    on.does(1, "Get off");
    on.does(0, "Get off");
    on.run(0.2);
    on.sure("the guest is on the platform again", wayOf(me) === "floor");

    // To the tram: somewhere on its platform where it lets them on.
    const tram = stationAt(city, TRAM);
    const [cx, cy] = onMap(tram, 0, 0);
    for (const who of [me, friend]) who.arrive(cx, cy);
    const spots = tram.floors.flatMap(({ kind, a, b }) => {
      if (kind !== "platform" && kind !== "refuge") return [];
      return [0.25, 0.75].map((k) => onMap(tram, (a[0] + a[1]) / 2, b[0] + (b[1] - b[0]) * k));
    });
    // Not a bus that happens to stand there.
    const tramHere = () => me.choices().find((c) => /^Get on T\d/.test(c.label))?.label;
    for (const [x, y] of spots) {
      if (!tramHere()) on.put(1, x, y);
    }
    on.run(0.2);
    on.does(1, tramHere() ?? "Get on");
    on.run(0.2);
    on.sure("the guest rides in the tram", wayOf(me) === "ride");
    const at = { x: me.hero.x, y: me.hero.y };
    const road = testSpot(city);
    // A tank, because it stays whole, and nobody is thrown out of it.
    const theirs = takes(on, 0, on.car("army-tank", road.x, road.y));
    on.until("the tram leaves", 5, () => Math.hypot(me.hero.x - at.x, me.hero.y - at.y) > 0.4);
    on.sure("it says where it goes", (me.travels?.ahead(me.time).length ?? 0) > 0);

    // It gives way to nobody, until it has had enough.
    const trams = () => town.flow.bodies.filter((b) => b.kind === "tram").length;
    const before = trams();
    for (let k = 0; k < 5 && wayOf(me) === "ride"; k++) {
      const { x, y, dx, dy } = me.hero;
      goes(theirs, x + dy * 9, y - dx * 9, Math.atan2(dx, -dy), 24);
      on.run(0.4);
    }
    on.sure("the tram is off its rails", trams() < before);
    on.sure("and the guest is out of it", wayOf(me) === "street");
    on.run(0.5);
  },
};
