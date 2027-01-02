/** Everything alive on the streets as boxes for the graphics card: cars, people and traffic lights. */

import { HITCH } from "../drive/vehicles";
import type { Middle } from "../map/middle";
import { heightAt } from "../map/terrain";
import { type City, SPOT, SPOT_STRIDE, type Terrain } from "../map/types";
import { toolOf } from "../people/temper";
import type { Bite } from "../play/bites";
import type { Limps } from "../play/limp";
import type { Mess } from "../play/mess";
import { ofArmy } from "../play/policecars";
import type { Sea } from "../play/sea";
import type { Strays } from "../play/strays";
import type { Garage } from "../shops/garages";
import type { Inside } from "../shops/inside";
import { alleysOf } from "../traffic/alleys";
import type { Body } from "../traffic/body";
import { rampsOf } from "../traffic/ferries";
import type { Flow } from "../traffic/flow";
import { lightOf } from "../traffic/junctions";
import { isSmall } from "../traffic/roads";
import type { Walker } from "../traffic/walker";
import { drawAlleyLife } from "./alleys";
import { drawCart } from "./carts";
import { drawDoll } from "./doll";
import { drawFerry } from "./ferry";
import { drawPerson } from "./folk";
import { drawStray } from "./folk/carried";
import { fleeOf } from "./folk/figure";
import type { Pose } from "./folk/pose";
import { type Bounds, Packer } from "./gl";
import { drawCall } from "./law";
import type { Layers } from "./layers";
import { drawLeft, drawRound } from "./rounds";
import { type Colour, PATTERN, Solids } from "./solids";
import { drawVehicle } from "./vehicles";
import { drawTrailer } from "./vehicles/trailers";
import { drawHauler, drawWelding } from "./works";

const LIGHTS: Record<"green" | "amber" | "red", Colour> = {
  green: [70, 255, 140],
  amber: [255, 190, 50],
  red: [255, 60, 50],
};

/** From higher than this only the main boxes of a car are drawn, and no people. In metres of map on screen. */
const [PLAIN_CARS, PLAIN_FOLK, NO_FOLK, NO_CARTS] = [420, 150, 520, 300];

/** Metres per second from which somebody runs, and does not walk any more. */
const RUNS = 3.2;
/** Metres of a long line that are looked up at once: whether they are in a shop. */
const PIECE = 0.4;

const FOUNTAINS = new WeakMap<City, [number, number][]>();
/** Where all the fountains of a city are. */
function fountainsOf(city: City): [number, number][] {
  let list = FOUNTAINS.get(city);
  if (!list) {
    list = [];
    for (const { spots, spotKind } of city.islands) {
      for (let s = spotKind.indexOf(SPOT.fountain); s >= 0; ) {
        list.push([spots[s * SPOT_STRIDE] as number, spots[s * SPOT_STRIDE + 1] as number]);
        s = spotKind.indexOf(SPOT.fountain, s + 1);
      }
    }
    FOUNTAINS.set(city, list);
  }
  return list;
}
/** Water that jumps from the bowls of a fountain into the basin, and rings where it lands. */
function jets(o: Solids, now: number) {
  const white: Colour = [206, 232, 250];
  for (let k = 0; k < 10; k++) {
    const angle = (k / 10) * Math.PI * 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    for (let n = 0; n < 5; n++) {
      const t = (now * 0.95 + n / 5 + (k % 2) * 0.1) % 1;
      const [far, z] = [0.4 + t * 2.7, 2.75 + t * 2.1 - t * t * 4.2];
      const r = 0.07 + t * 0.05;
      o.box([c * far - r, c * far + r], [s * far - r, s * far + r], [z, z + r * 2], white);
    }
    const t = (now * 0.95 + (k % 2) * 0.1) % 1;
    const [a, b, r] = [c * 3.1, s * 3.1, 0.12 + t * 0.3];
    const pale: Colour = [150 - t * 70, 196 - t * 60, 232 - t * 40];
    o.box([a - r, a + r], [b - r, b + r], [0.65, 0.66 + (1 - t) * 0.05], pale);
  }
  for (let n = 0; n < 4; n++) {
    const t = (now * 1.6 + n / 4) % 1;
    const z = 2.86 + t * 1.6 - t * t * 1.5;
    o.box([-0.09, 0.09], [-0.09, 0.09], [z, z + 0.2], white);
  }
}

