/**
 * Who is a ragdoll now, and what it bleeds. Only pages with a screen have this. The owner's device says where
 * somebody ends up (`People`, `World`), and every page works out the arms, legs and blood around that spot by
 * itself. So nothing of it goes over the wire, and two pages may differ in how an arm lies.
 *
 * The blood comes from what a body really touches: how hard it lands, whether it slides, and which wall it
 * hits. See docs/crime-or-die/ragdolls.md.
 */
import { inBox, STEP, speedOf } from "../../drive/car";
import { hash, unit } from "../../map/num";
import { carOf, type Guest } from "../../play/guest";
import { CAR, type Limps, PART, SHOP_FLOOR, WALL } from "../../play/limp";
import { solidsNear, solidsOf } from "../../play/solid";
import type { Town } from "../../play/town";
import type { Rider } from "../../play/vessel";
import { type Company, isHall } from "../../shops/company";
import { BOX, Doll, FLINCHES, MOST_BOXES, PARTS, RISE } from "./rules-body";

/** What threw them. It says where the push lands: a car takes the legs away, a fist the head. */
export type Cause = "car" | "blow" | "swing" | "shot" | "blast";
/** The most that move at once. Who comes after that falls the simple way, as in `tumble` of `draw/folk/moves.ts`. */
export const MOST_AWAKE = 24;
/** The most there are, also those that lie still. */
const MOST = 60;
/** Metres from who plays. Further away nobody sees an arm. */
const SEEN = 48;
/** Steps between two looks at what stands round a body. In between a car drives on by its own speed. */
const LOOKS = 5;
/** Further than this from its spot, and cars go through it: it has to get there first. */
const LEASH = 1.7;
/** Slower than this, a throw is a blow. For pages that do not know what it was. */
const HARD = 5;
/** Metres per second: softer than this nothing bleeds, against the street and against a wall. */
const [LANDS, SMACKS] = [2.4, 3.2];
/** Seconds between two marks of the same body. */
const [SPOTS, WALLS] = [0.11, 0.3];
/** How a friend is when they are on their feet. "inside" is that in a shop, and "station" on a platform. */
const UPRIGHT = new Set(["stand", "walk", "run", "inside", "station"]);

/** Where somebody is, as everybody agrees on. */
interface Spot {
  x: number;
  y: number;
  /** How high the floor is there. */
  h: number;
  vx: number;
  vy: number;
  vz: number;
  dx: number;
  dy: number;
  /** In the air or sliding, and off their feet. */
  moves: boolean;
  down: boolean;
  /** Needs an ambulance. */
  hurt: boolean;
  /** The shop or the station they are in. */
  inside?: Company | null;
}

export interface Limp {
  readonly doll: Doll;
  /** The shop or the station they are in, or null for the street. */
  inside: Company | null;
  /** In which step it looks round: see `LOOKS`. */
  readonly turn: number;
  /** How much they bleed, from 0 to 1. Every hard blow makes it more. */
  open: number;
  hurt: boolean;
  /** The step in which they were here last. */
  seen: number;
  /** When it left its last mark on the street and on a wall, and was last driven over. */
  spotted: number;
  smacked: number;
  crushed: number;
  /** Where its trail over the street goes on. */
  tx: number;
  ty: number;
}

/**
 * The system of it: `town.systems.ragdolls`. It has no `step`, and so no line in a list: `dirty` of `Town` calls `moves` by its name, between the
 * blood and the dogs that ran away, and the owner's device never does. So nobody has a body there, but it is asked all the same: who was
 * thrown by what, and a deck that turns takes its riders along through `rides`. A page has this same class. It sends nothing and hears nothing.
 */
export class Ragdolls implements Limps {
  readonly all = new Map<object, Limp>();
  private readonly spare: Doll[] = [];
  private readonly causes = new Map<object, { cause: Cause; at: number }>();
  /** How many there were. Not `tick`: the town would call that. */
  private steps = 0;
  private thrown = 0;
  private made = 0;
  /** How many moved in the last step. */
  awake = 0;

  constructor(private readonly town: Town) {}

  private roll(): number {
    return unit(hash(this.thrown++, 13, 5, 29));
  }
  private either(): number {
    return this.roll() * 2 - 1;
  }

