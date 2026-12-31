/**
 * Trams, metro and stations: a guest runs from the street down to the platform of the metro, and gets on the train and off again.
 * Meanwhile a friend steps off that platform before a train, and then rides in a tram, until the guest drives a tank into it.
 */
import type { City, Station } from "../door";
import { EMPTY, PLAIN, type Scene } from "../kit";
import { goes, takes, walks } from "./moves";

/** Where a metro stands four seconds after a scene begins, and where a tram leaves after seven. The stops are numbers of the map. */
const [METRO, TRAM] = [
  { island: 1, stop: 4 },
  { island: 2, stop: 10 },
] as const;
const stationAt = (city: City, { island, stop }: { island: number; stop: number }): Station => {
  const own = city.islands[island]?.transit.stations.find((s) => s.stop === stop);
  if (!own) throw new Error(`No station ${stop} on island ${island}`);
  return own;
};
type Pair = readonly [a: number, b: number];
/**
 * The way down, in metres of the station: from the pavement to the foot of the first shaft, through the ticket gates to the stairs, and
 * down those to the platform. Between the shaft and the gates are 30 metres of empty passage: that the scene leaves out.
 */
function wayDown({ ways, things }: Station) {
  const shaft = ways.find((w) => w.kerb !== undefined && w.from[2] === 0);
  const gates = things.find((t) => t.kind === "gates" && t.a[0] > 0);
  const stairs = ways.find((w) => w.kind === "stairs" && w.from[0] > 0 && w.from[1] > 0);
  if (!shaft || !gates || !stairs) throw new Error("No way down");
  const [[sa, sb], [ea, eb]] = [shaft.from, shaft.to];
  const back = 1.2 / Math.hypot(ea - sa, eb - sb);
  const [[fa, fb], [ta, tb]] = [stairs.from, stairs.to];
  const all: Record<"top" | "foot" | "gate", Pair> = {
    top: [sa - (ea - sa) * back, sb - (eb - sb) * back],
    foot: [ea, eb],
    gate: [gates.a[1] + 1.2, 1],
  };
  const hall: Pair[] = [
    [gates.a[0] - 1.2, 1],
    [fa - 1.4, fb - 2.5],
    [fa - 1.2, fb],
  ];
  const platform: Pair[] = [
    [ta + 1.5, tb],
    [ta + 1.5, 4.7],
  ];
  return { ...all, hall, platform };
}

export const STATIONS: Scene = {
  name: "road/stations",
  players: 2,
  world: { ...PLAIN, ...EMPTY },
  from: (city, { onMap }) => {
    const metro = stationAt(city, METRO);
    const [x, y] = onMap(metro, ...wayDown(metro).top);
    return { x, y };
  },
  play(on, { onMap, onPlatform, testSpot, wayOf }) {
    const { city, town } = on;
    const [me, friend] = [on.me(1), on.me(0)];
    const metro = stationAt(city, METRO);
    const way = wayDown(metro);
    const spots = (all: readonly Pair[]) => all.map(([a, b]) => onMap(metro, a, b));

    // The friend steps over the edge where the train comes in: it pushes them back up there.
    onPlatform(friend, METRO.island, metro, -30, 4.6);
    on.sure("nothing to get on yet", friend.choices().length === 0);
    const [rx, ry] = onMap(metro, -30, 0);
    on.wish(0, { toward: Math.atan2(ry - friend.hero.y, rx - friend.hero.x), push: 1 });

    // Meanwhile the guest comes in from the street.
    on.put(1, on.spot.x, on.spot.y);
    walks(on, 1, spots([way.foot]));
    on.sure("the train ran into the friend", friend.vitals.health < 100);
    on.wish(0);
    on.sure("the guest is below the street", wayOf(me) !== "street" && me.hero.h < -3);
    onPlatform(me, METRO.island, metro, ...way.gate, "hall");
    walks(on, 1, spots(way.hall));
    on.sure("nobody gets on up in the hall", me.choices().length === 0);

    // By now the friend is up again, and goes to a tram: somewhere on its platform where it lets them on.
    on.sure("the friend is on their feet", friend.hero.down <= 0 && friend.hero.z <= 0);
    const tram = stationAt(city, TRAM);
    friend.arrive(...onMap(tram, 0, 0));
    const stands = tram.floors.flatMap(({ kind, a, b }) => {
      if (kind !== "platform" && kind !== "refuge") return [];
      return [0.25, 0.75].map((k) => onMap(tram, (a[0] + a[1]) / 2, b[0] + (b[1] - b[0]) * k));
    });
    // Not a bus that happens to stand there.
    const tramHere = () => friend.choices().find((c) => /^Get on T\d/.test(c.label))?.label;
    for (const [x, y] of stands) {
      if (!tramHere()) on.put(0, x, y);
    }
    on.run(0.1);
    on.does(0, tramHere() ?? "Get on");
    const { x: ax, y: ay } = friend.hero;

    // The guest goes on down the stairs, and gets on the train there.
    walks(on, 1, spots(way.platform));
    on.sure("the guest is on the platform", wayOf(me) === "floor" && me.hero.h < -8);
    on.sure("the station has people", (me.hall?.people.length ?? 0) > 10);
    on.sure("the friend rides in the tram", on.page(1).others[0]?.state === "ride");
    on.does(1, me.choices()[0]?.label ?? "Get on");
    on.run(0.3);
    on.sure("the guest is on board", wayOf(me) === "ride");
    on.does(1, "Get off");
    on.run(0.1);
    on.sure("the guest is on the platform again", wayOf(me) === "floor");

    // Out on the street with a tank, because that stays whole, and nobody is thrown out of it.
    const road = testSpot(city);
    me.arrive(road.x, road.y);
    const tank = takes(on, 1, on.car("army-tank", road.x, road.y));
    on.until("the tram leaves", 5, () => Math.hypot(friend.hero.x - ax, friend.hero.y - ay) > 0.4);
    on.sure("it says where it goes", (friend.travels?.ahead(friend.time).length ?? 0) > 0);

    // It gives way to nobody, until it has had enough.
    const trams = () => town.flow.bodies.filter((b) => b.kind === "tram").length;
    const before = trams();
    for (let k = 0; k < 5 && wayOf(friend) === "ride"; k++) {
      const { x, y, dx, dy } = friend.hero;
      goes(tank, x + dy * 9, y - dx * 9, Math.atan2(dx, -dy), 24);
      on.run(0.5);
    }
    on.sure("the tram is off its rails", trams() < before);
    on.sure("and the friend is out of it", wayOf(friend) === "street");
    on.run(0.4);
  },
};