/** A foreman waves a machine in now and then, and so does who waits for a box. */
const waves = (w: Walker, now: number) =>
  (w.kind.name === "foreman" || w.kind.name === "lasher") &&
  (now * 0.11 + w.look.dice) % 1 < 0.4 &&
  (now * 1.3) % 1 < 0.6;

export class Life implements Layers {
  readonly solids: Solids;
  readonly glows = new Packer();
  /** What to cut out of the houses, where there is a hole in one. */
  bites: Bite[] = [];
  /** Whoever is in a shop. That has light and a floor of its own, `level` metres high. */
  readonly inner = new Solids((x, y) => (this.below ? this.high(x, y) : this.level));
  level = 0;
  /** This is a picture of the metro: everything in it counts from the street, as it does up there. */
  below = false;
  /** What is down in a storm drain, and what is below a bridge there: you see that through the deck. */
  readonly low: Solids;
  readonly ghost: Solids;
  /** What hangs in the air over everything else. */
  readonly above: Solids;
  /** The car park building whoever plays is in, and between which heights things are seen there. */
  garage: Garage | null = null;
  storey = { low: 0, high: 0 };
  private readonly unseen = new Solids(() => 0);
  /** What whoever plays took or broke. */
  gone: ReadonlySet<string> | null = null;
  /** How much light the lamps give, from 0 at noon to 1 at night. */
  dark = 1;
  /** Whoever looks does not want flashes. */
  calm = false;
  /** Who is a ragdoll now. */
  dolls: Limps | null = null;
  /** Dogs that ran away from whoever walked them. */
  strays: Strays | null = null;
  /** What crashes and blows leave behind, for who flinches now. */
  mess: Mess | null = null;
  /** The waves that boats lie on, where somebody plays. Then their wakes are drawn on the water itself. */
  sea: Sea | null = null;
  /** `high`: how high the ground is, for who can be on another land too. */
  constructor(
    terrain: Terrain,
    private readonly high = (x: number, y: number): number => heightAt(terrain, x, y),
  ) {
    this.solids = new Solids(high);
    this.low = new Solids(high);
    this.ghost = new Solids(high);
    this.above = new Solids(high);
  }
  /** The shop or the floor whoever plays is in: what happens there has its light and its height. */
  shop: Pick<Inside, "covers" | "open" | "unit"> | null = null;
  /** The moment at which the ferries are drawn, when somebody plays: see `clock` in `features/ships/rules.ts`. */
  sails: number | null = null;
  /**
   * A safehouse goes on below the street, so what drives and walks up there is not in it (feedback 236). And an officer in
   * the hall of a mall is not on the floor above it.
   */
  private get apart(): boolean {
    const { den, level = 0 } = this.shop?.unit.mall ?? {};
    return den !== undefined || level !== 0;
  }
  /** The same for a car: with its nose in a shop that is open to the street, all of it belongs there. */
  layerOf(flow: Flow, c: { x: number; y: number; h: number; dir: number; long: number }): Solids {
    if (this.shop?.open && Math.abs(c.h) < 1) {
      const [dx, dy] = [(Math.cos(c.dir) * c.long) / 2, (Math.sin(c.dir) * c.long) / 2];
      for (const k of [1, -1]) if (this.shop.covers(c.x + dx * k, c.y + dy * k)) return this.inner;
    }
    return this.layer(flow, c.x, c.y, c.h);
  }
  /** How far the floor there lies above the ground: the tiles of a shop would hide what lies flat on it. */
  floor(x: number, y: number): number {
    return this.shop?.covers(x, y) ? 0.05 : 0;
  }
  /** Where something at this height belongs. */
  layer(flow: Flow | null, x: number, y: number, h: number): Solids {
    if (this.below || (!this.apart && this.shop?.covers(x, y))) return this.inner;
    // In a car park building only what is on the floor you see, or on its ramp.
    if (this.garage?.holds(x, y)) {
      const { low, high } = this.storey;
      return h > low - 0.5 && h < high ? this.inner : this.unseen;
    }
    if (h > -1.2) return this.solids;
    return flow?.decks.over(x, y) ? this.ghost : this.low;
  }
  /** Upstairs a page only hears of who is on that floor too. The street is above a safehouse, so nobody from there is in it. */
  private folkAt(flow: Flow, { x, y, low }: Walker): Solids {
    const up = (this.shop?.unit.mall?.level ?? 0) !== 0;
    return up ? this.roomAt(flow, x, y, low) : this.layer(flow, x, y, low);
  }
  /** The same for what is in the room with them, wherever that is: shots, and a bag on the floor. */
  roomAt(flow: Flow, x: number, y: number, h: number): Solids {
    return this.apart && this.shop?.covers(x, y) ? this.inner : this.layer(flow, x, y, h);
  }