  /** The body to draw for somebody, or null when they are on their own feet. */
  of(who: object): Doll | null {
    return this.all.get(who)?.doll ?? null;
  }
  /** Says what is about to throw them. Without that it is a guess from how fast they go. */
  because(who: object, cause: Cause) {
    if (this.causes.size > 60) this.causes.clear();
    this.causes.set(who, { cause, at: this.steps });
  }

  /** A blow goes through somebody who stays on their feet: the head snaps back and the arms swing. */
  flinch(
    who: object,
    x: number,
    y: number,
    h: number,
    dx: number,
    dy: number,
    vx: number,
    vy: number,
    inside: Company | null = null,
  ) {
    const old = this.all.get(who);
    if (old && old.doll.mode !== "flinch") return;
    const b = old ?? this.take(who);
    if (!b) return;
    b.inside = inside;
    const { doll } = b;
    if (!old) {
      Object.assign(doll.root, { x, y, dx, dy, vx: 0, vy: 0, moves: false });
      Object.assign(doll.floor, { z: h, gx: 0, gy: 0 });
      doll.count = 0;
      doll.stand();
    }
    doll.become("flinch");
    const v = Math.hypot(vx, vy) || 1;
    const [ux, uy] = [vx / v, vy / v];
    const hard = 3.6 + Math.min(3, v * 0.5);
    // One hand hits one side, so they turn a bit too.
    const side = this.roll() < 0.5 ? PART.shoulderL : PART.shoulderR;
    doll.push(PART.head, ux * hard * 1.5, uy * hard * 1.5, 0.6);
    doll.push(side, ux * hard, uy * hard, 0);
    for (const i of [PART.handL, PART.handR]) {
      doll.push(i, ux * hard * 0.5 + this.either() * 2, uy * hard * 0.5 + this.either() * 2, 2);
    }
    b.open = Math.min(1, b.open + 0.12);
    b.seen = this.steps;
  }

  /** One step of `STEP` seconds for all of them. */
  moves() {
    this.steps++;
    const { town } = this;
    for (const w of town.flow.people.walkers) {
      const flies = w.state === "fly";
      if (!flies && !this.all.has(w)) continue;
      const { x, y, low: h, vx, vy, vz, dx, dy, hurt } = w;
      const down = flies || w.state === "lie";
      // An officer who came into the shop of whoever plays here falls on that floor.
      const inside = town.guests.reduce<Company | null>(
        (own, g) => own ?? g.shares?.(w) ?? null,
        null,
      );
      this.follow(w, { x, y, h, vx, vy, vz, dx, dy, moves: flies, down, hurt, inside });
    }
    for (const g of town.guests) {
      this.player(g);
      if (g.company) this.shoppers(g.company);
    }
    this.pile();
    this.awake = 0;
    for (const [who, b] of this.all) {
      if (b.seen !== this.steps) {
        this.drop(who, b);
        continue;
      }
      if (this.steps % 4 === 0) this.drivenOver(b);
      const { doll } = b;
      if (!doll.asleep) {
        this.awake++;
        if (doll.mode === "limp") this.look(b);
        doll.step(STEP);
        if (doll.mode === "limp") this.bleed(b);
      }
      const over = doll.mode === "rise" ? RISE : doll.mode === "flinch" ? FLINCHES : Infinity;
      if (doll.age >= over) this.drop(who, b);
    }
  }

  /**
   * Takes along whoever lies on a deck or on a loose part of a pier that moved on. `isOn`: whether one lies on it, `carry`: moves what
   * it gets to where that spot is now, and gives back how far it turned.
   */
  rides(
    isOn: (x: number, y: number, h: number) => boolean,
    carry: (riders: Rider[]) => number,
  ): number {
    const own = [...this.all.values()].filter(({ doll, inside }) => {
      return inside === null && isOn(doll.x, doll.y, doll.floor.z);
    });
    const spots = own.map(({ doll: { x, y } }) => ({ x, y }));
    const turned = carry(spots);
    own.forEach((b, k) => {
      const { doll } = b;
      const { x, y } = spots[k] as Rider;
      const [dx, dy] = [x - doll.x, y - doll.y];
      doll.carried(dx, dy, turned);
      [b.tx, b.ty] = [b.tx + dx, b.ty + dy];
    });
    return turned;
  }

