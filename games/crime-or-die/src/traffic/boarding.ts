/**
 * Trams and buses that come near leave the timetable and drive for real: where they begin, over which junctions they come, and what is
 * next. How they drive is in `flow.ts`.
 */
import { vehicleOf } from "../drive/vehicles";
import { finish } from "../map/bites";
import { within } from "./areas";
import { Body, busId, type Phase, type Service, type Way } from "./body";
import type { Crossing } from "./junctions";
import type { Junction } from "./lanes";
import { Line } from "./line";
import { PACE } from "./pace";
import type { Walker } from "./walker";
import type { Flow } from "./flow";



  /** Trams and buses that come near leave the timetable and drive for real. */
  export function board(flow: Flow) {
    for (const service of flow.services) {
      for (let number = 0; number < service.count; number++) {
        if (flow.live.has(`${service.id}:${number}`) || flow.missing(service.id, number)) continue;
        const place = service.place(number, flow.now);
        const spot = place && service.legs[place.leg]?.spot(place.at);
        if (!spot || !within(flow.area, spot[0] as number, spot[1] as number)) continue;
        launch(flow, service, number, place);
        // The others go on by the timetable, and come next time.
        if (flow.enough()) return;
      }
    }
  }

  function launch(flow: Flow, service: Service, number: number, place: { leg: number; at: number }) {
    const { kind, long, wide, phases } = service;
    const b = new Body(busId(service.id, number), kind, long, wide, 0.5);
    b.colour = service.colour ?? b.colour;
    b.service = service;
    b.number = number;
    b.top = PACE[kind].top;
    if (kind === "bus") b.vehicle = vehicleOf("citybus");
    const time = service.timeOf(number, flow.now);
    let phase = phases.length - 1;
    while (phase > 0 && (phases[phase] as Phase).time > time) phase--;
    b.phase = phase;
    const { from, to } = phases[phase] as Phase;
    enterLeg(flow, b, place.leg, place.at);
    const touch = (car: boolean): Body | null => {
      for (let s = b.s - long / 2; s <= b.s + long / 2 + 1; s += 1.5) {
        b.locate(s, flow.spot);
        const skip = (o: Body | Walker) => !(o instanceof Body) || o.car !== car;
        const who = flow.crowd.hit(flow.spot.x, flow.spot.y, wide / 2, skip);
        if (who) return who as Body;
      }
      return null;
    };
    // Where another one is already, it waits behind it.
    while (touch(false)) {
      if (b.s - 4 < from) return;
      b.s -= 4;
    }
    for (let car = touch(true); car && flow.bodies.includes(car); car = touch(true)) {
      flow.drop(car);
      flow.bodies.splice(flow.bodies.indexOf(car), 1);
      flow.mark();
    }
    b.was = b.s;
    join(flow, b);
    b.v = from === to ? 0 : Math.min(b.top * 0.7, Math.sqrt(1.5 * Math.max(0, to - b.s)));
    flow.bodies.push(b);
    flow.live.set(`${service.id}:${number}`, b);
    flow.put(b);
  }

  export function wayOf(flow: Flow, service: Service, leg: number): Way {
    return flow.ways.get(`${service.id}:${leg}`) ?? finish(layWay(flow, service, leg));
  }

  /** The junctions of a leg, in order. For a ring they go on after the end. In small bites: it is a lot. */
  export function* layWay(flow: Flow, service: Service, leg: number): Generator<void, Way> {
    const key = `${service.id}:${leg}`;
    const { long, ring, spot } = service.legs[leg] as Service["legs"][number];
    const more = ring ? 160 : 0;
    const [x, y, at]: [number[], number[], number[]] = [[], [], []];
    for (let s = -more; ; s = Math.min(long + more, s + 2)) {
      const p = spot(ring ? ((s % long) + long) % long : s);
      x.push(p[0] as number);
      y.push(p[1] as number);
      at.push(s);
      if (s >= long + more) break;
    }
    const crossings: Crossing[] = [];
    let open: { junction: Junction; first: number } | null = null;
    const close = (from: { junction: Junction; first: number }, last: number) => {
      const { junction, first } = from;
      if (last - first < 2) return;
      const part = (list: number[]) => list.slice(first, last + 1);
      const line = new Line(part(x), part(y));
      const arm = flow.roads.onJunction(junction, x[first] as number, y[first] as number);
      const to = flow.roads.onJunction(junction, x[last] as number, y[last] as number);
      if (!arm) return;
      const out = `${service.kind} ${to?.stretch.id}:${to?.end}`;
      const own = { from: at[first] as number, to: at[last] as number, out };
      crossings.push({ junction, arm, line, ...own, granted: false, since: Infinity });
    };
    for (let i = 0; i < x.length; i++) {
      if (i % 50 === 49) yield;
      const [px, py] = [x[i] as number, y[i] as number];
      let here: Junction | null = null;
      for (const j of flow.roads.junctionsIn(px - 70, py - 70, px + 70, py + 70)) {
        if ((j.x - px) ** 2 + (j.y - py) ** 2 > j.reach * j.reach) continue;
        if (!flow.roads.onJunction(j, px, py)) continue;
        here = j;
        if (j === open?.junction) break;
      }
      if (open && open.junction !== here) {
        close(open, i - 1);
        open = null;
      }
      if (here && !open) open = { junction: here, first: i };
    }
    if (open) close(open, x.length - 1);
    // One that came near in the meantime worked it out already.
    const made = flow.ways.get(key) ?? { line: new Line(x, y, at), crossings };
    flow.ways.set(key, made);
    return made;
  }

  function enterLeg(flow: Flow, b: Body, leg: number, at: number) {
    const { line } = wayOf(flow, b.service as Service, leg);
    b.leg = leg;
    b.s = at;
    b.was = at;
    const start = line.at[0] as number;
    b.pieces = [{ line, start, skip: start }];
  }

  /** Looks up the junctions from where it is. The ones it stands on are its own at once. */
  function join(flow: Flow, b: Body) {
    for (const c of b.crossings) flow.junctions.leave(b, c);
    b.crossings = [];
    const [tail, nose] = [b.s - b.long / 2, b.s + b.long / 2];
    for (const c of wayOf(flow, b.service as Service, b.leg).crossings) {
      if (c.to < tail) continue;
      const own = { ...c, granted: false, since: Infinity };
      b.crossings.push(own);
      if (own.from < nose) flow.junctions.take(b, own);
    }
  }

  export function nextPhase(flow: Flow, b: Body) {
    const service = b.service as Service;
    const before = service.phases[b.phase] as Phase;
    b.stood = 0;
    b.phase = (b.phase + 1) % service.phases.length;
    const { leg, from } = service.phases[b.phase] as Phase;
    if (leg !== before.leg) {
      enterLeg(flow, b, leg, from);
      join(flow, b);
    } else if (Math.abs(b.s - from) > 1) {
      // Round on a ring: the same spot has a lower number now.
      const back = b.s - from;
      b.s -= back;
      b.was -= back;
      join(flow, b);
    }
  }