  /**
   * A straight line that can go into a shop or out of it, such as a shot (feedback 282): what is in there has a layer of its own,
   * and under its floor nobody would see the rest. `at`: the layer so many metres along it, in the measures of the line. `box`:
   * a box along it, in as many pieces as there are layers.
   */
  line(flow: Flow, { x, y, h, dir }: { x: number; y: number; h: number; dir: number }) {
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const layer = (a: number) => this.roomAt(flow, x + c * a, y + s * a, h);
    const at = (a: number) => layer(a).at(x, y, c, s, h);
    type Box = Parameters<Solids["box"]>;
    const box = ([a0, a1]: Box[0], ...more: [Box[1], Box[2], Box[3], Box[4]?, Box[5]?]) => {
      let from = a0;
      for (let a = a0; a < a1; ) {
        const now = layer(a);
        const next = Math.min(a1, a + PIECE);
        if (next === a1 || layer(next) !== now) {
          at(a).box([from, next], ...more);
          from = next;
        }
        a = next;
      }
    };
    return { at, box };
  }

  private all(): Solids[] {
    return [this.solids, this.low, this.ghost, this.above, this.inner, this.unseen];
  }
  /** From where all lists of this picture count. Say it before something is built in here. */
  countsFrom(middle: Middle) {
    for (const s of this.all()) s.countsFrom(middle);
    this.glows.from = middle;
  }
  /** Begins a new picture. */
  clear() {
    for (const s of this.all()) {
      s.out.clear();
      s.tips.clear();
    }
    this.glows.clear();
    // A new list: the houses still have the last one.
    this.bites = [];
  }
  /** Works out one picture. `now` in seconds, `height` is how many metres fit on the screen. */
  fill(flow: Flow, now: number, view: Bounds, height: number, people: boolean) {
    this.clear();
    const part = flow.part(now);
    const on = (x: number, y: number, more: number) =>
      x > view.x0 - more && x < view.x1 + more && y > view.y0 - more && y < view.y1 + more;
    for (const b of flow.bodies) {
      if (b.car && on(b.x, b.y, 14)) this.car(b, part, now, height > PLAIN_CARS);
    }
    for (const r of flow.rounds.at(now, view.x0 - 40, view.y0 - 40, view.x1 + 40, view.y1 + 40)) {
      const under = r.boat ? flow.rounds.under(r) : null;
      drawRound(this, r, now, height > PLAIN_CARS, under);
    }
    for (const r of flow.rounds.left) if (on(r.x, r.y, 12)) drawLeft(this, r);
    for (const s of flow.ferries.all(this.sails ?? now)) {
      if (!on(s.x, s.y, 45)) continue;
      const [dx, dy] = [Math.cos(s.dir), Math.sin(s.dir)];
      drawFerry(this.solids.at(s.x, s.y, dx, dy), rampsOf(s), now);
    }
    const { works } = flow;
    for (const h of works.haulers(now, view.x0 - 20, view.y0 - 20, view.x1 + 20, view.y1 + 20)) {
      drawHauler(this, h, now, height > PLAIN_FOLK * 1.6);
    }
    if (people && height < PLAIN_FOLK * 1.6) {
      const at = [view.x0 - 5, view.y0 - 5, view.x1 + 5, view.y1 + 5] as const;
      for (const c of works.near(...at).crew) {
        if (c.who === "welder" && flow.people.at(c.id)) drawWelding(this, c, now);
      }
    }
    if (height < NO_CARTS) {
      for (const [x, y] of fountainsOf(flow.city)) if (on(x, y, 6)) jets(this.solids.at(x, y), now);
      const { carts } = flow;
      for (const c of carts.near(view.x0 - 4, view.y0 - 4, view.x1 + 4, view.y1 + 4)) {
        drawCart(this, c, carts.smashed.has(c.key), now, people && height < PLAIN_FOLK);
      }
      if (height < PLAIN_FOLK) {
        const { items } = alleysOf(flow.city).near(view.x0, view.y0, view.x1, view.y1);
        for (const i of items) {
          if (on(i.x, i.y, 4) && !this.gone?.has(i.key)) drawAlleyLife(this, i, now);
        }
      }
    }
    if (height < 700) this.signals(flow, now, on);
    if (!people || height > NO_FOLK) return;
    for (const d of this.strays?.all ?? []) {
      if (!on(d.x, d.y, 2)) continue;
      const layer = this.layer(flow, d.x, d.y, d.h);
      drawStray(layer.at(d.x, d.y, d.dx, d.dy, d.h), d.sort, d.steps);
    }
    const plain = height > PLAIN_FOLK;
    for (const w of flow.people.walkers) {
      if (on(w.x, w.y, 3) && !this.isBuried(w)) this.walker(flow, w, now, part, plain);
    }
  }
  /** The metro station whoever plays is in. */
  hall: { deep: boolean; hosts: (w: Walker) => boolean } | null = null;
  /** Down in the metro: in the picture of the street there is nothing of them. */
  private isBuried(w: Walker): boolean {
    if (w.indoors) return w.indoors.level < 0;
    return this.hall?.deep === true && this.hall.hosts(w);
  }
  /** One of them. `own`: the layer they belong to, when that is not the one of where they stand. */
  walker(flow: Flow, w: Walker, now: number, part: number, plain: boolean, own?: Solids) {
    const doll = this.dolls?.of(w);
    // Who hits back while they flinch has to show what is in their hands, and a ragdoll has nothing there.
    if (doll && !(w.state === "fight" && doll.mode === "flinch")) {
      const dizzy = w.state === "lie" && !w.hurt && doll.asleep ? now : null;
      const layer = own ?? this.layer(flow, doll.x, doll.y, doll.floor.z);
      drawDoll(layer, w.look, doll, plain, dizzy);
      return;
    }
    const pose = {
      x: w.px + (w.x - w.px) * part,
      y: w.py + (w.y - w.py) * part,
      dx: w.dx,
      dy: w.dy,
      z: w.pz + (w.z - w.pz) * part + w.low,
      steps: w.steps + w.v * (part - 1) * 0.1,
      pace: w.v,
      clock: now,
      plain,
      out: w.hurt,
      flinch: this.mess?.flinching(w) ?? 0,
    };
    if (w.state === "fight") {
      const tool = toolOf(w.look);
      // As fast as a player hits, however long they wait for the next one.
      const at = (now - w.swungAt) / 0.4;
      const blow = at >= 0 && at < 1 ? { part: at, side: w.swings % 2 ? 1 : -1 } : null;
      const state = w.v > 0.4 ? "run" : "stand";
      const layer = own ?? this.layer(flow, w.x, w.y, w.low);
      drawPerson(layer, w.look, { ...pose, out: false, state, tool, blow } as Pose);
      return;
    }
    const state =
      w.state === "fly" || w.state === "lie"
        ? w.state
        : w.state === "flee"
          ? fleeOf(w.look)
          : w.state === "dodge" || w.kind.runs || w.v > RUNS
            ? "run"
            : w.v > 0.1
              ? "walk"
              : // At a fire they hold up their hands.
                w.hangs && w.state === "stand" && (w.kind.name === "warmer" || waves(w, now))
                ? "hands"
                : w.state === "work" && flow.rescue.kneels(w)
                  ? "kneel"
                  : w.state === "work" && w.kind.name === "firefighter"
                    ? "busy"
                    : w.state === "call"
                      ? "phone"
                      : "stand";
    const layer = own ?? this.folkAt(flow, w);
    drawPerson(layer, w.look, { ...pose, state });
    if (w.state === "call") drawCall(layer, w.x, w.y, w.low + 2.4, now);
  }