  /** Bodies that touch push each other away, so they lie over one another. */
  private pile() {
    const all = [...this.all.values()].filter(({ doll }) => doll.mode !== "flinch");
    // Whom they lay on got up or was taken away.
    for (const { doll } of all) if (this.awake < MOST_AWAKE && doll.sags) doll.wake();
    if (all.length < 2 || all.every(({ doll }) => doll.asleep)) return;
    for (const { doll } of all) doll.round();
    all.forEach((a, k) => {
      for (let n = k + 1; n < all.length; n++) {
        const b = all[n] as Limp;
        if (a.inside === b.inside) Doll.press(a.doll, b.doll, this.awake < MOST_AWAKE);
      }
    });
  }

  /** Who is in the shop or the station of whoever plays here. They slide over the floor and never fly. */
  private shoppers(inside: Company) {
    for (const p of inside.people) {
      const down = p.down > 0;
      if (!down && !this.all.has(p)) continue;
      const [x, y] = inside.toMap(p.a, p.b);
      const [dx, dy] = inside.wayOnMap(p.da, p.db);
      const [vx, vy] = inside.wayOnMap(p.va, p.vb);
      const v = Math.hypot(vx, vy);
      this.follow(p, {
        ...{ x, y, h: inside.heightOf(p) + SHOP_FLOOR, vx, vy, vz: Math.min(1.5, v * 0.3), dx, dy },
        ...{ moves: down && v > 0.4, down, hurt: p.hurt, inside },
      });
    }
  }

  /** Whoever plays on this page, and the friends they see. */
  private player(g: Guest) {
    const { hero } = g;
    const inside = g.company ?? null;
    const away = g.away && !inside;
    const { x, y, vx, vy, vz, dx, dy, z } = hero;
    const h = inside ? hero.h + SHOP_FLOOR : hero.h;
    const [flies, sits] = [z > 0 || vz > 0, carOf(hero) !== null];
    // Who only drops off a kerb stays on their feet.
    const down = hero.down > 0 || z > 1.2;
    if (!sits && !away && !hero.swims && (down || this.all.has(hero))) {
      const moves = flies || Math.hypot(vx, vy) > 0.4;
      this.follow(hero, { x, y, h, vx, vy, vz, dx, dy, moves, down, hurt: false, inside });
    }
    for (const f of g.friends ?? []) {
      const flying = f.state === "fly" || f.state === "flail";
      const lies = flying || f.state === "lie" || f.state === "down";
      if ((f.shop !== 0 && f.shop !== inside?.id) || !(lies || this.all.has(f))) continue;
      if (!lies && !UPRIGHT.has(f.state)) continue;
      const { dir = 0, vx: fx = 0, vy: fy = 0 } = f;
      this.follow(f, {
        ...{ x: f.x, y: f.y, h: f.shop && !isHall(f.shop) ? SHOP_FLOOR : f.h, vx: fx, vy: fy },
        vz: flying ? Math.hypot(fx, fy) * 0.3 : 0,
        ...{ dx: Math.cos(dir), dy: Math.sin(dir), moves: flying, down: lies },
        hurt: f.state === "down",
        inside: f.shop ? inside : null,
      });
    }
  }

  private take(who: object): Limp | null {
    if (this.awake >= MOST_AWAKE) return null;
    if (this.all.size >= MOST) {
      // The one that lies there longest goes back to the simple way.
      const old = [...this.all].find(([, b]) => b.doll.asleep);
      if (!old) return null;
      this.drop(...old);
    }
    this.awake++;
    const b: Limp = {
      doll: this.spare.pop() ?? new Doll(),
      turn: this.made++,
      inside: null,
      ...{
        open: 0,
        hurt: false,
        seen: this.steps,
        spotted: 0,
        smacked: 0,
        crushed: 0,
        tx: 0,
        ty: 0,
      },
    };
    this.all.set(who, b);
    return b;
  }
  private drop(who: object, b: Limp) {
    this.all.delete(who);
    // Who lay on them falls down.
    for (const o of this.all.values()) if (o.doll.on === b.doll) o.doll.wake();
    if (this.spare.length < MOST_AWAKE) this.spare.push(b.doll);
  }

