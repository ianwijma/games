/**
 * The railway: a train that comes in takes along an empty car, the car that a guest sits in, and a friend on the rails of the
 * station. Before that the guest walks into the station and the friend falls into the cutting. At the end the guest gets on another.
 */
import type { City } from "../door";
import { type Door, EMPTY, PLAIN, type Scene } from "../kit";
import { goes, takes, walks } from "./moves";

/** The island where a train comes in as soon as a scene begins, its last stop, and on which of the two tracks that is. */
const [ISLAND, STOP, COMES] = [1, 39, -1] as const;
/** A stop on the first island where a train stands until eleven seconds after a scene begins. */
const HALT = 95;
/** Metres from the end of the line: an empty car, and the guest in a car. The train is there after 1.8 and 4.9 seconds. */
const [EMPTY_CAR, OWN_CAR] = [120, 60] as const;

function railwayOf(city: City) {
  const { transit } = city.islands[ISLAND] ?? {};
  const line = transit?.lines.find((l) => l.system === "train");
  const last = transit?.stations.find((s) => s.stop === STOP);
  if (!line || !last) throw new Error("No railway");
  return { line, last };
}
/** A spot on one of the tracks, so many metres from the end of the line. */
function track(city: City, { pointAt, RAIL_STRIDE }: Door, d: number, side: number) {
  const { rails, path } = railwayOf(city).line;
  let i = 0;
  while ((rails[i] as number) < d) i += RAIL_STRIDE;
  const [h, apart] = [rails[i + 1] as number, (rails[i + 2] as number) * side];
  const [x, y, dx, dy] = pointAt(path, d);
  return { x: x - dy * apart, y: y + dx * apart, h, dir: Math.atan2(dy, dx) };
}

export const RAILWAY: Scene = {
  name: "road/railway",
  players: 2,
  world: { ...PLAIN, railway: true, ...EMPTY },
  // On the street, a few steps before the way in.
  from: (city, { onMap }) => {
    const [x, y] = onMap(railwayOf(city).last, 0, 21);
    return { x, y };
  },
  play(on, door) {
    const { onMap, onPlatform, testSpot, wayOf } = door;
    const { city } = on;
    const [me, friend] = [on.me(1), on.me(0)];
    const { last } = railwayOf(city);
    const spot = track(city, door, EMPTY_CAR, COMES);
    const empty = on.car("mulligan", spot.x, spot.y, spot.dir + 0.6);
    empty.h = spot.h;

    // The friend is above the other track, as somebody who was thrown over the fence.
    const above = track(city, door, 160, -COMES);
    on.put(0, above.x, above.y);
    const [sx, sy] = onMap(last, 0, 19);
    const [ix, iy] = onMap(last, 0, 0);
    on.put(1, sx, sy);
    on.wish(1, { toward: Math.atan2(iy - sy, ix - sx), push: 1, run: true });
    on.until("the guest is in the station", 2, () => wayOf(me) === "floor");
    on.wish(1);
    on.sure("the friend falls into the cutting", friend.hero.h < -4);

    // The guest takes a car on the street, and is on the track with it.
    if (me.travels) me.travels.now = null;
    const road = testSpot(city);
    const own = on.car("merrow", road.x, road.y);
    const car = takes(on, 1, own);
    const seat = track(city, door, OWN_CAR, COMES);
    goes(car, seat.x, seat.y, seat.dir + 0.3);
    car.h = seat.h;
    on.until("the friend is on their feet", 3, () => friend.hero.down <= 0 && friend.hero.z <= 0);
    on.sure("the train took the empty car", empty.damage > 30);

    // The friend steps off the platform, further on.
    onPlatform(friend, ISLAND, last, -14, -3.4);
    const [px, py] = [friend.hero.x, friend.hero.y];
    const [rx, ry] = onMap(last, -14, -5.6);
    on.wish(0, { toward: Math.atan2(ry - py, rx - px), push: 1 });
    on.until("the friend stands on the rails", 2, () => wayOf(friend) === "rails");
    on.wish(0);
    on.until("the train hits the guest in the car", 4, () => own.damage > 30);
    on.sure("that hurts", me.vitals.health < 100);
    on.sure("the car goes along", Math.hypot(car.vx, car.vy) > 8);
    const { health } = friend.vitals;
    on.until("it throws the friend", 4, () => friend.vitals.health < health);

    // Another one stands at a halt on the first island for a while. The guest gets on there.
    const halt = city.islands[0]?.transit.stations.find((s) => s.stop === HALT);
    const down = halt?.ways.find((w) => w.kind === "stairs");
    if (!halt || !down) throw new Error(`No halt with stairs at stop ${HALT}`);
    me.arrive(on.spot.x, on.spot.y);
    // From its hall above the tracks down the stairs. Up there nobody gets on.
    onPlatform(me, 0, halt, 0, 0, "hall");
    on.run(0.1);
    on.sure("no train up in the hall", me.choices().length === 0);
    const [fa, fb] = down.to;
    walks(on, 1, [onMap(halt, fa + 1.5, fb), onMap(halt, fa + 3, fb + 2.4)]);
    on.sure("they walked down to the platform", wayOf(me) === "floor" && me.hero.h < -3);
    on.does(1, me.choices()[0]?.label ?? "Get on");
    on.run(0.3);
    on.sure("they are on board", wayOf(me) === "ride");
  },
};
