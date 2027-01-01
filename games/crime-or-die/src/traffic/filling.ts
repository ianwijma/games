/**
 * Which cars there are: every place in a lane has one by the seed, and out of sight the number of them is kept right.
 */
import { colourOf, trafficIn, trailerOf, type Vehicle } from "../drive/vehicles";
import { hash, unit } from "../map/num";
import type { ZoneName } from "../map/settings";
import { ROAD } from "../map/types";
import { type Area, within } from "./areas";
import { Body } from "./body";
import type { Lane, Stretch } from "./lanes";
import { BUSY, LANE_PLACE, LONGEST, MOST_CARS, SPEED } from "./pace";
import type { Flow } from "./flow";



  function zoneOf(flow: Flow, s: Stretch): ZoneName | "highway" {
    let zone = flow.zones.get(s.id);
    if (!zone) {
      const i = s.line.x.length >> 1;
      const [x, y] = [s.line.x[i] as number, s.line.y[i] as number];
      zone = s.road === ROAD.highway ? "highway" : (flow.finder.zoneAt(x, y) ?? "suburbs");
      flow.zones.set(s.id, zone);
    }
    return zone;
  }

  /** All cars that belong on a stretch, where they are at this moment. */
  export function populate(flow: Flow, s: Stretch, before: readonly Area[] | null) {
    for (const way of [1, -1] as const) {
      for (const lane of flow.roads.lanesOf(s, way)) {
        const places = Math.floor((lane.line.long + LANE_PLACE / 2) / LANE_PLACE);
        for (let k = 0; k < places; k++) enter(flow, lane, k, false, before);
      }
    }
  }

  /**
   * The car of one place in a lane, when there is one. `hidden`: only where nobody sees it appear.
   * `before`: the part that took part already, where nobody comes new.
   */
  function enter(flow: Flow, 
    lane: Lane,
    place: number,
    hidden: boolean,
    before: readonly Area[] | null = null,
  ): boolean {
    const { stretch, line } = lane;
    if (line.long < 14 || flow.bodies.length >= MOST_CARS) return false;
    const id = ((stretch.id * 2 + (lane.way > 0 ? 0 : 1)) * 8 + lane.index) * 64 + (place & 63);
    if (flow.out.has(id) || (flow.gone.get(id) ?? 0) > flow.now) return false;
    const roll = (question: number) => unit(hash(flow.seed, question, id, place >> 6));
    const lanes = flow.roads.lanesOf(stretch, 1).length + flow.roads.lanesOf(stretch, -1).length;
    const perPlace = (flow.cars * (BUSY[stretch.road] as number) * LANE_PLACE) / 1000 / lanes;
    if (roll(201) >= perPlace) return false;

    const zone = zoneOf(flow, stretch);
    const most = Math.min(LONGEST[stretch.road] as number, zone === "downtown" ? 13.5 : 99);
    const vehicle = trafficIn(zone, most, flow.hour, [roll(202), roll(203)]);
    const trailer = trailerOf(vehicle, zone, roll(206));
    const long = trailer ? 16.5 : vehicle.long;
    const dice = roll(207);
    const top = topOf(flow, vehicle, stretch.road, dice);
    // Everything in a lane has moved on alike since the clock began, so nobody stands on somebody else.
    const free = line.long - 10;
    const at =
      (place * LANE_PLACE + 6 + roll(208) * 12 + (SPEED[stretch.road] as number) * flow.now) % free;
    const s = 5 + at;
    const { spot } = flow;
    line.locate(s, spot);
    if (!within(flow.area, spot.x, spot.y)) return false;
    if (before && within(before, spot.x, spot.y)) return false;
    if (hidden && within(flow.view, spot.x, spot.y, 14)) return false;
    for (let d = -long / 2 - 4; d <= long / 2 + 6; d += 1.5) {
      line.locate(s + d, spot);
      if (flow.crowd.hit(spot.x, spot.y, 1.2, () => false, line.highAt(s + d))) return false;
    }
    const kind = vehicle.long > 6.9 ? "heavy" : "car";
    const b = new Body(id, kind, long, Math.min(vehicle.wide, 2.6), dice);
    b.vehicle = vehicle;
    b.colour = colourOf(vehicle, roll(204));
    b.trailer = trailer;
    b.pieces = [{ line, start: 0, skip: 0, lane }];
    [b.s, b.was] = [s, s];
    b.top = top;
    b.v = Math.min(top * 0.6, 8);
    flow.extend(b);
    flow.bodies.push(b);
    flow.out.add(id);
    flow.put(b);
    return true;
  }

  export function topOf(flow: Flow, v: Vehicle, road: number, dice: number): number {
    const own = v.drive === "tractor" ? 7 : v.long > 6.9 ? 15 : v.drive === "scooter" ? 10 : 99;
    return Math.min(own, (SPEED[road] as number) * (0.86 + dice * 0.26));
  }

  /** Keeps the number of cars right, out of sight. */
  export function fill(flow: Flow) {
    if (flow.near.length === 0) return;
    const cars = flow.bodies.filter((b) => b.car);
    const want = Math.min(MOST_CARS, flow.wanted);
    for (let k = 0; k < 16 && cars.length + k < want; k++) {
      const s = flow.near[flow.rng.int(flow.near.length)] as Stretch;
      // A deck has one direction only.
      const lanes = flow.roads.lanesOf(s, flow.rng.next() < 0.5 || s.deck ? 1 : -1);
      const lane = lanes[flow.rng.int(lanes.length)] as Lane;
      enter(flow, lane, flow.rng.int(Math.max(1, Math.floor(lane.line.long / LANE_PLACE))), true);
    }
    // Too many, or stuck for good: they go when nobody looks.
    let spare = cars.length - want * 1.15;
    for (const b of cars) {
      if ((spare <= 0 && b.still < 45) || b.stop !== null) continue;
      if (within(flow.view, b.x, b.y, 14)) continue;
      flow.drop(b);
      flow.bodies.splice(flow.bodies.indexOf(b), 1);
      spare--;
    }
  }