  /** Keeps the body of somebody at the spot where they are, and lets it fall when they do. */
  private follow(who: object, s: Spot) {
    const known = this.all.get(who);
    if (!known && (this.town.closest(s.x, s.y)?.far ?? Infinity) > SEEN) return;
    // Somebody who lay there already when they came into view. In a shop nobody is thrown first.
    if (!known && !s.moves && !s.inside) return;
    const b = known ?? this.take(who);
    if (!b) return;
    b.inside = s.inside ?? null;
    b.seen = this.steps;
    b.hurt = s.hurt;
    const { doll } = b;
    const { x, y, vx, vy, dx, dy, moves } = s;
    Object.assign(doll.root, { x, y, vx, vy, dx, dy, moves });
    if (!known) this.lift(doll, s);
    if (s.down && (!known || doll.mode !== "limp")) this.fling(who, b, s);
    else if (!s.down && doll.mode === "limp") doll.become("rise");
    if (moves && doll.asleep) doll.become("limp");
  }
  private lift(doll: Doll, s: Spot) {
    Object.assign(doll.floor, { z: s.h, gx: 0, gy: 0 });
    doll.count = 0;
    doll.stand();
  }

  /** What threw them gets hold of one end of them, so they turn. */
  private fling(who: object, b: Limp, s: Spot) {
    const { doll } = b;
    if (doll.mode === "rise") {
      // Hit again while they got up.
      this.lift(doll, s);
    }
    doll.become("limp");
    const v = Math.hypot(s.vx, s.vy);
    const [ux, uy] = v > 0.1 ? [s.vx / v, s.vy / v] : [-s.dx, -s.dy];
    const why = this.causes.get(who);
    this.causes.delete(who);
    // On another page the news comes a bit later than what caused it.
    const cause = why && this.steps - why.at < 40 ? why.cause : v < HARD ? "blow" : "car";
    for (let i = 0; i < PARTS; i++) {
      const loose = i >= PART.elbowL && i !== PART.hipL && i !== PART.hipR ? 0.5 + v * 0.13 : 0.1;
      const [ax, ay, az] = [this.either(), this.either(), this.either()];
      doll.push(i, ax * loose, ay * loose, Math.max(0, s.vz) + az * loose);
    }
    if (cause === "car") {
      // The bumper takes the legs, and the head comes down on the bonnet.
      doll.spin(ux, uy, -Math.min(8, 1.5 + v * 0.42), this.either() * Math.min(6, 1 + v * 0.3));
    } else if (cause === "blow") {
      doll.spin(ux, uy, 1.5, this.either() * 2.5);
      doll.push(PART.head, ux * 4, uy * 4, 1.2);
      // The knees give way.
      for (const i of [PART.kneeL, PART.kneeR]) doll.push(i, ux * 1.4, uy * 1.4, 0);
    } else if (cause === "swing") {
      // A bat comes round from the side: it lifts them, and turns them like a top.
      doll.spin(ux, uy, 2.4, 5 + this.roll() * 2);
      doll.push(PART.head, ux * 6, uy * 6, 2);
      for (let i = 0; i < PARTS; i++) doll.push(i, 0, 0, 0.7);
    } else if (cause === "shot") {
      const side = this.roll() < 0.5 ? PART.shoulderL : PART.shoulderR;
      doll.push(side, ux * 5, uy * 5, 0.5);
      doll.spin(ux, uy, 0.7, 0);
    } else {
      doll.spin(ux, uy, this.either() * 7, this.either() * 6);
    }
    b.open = Math.min(1, b.open + (s.hurt ? 0.6 : 0.25) + Math.min(0.3, v * 0.02));
    [b.tx, b.ty] = [s.x, s.y];
  }