  private car(b: Body, part: number, now: number, plain: boolean) {
    const { vehicle } = b;
    if (!vehicle) return;
    const s = b.was + (b.s - b.was) * part;
    const spot = { x: 0, y: 0 };
    /** Puts what follows on two spots of its way, `half` metres before and after its middle. */
    const lay = (at: number, half: number): [number, number, number, number] => {
      b.locate(at - half, spot);
      const [px, py] = [spot.x, spot.y];
      b.locate(at + half, spot);
      const len = Math.hypot(spot.x - px, spot.y - py) || 1;
      const [dx, dy] = [(spot.x - px) / len, (spot.y - py) / len];
      const [x, y] = [(spot.x + px) / 2, (spot.y + py) / 2];
      this.solids.at(x, y, dx, dy, b.highAt(at));
      return [x, y, dx, dy];
    };
    const dress = { colour: b.colour, dice: b.dice, braking: b.braking, clock: now, plain };
    const { long } = vehicle;
    // With a trailer the middle of the whole thing lies far behind the lorry.
    const front = b.trailer ? s + b.long / 2 - long / 2 : s;
    if (b.trailer) {
      lay(front - HITCH.behind - HITCH.middle, 4.5);
      drawTrailer(this.solids, b.trailer, dress);
    }
    const [x, y, dx, dy] = lay(front, long * 0.3);
    drawVehicle(this.solids, vehicle, dress);
    if (plain) return;
    this.beams(x, y, dx, dy, long, b.braking, b.h);
    if (b.stop === null || ofArmy(vehicle.name)) return;
    // An ambulance on its way lights up the street, red and blue in turn.
    const red = Math.sin(now * 11) > 0;
    this.glow(x + dx * 1.5, y + dy * 1.5, 15, red ? [255, 40, 40, 150] : [50, 90, 255, 170]);
  }

