/**
 * What a blow does: fists and a bat on people, a car, and what stands there. What a bullet and a flame share with that is in here too: who gets
 * hurt, what breaks in a shop, and who of all who are there is in reach. And a blow or a flame of somebody else on whoever this is. No screen.
 */
import { inBox, turnTo } from "../../drive/car";
import { FLOORS } from "../../people/arms";
import type { Inside } from "../../shops/inside";
import type { Piece } from "../../shops/pieces";
import { boxesOf } from "../boxes";
import type { Somebody } from "./around";
import { carOf } from "../guest";
import { APART } from "../height";
import type { End } from "../lives";
import type { Muzzle } from "../muzzle";
import { boxOfKerb } from "../nearby";
import type { Shove } from "../shove";
import type { Fight } from "../fight";



  /** Something of theirs lands on somebody who does not play. */
  export function harm(fight: Fight, 
    { walker, person, place }: Pick<Somebody, "walker" | "person" | "place">,
    much: number,
    blow: Shove,
  ) {
    const { me } = fight;
    const { town } = me;
    // In a safehouse everybody is on the same side.
    if (me.safe) return;
    const company = place ?? me.company;
    // Their ragdoll wants to know what hit them.
    const { gun, swings } = fight.arm;
    const cause = gun?.shot === "bullets" ? "shot" : swings ? "swing" : "blow";
    const who = walker ?? company?.people[person ?? -1];
    if (who) town.systems.ragdolls.because(who, cause);
    if (walker) {
      town.punch(walker, much, blow.vx, blow.vy, me, blow.hurts);
    } else if (company && person !== undefined) town.brawl(company, person, much, blow, me);
  }
  /** It went through these windows, so they break. */
  export function smashes(fight: Fight, { x, y }: Muzzle, dir: number, panes: readonly number[] = []) {
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    for (const far of panes) fight.me.cracks(x + c * far, y + s * far, 0.2, c * 4, s * 4);
  }
  /** Something in a shop catches a blow or a bullet. Enough of it, and it breaks (feedback 204). */
  export function wreck(fight: Fight, shop: Inside, piece: Piece, much: number, vx: number, vy: number) {
    const { me } = fight;
    if (much <= 0 || piece.pane || !shop.wears(piece, much)) return;
    const [x, y] = shop.toMap((piece.a0 + piece.a1) / 2, (piece.b0 + piece.b1) / 2);
    me.town.tearDown(piece.key, x, y, vx, vy, piece.kind.name, me);
    // Who guards the place comes for them (decision 562).
    if (shop === me.inside) shop.panic(shop.toRoom(x, y), "blow", me.foeIn(shop), "runs");
  }

  /** Those that something in this direction reaches, the closest first, and no more than it can take. */
  export function among(fight: Fight, dir: number, reach: number) {
    const { arm, me } = fight;
    const { hero } = me;
    /** Metres to it when the blow goes there, or null. `size`: metres from its own middle to its side. */
    const reached = (o: { x: number; y: number }, h: number, size: number): number | null => {
      if (Math.abs(h - hero.h) > APART) return null;
      const [dx, dy] = [o.x - hero.x, o.y - hero.y];
      const far = Math.hypot(dx, dy);
      if (far - size >= reach) return null;
      const wide = arm.wide + Math.atan2(size, Math.max(0.3, far));
      return Math.abs(turnTo(dir, Math.atan2(dy, dx))) < wide ? far : null;
    };
    return <T extends { x: number; y: number }>(
      all: readonly T[],
      h: (o: T) => number,
      size = 0.3,
      most = arm.most,
    ): T[] =>
      all
        .map((o) => ({ o, far: reached(o, h(o), size) }))
        .filter((o): o is { o: T; far: number } => o.far !== null)
        .sort((a, b) => a.far - b.far)
        .slice(0, most)
        .map(({ o }) => o);
  }

  // --- Fists and a bat ---

  /** The blow lands on whatever is there. */
  export function land(fight: Fight, dir: number) {
    const { arm, me } = fight;
    const { town, near, company, hall } = me;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    const [vx, vy] = [c * arm.push, s * arm.push];
    const among = fight.among(dir, arm.reach);

    const folk = among(fight.folk, (o) => o.h);
    for (const who of folk) {
      fight.harm(who, arm.people, { vx, vy, hurts: arm.hurts, burns: false });
    }
    const mates = among(fight.mates, (f) => f.h);
    for (const f of mates) {
      town.strike(f.id, arm.player, vx, vy);
      town.flash("shout", f.x, f.y);
    }
    let hits = folk.length + mates.length;
    // Somebody in between catches it all.
    if (hits === 0 && !company) hits += beats(fight, c, s);
    // The street over their head has windows too, but not for them.
    if (hits === 0 && !hall && !me.safe) {
      const { x, y } = me.hero;
      hits += me.cracks(x + c * arm.reach * 0.7, y + s * arm.reach * 0.7, 0.55, c * 4, s * 4);
    }
    const shop = me.inside ?? (company ? null : me.hole);
    if (shop && hits === 0) {
      // What stands right before them. A bat takes more than one thing along.
      const { x, y } = me.hero;
      const at = shop.toRoom(x + c * arm.reach * 0.7, y + s * arm.reach * 0.7);
      const all = shop.piecesAt(at, 0.45).filter((p) => !p.wall);
      for (const p of all.slice(0, arm.breaks ? 2 : 1)) fight.wreck(shop, p, arm.car, vx, vy);
      hits += all.length;
    }
    if (arm.breaks && !company) {
      const loose = near.kerbs.filter((k) => k.what === "loose" && !k.pole);
      const things = among(loose, (k) => k.h);
      for (const k of things) town.smash(k, vx, vy, me);
      const wood = near.panels.filter(
        ({ kind }) => !kind.heavy && !kind.solid && kind.name !== "wire",
      );
      const boards = among(wood, () => 0, 0.9, 1);
      for (const p of boards) town.tearDown(p.key, p.x, p.y, vx, vy, p.kind.name, me);
      const carts = among(near.carts, () => 0, 0.8, 1);
      for (const cart of carts) town.trample(cart, vx, vy, me);
      hits += things.length + boards.length + carts.length;
    }
    if (hits === 0) return;
    me.shake = Math.max(me.shake, arm.breaks ? 0.22 : 0.07);
    const { x, y, h } = me.hero;
    const somebody = folk.length + mates.length > 0;
    me.mess.noise(somebody ? (arm.breaks ? "whack" : "punch") : "bump", x + c, y + s, 1, h);
  }

  /** Beats the car right in front of them. How many: one, or none. */
  function beats(fight: Fight, c: number, s: number): number {
    const { arm, me } = fight;
    const { hero, town, near, flow, loose } = me;
    const [x, y] = [hero.x + c * arm.reach * 0.75, hero.y + s * arm.reach * 0.75];
    const level = (h: number) => Math.abs(h - hero.h) <= APART;
    const parked = () => {
      const k = near.kerbs.find(
        (o) =>
          o.what === "car" &&
          level(o.h) &&
          Math.abs(o.x - x) + Math.abs(o.y - y) < 16 &&
          inBox(boxOfKerb(o, town.stands.vehicleAt(o)), x, y, 0.25),
      );
      return k ? town.unpark(k) : null;
    };
    const driven = () => {
      const b = flow.bodies.find(
        (o) =>
          o.vehicle !== undefined &&
          o.kind !== "tram" &&
          level(o.h) &&
          boxesOf(o).some((box) => inBox(box, x, y, 0.25)),
      );
      return b ? town.outOfTraffic(b) : null;
    };
    const car = loose.find((o) => level(o.h) && inBox(o, x, y, 0.25)) ?? parked() ?? driven();
    if (!car) return 0;
    town.dent(car, arm.car, c * arm.push, s * arm.push, me);
    return 1;
  }

  /** Another player sets them on fire. */
  export function scalded(fight: Fight, much: number) {
    const { me } = fight;
    if (me.aboard || carOf(me.hero) || me.vitals.condition !== "up") return;
    me.mess.ignite(me.hero, 3);
    me.hurt(much, "friend");
  }
  /** Another player hits them, or the police do. `how`: what it is called when it is the last bit. */
  export function beaten(fight: Fight, much: number, vx: number, vy: number, how: End = "friend") {
    const { me } = fight;
    const { hero } = me;
    if (me.aboard || me.vitals.condition !== "up") return;
    if (carOf(hero)) {
      // Through the window: nobody falls over in there.
      me.shake = Math.max(me.shake, 0.2);
      me.hurt(much, how);
      return;
    }
    if (much >= FLOORS) {
      me.throws(how);
      // Nobody flies through the wall of a shop.
      if (!me.inside) me.knock(vx, vy);
      hero.down = 0.7;
    } else if (me.hall) me.travels?.nudge(hero, vx * 0.04, vy * 0.04);
    else if (!me.inside) [hero.x, hero.y] = [hero.x + vx * 0.04, hero.y + vy * 0.04];
    me.shake = Math.max(me.shake, 0.2);
    me.mess.flinch(hero);
    me.town.splash(hero.x, hero.y, vx * 0.4, vy * 0.4, hero.h);
    me.hurt(much, how);
  }