  /** What stands round it, and the floor below it. */
  private look({ doll, turn, inside }: Limp) {
    const { town } = this;
    const { floor, boxes, root } = doll;
    const high = doll.z;
    const f = inside ? null : town.floors.at(doll.x, doll.y, Math.max(high, floor.z));
    if (f) {
      floor.z = f.z;
      // The side of a drain is steeper than anybody can lie on.
      const steep = Math.hypot(f.gx, f.gy) > 1.2;
      [floor.gx, floor.gy] = steep ? [0, 0] : [f.gx, f.gy];
    }
    // Not all of them in the same step, or that one would take five times as long.
    if ((this.steps + turn) % LOOKS !== 0 && doll.age > STEP * 1.5) {
      // A car drives on.
      for (let k = 0; k < doll.count * BOX; k += BOX) {
        boxes[k] = (boxes[k] as number) + (boxes[k + 8] as number) * STEP;
        boxes[k + 1] = (boxes[k + 1] as number) + (boxes[k + 9] as number) * STEP;
      }
      return;
    }
    doll.count = 0;
    const near = town.closest(doll.x, doll.y)?.guest.near;
    if (!near) return;
    const strays = Math.hypot(root.x - doll.x, root.y - doll.y) > LEASH;
    const reach = 1.3 + Math.hypot(doll.vx, doll.vy) * STEP * LOOKS;
    const solids = inside
      ? solidsOf(inside, doll.x, doll.y, floor.z, reach)
      : solidsNear(town, near, doll.x, doll.y, floor.z, reach);
    for (const { box, low, top, what } of solids) {
      if (what === CAR && strays && Math.hypot(box.vx, box.vy) > 1) continue;
      if (doll.count === MOST_BOXES) break;
      const k = doll.count++ * BOX;
      boxes[k] = box.x;
      boxes[k + 1] = box.y;
      boxes[k + 2] = Math.cos(box.dir);
      boxes[k + 3] = Math.sin(box.dir);
      boxes[k + 4] = box.long / 2;
      boxes[k + 5] = box.wide / 2;
      boxes[k + 6] = low;
      boxes[k + 7] = top;
      boxes[k + 8] = box.vx;
      boxes[k + 9] = box.vy;
      boxes[k + 10] = what;
    }
  }

  /**
   * An explosion throws up who lies there already. They come down on about the same spot, and lie still again. `h`: how high it went off. The
   * deck of a bridge stops it (decision 600).
   */
  blast(x: number, y: number, reach: number, h = 0) {
    const shop = this.town.guests.find((g) => g.company?.covers(x, y))?.company ?? null;
    for (const b of this.all.values()) {
      const { doll } = b;
      if (doll.mode !== "limp" || doll.root.moves || b.inside !== shop) continue;
      const [ex, ey] = [doll.x - x, doll.y - y];
      const far = Math.hypot(ex, ey) || 1;
      if (far >= reach) continue;
      const lies = { x: doll.x, y: doll.y, h: doll.floor.z };
      if (shop === null && this.town.floors.keepsApart({ x, y, h }, lies)) continue;
      if (doll.asleep) {
        if (this.awake >= MOST_AWAKE) continue;
        this.awake++;
      }
      doll.wake();
      const hard = 1 - far / reach;
      const [ux, uy] = [ex / far, ey / far];
      const [out, up] = [0.5 + hard * 1.5, 1 + hard * 4];
      for (let i = 0; i < PARTS; i++) {
        doll.push(i, ux * out + this.either(), uy * out + this.either(), up + this.either());
      }
      doll.spin(ux, uy, this.either() * 5 * hard, this.either() * 4 * hard);
    }
  }