  /** A round pool of light. The last number is how strong it is, up to 255. */
  glow(
    x: number,
    y: number,
    wide: number,
    [r, g, b, much]: [number, number, number, number],
    h = 0,
  ) {
    this.glows.at(x, y);
    this.glows.f(1, 0, wide, wide, h);
    this.glows.b(r, g, b, much);
  }

  /** The light in front of a car, and the red behind it. */
  beams(x: number, y: number, dx: number, dy: number, long: number, braking: boolean, h = 0) {
    const g = this.glows;
    const { dark } = this;
    const a = long / 2 + 8;
    if (dark > 0.05) {
      // A depth below zero makes it a beam that gets wider.
      g.at(x + dx * a, y + dy * a);
      g.f(dx, dy, 17, -9, h);
      g.b(255, 232, 180, 190 * dark);
    }
    g.at(x - dx * (long / 2 + 0.8), y - dy * (long / 2 + 0.8));
    g.f(dx, dy, 3.4, 3.4, h);
    g.b(255, 40, 30, (braking ? 170 : 60) * (braking ? 0.3 + 0.7 * dark : dark));
  }

  private signals(flow: Flow, now: number, on: (x: number, y: number, more: number) => boolean) {
    for (const j of flow.lights()) {
      if (!on(j.x, j.y, j.reach)) continue;
      for (const arm of j.arms) {
        const { line } = arm.stretch;
        const s = arm.end === 0 ? arm.stop : line.long - arm.stop;
        const spot = { x: 0, y: 0 };
        line.locate(s, spot);
        const { light } = lightOf(j, arm.group, now);
        // It stands on the right for who drives in, and looks at them.
        const [dx, dy] = [-arm.dx, -arm.dy];
        const off = arm.stretch.half + 0.6;
        const [x, y] = [spot.x - dy * off, spot.y + dx * off];
        const o = this.solids.at(x, y, dx, dy);
        const reach = isSmall(arm.stretch.road) ? 2.4 : 4.6;
        o.box([-0.1, 0.1], [-0.1, 0.1], [0, 5.4], [46, 42, 56]);
        o.box([-0.08, 0.08], [-reach, 0], [5.3, 5.45], [46, 42, 56]);
        for (const b of [-reach, 0]) {
          o.box([-0.22, 0.22], [b - 0.55, b + 0.55], [5.2, 5.62], [28, 25, 36]);
          (["red", "amber", "green"] as const).forEach((c, k) => {
            const lit = c === light;
            const at = b - 0.36 + k * 0.36;
            o.box(
              [-0.15, 0.15],
              [at - 0.15, at + 0.15],
              [5.62, 5.7],
              lit ? LIGHTS[c] : [54, 48, 60],
              lit ? PATTERN.light : 0,
            );
          });
        }
        const [r, g, b] = LIGHTS[light];
        this.glows.at(x + dy * reach, y - dx * reach);
        this.glows.f(1, 0, 6, 6, 0);
        this.glows.b(r, g, b, 25 + 65 * this.dark);
      }
    }
  }
}