  /** A car drives over somebody who lies there. */
  private drivenOver(b: Limp) {
    const { doll } = b;
    const { town, steps } = this;
    if (b.inside || doll.mode !== "limp" || doll.z - doll.floor.z > 0.5) return;
    if ((steps - b.crushed) * STEP < 0.3 || doll.root.moves) return;
    const over = (x: number, y: number, vx: number, vy: number) => {
      b.crushed = steps;
      // It takes them along a little. More, and they would lie somewhere else than for the others.
      const drag = Math.min(2.4, Math.hypot(vx, vy) * 0.2) / (Math.hypot(vx, vy) || 1);
      for (let i = 0; i < PARTS; i++) {
        doll.push(i, vx * drag + this.either(), vy * drag + this.either(), 0.6 + this.roll() * 1.5);
      }
      b.open = Math.min(1, b.open + 0.25);
      this.mark(b, x, y, vx, vy, 0.5);
    };
    for (const c of town.loose) {
      if (Math.abs(c.x - doll.x) + Math.abs(c.y - doll.y) > c.long + 2 || speedOf(c) < 2) continue;
      if (Math.abs(c.h - doll.floor.z) > 1 || !inBox(c, doll.x, doll.y, 0.2)) continue;
      over(doll.x, doll.y, c.vx, c.vy);
      return;
    }
    for (const c of town.flow.bodies) {
      if (c.v < 2 || Math.abs(c.h - doll.floor.z) > 1) continue;
      const [ex, ey] = [doll.x - c.x, doll.y - c.y];
      if (Math.abs(ex * c.dx + ey * c.dy) > c.long / 2) continue;
      if (Math.abs(ey * c.dx - ex * c.dy) > c.wide / 2 + 0.2) continue;
      over(doll.x, doll.y, c.dx * c.v, c.dy * c.v);
      return;
    }
  }

  // --- Blood ---

  /** A mark on the street. In water it is gone at once. */
  private mark(b: Limp, x: number, y: number, vx: number, vy: number, size: number) {
    const { z } = b.doll.floor;
    if (this.town.ground.at(x, y, z < -1, z).water) return;
    this.town.mess.spot(x, y, vx, vy, size, z);
  }

  private bleed(b: Limp) {
    const { doll, open } = b;
    const { mess } = this.town;
    const { p, fell, hit, floor, vx, vy } = doll;
    const ago = (since: number) => (this.steps - since) * STEP;
    if (fell.v > LANDS && ago(b.spotted) > SPOTS) {
      const k = fell.part * 3;
      const much = Math.min(1, (fell.v - LANDS + 0.6) / 9) * (0.25 + open * 0.75);
      if (much > 0.03) {
        b.spotted = this.steps;
        this.mark(b, p[k] as number, p[k + 1] as number, vx, vy, 0.12 + much * 0.75);
        if (much > 0.4) mess.spray(p[k] as number, p[k + 1] as number, 0.2, vx, vy, much, floor.z);
      }
      if (fell.v > 6) b.open = Math.min(1, open + fell.v / 60);
    }
    if (hit.v > SMACKS && ago(b.smacked) > WALLS) {
      b.smacked = this.steps;
      const k = hit.part * 3;
      const [x, y, z] = [p[k] as number, p[k + 1] as number, p[k + 2] as number];
      const much = Math.min(1, (hit.v - SMACKS + 1) / 9);
      b.open = Math.min(1, open + much * 0.4);
      // On a car or a tree nothing stays, but the drops still fly.
      if (hit.what === WALL) mess.smack(x, y, z - floor.z, hit.nx, hit.ny, much, floor.z);
      mess.spray(x, y, z - floor.z, hit.nx * 2, hit.ny * 2, much, floor.z);
    }
    const fast = Math.hypot(vx, vy);
    if (doll.z - floor.z > 0.42 || fast < 1.4 || open < 0.3) return;
    const gone = Math.hypot(doll.x - b.tx, doll.y - b.ty);
    if (gone < 0.45) return;
    // Sliding on, they leave a trail. After a jump through the air it begins again.
    if (gone < 1.5) {
      const [x, y] = [(doll.x + b.tx) / 2, (doll.y + b.ty) / 2];
      if (!this.town.ground.at(x, y, floor.z < -1, floor.z).water) {
        mess.drag(x, y, doll.x - b.tx, doll.y - b.ty, 0.1 + open * 0.26, floor.z);
      }
    }
    [b.tx, b.ty] = [doll.x, doll.y];
  }

  /** Where the blood of somebody who lies there runs to, and how big that pool gets. */
  pool(who: object): { x: number; y: number; size: number } | null {
    const b = this.all.get(who);
    if (b?.doll.mode !== "limp") return null;
    const { p, x, y } = b.doll;
    // Who only fell over has a bump on the head. Who is hurt lies in it.
    if (!b.hurt) return { x: p[0] as number, y: p[1] as number, size: 0.16 + b.open * 0.3 };
    return { x, y, size: 1 + b.open * 0.5 };
  }
}
