/**
 * Thrown over by a car or a push, in the air, what they bounce off, and down again: how hard that is, and the blood where they lie. What
 * hurts how much: `people/health.ts`. The body that you see: `dolls.ts`. No screen.
 */
import { STEP, type Box } from "../../drive/car";
import { hash, unit } from "../../map/num";
import { PAIN, painOf } from "../../people/health";
import { CLASH, KEEPS } from "../../traffic/people";
import { APART } from "../height";
import type { Loose } from "../loose";
import { pushOut } from "../nearby";
import { HELMET } from "../safety";
import { BODY, HIT } from "../shove";
import { LEAP } from "./climbing";
import { FURTHEST } from "./steering";
import type { World } from "../world";

/** What it costs to be thrown out of a casino. */
const THROWN_OUT = 8;

  export function topples(me: World) {
    const { dx, dy } = me.hero;
    me.knock(dx * 3, dy * 3);
    me.town.flash("shout", me.hero.x, me.hero.y);
  }

  /** A pool of blood under them when they lie there. Water puts out who burns. */
  export function bleed(me: World) {
    const { mess, hero } = me;
    if (hero.swims) mess.fires.delete(hero);
    if (hero.down <= 0) mess.gotUp(hero);
    else if (me.inside || me.aboard || hero.car) return;
    else if (hero.z <= 0 && hero.vx === 0 && hero.vy === 0) {
      const own = { x: hero.x, y: hero.y, size: 0.4 };
      const { x, y, size } = me.town.dolls.pool(hero) ?? own;
      // Who cannot get up alone bleeds on.
      mess.rests(hero, x, y, me.vitals.condition === "up" ? size : size + 0.6);
    }
  }

  export function meetsCar(me: World, c: Loose) {
    const { town } = me;
    // Without friendly fire a friend still throws them over, but it costs nothing.
    me.runOver(c, c.vx, c.vy, !town.friendlyFire && town.driverOf(c) !== null);
  }
  /** Something that drives touches them. Along its side nothing happens, in front of it they fly. */
  export function runOver(me: World, b: Box, vx: number, vy: number, gently = false) {
    const { hero } = me;
    const v = Math.hypot(vx, vy);
    if (v < HIT || hero.down > 0) return;
    const [dx, dy] = [hero.x - b.x, hero.y - b.y];
    const [ux, uy] = [vx / v, vy / v];
    const [ahead, side] = [dx * ux + dy * uy, dy * ux - dx * uy];
    if (ahead < b.long / 2 - 0.6) return;
    me.fling(ux, uy, v, side, gently);
  }

  /** Over the ground and out of the way, further when it came faster. `gently`: it does not hurt. */
  export function fling(me: World, ux: number, uy: number, v: number, side: number, gently = false) {
    const { hero } = me;
    const push = Math.min(22, 5 + v * 0.75);
    const off = (Math.sign(side) || 1) * push * 0.35;
    me.knock(ux * push - uy * off, uy * push + ux * off, FURTHEST);
    me.town.splash(hero.x, hero.y, hero.vx, hero.vy, hero.h);
    hero.vz = Math.min(6.5, 2.5 + v * 0.3);
    me.shake = Math.max(me.shake, Math.min(1, v / 14));
    me.town.flash("shout", hero.x, hero.y);
    me.harm.throws("car");
    if (!gently) me.hurt(painOf("hit", v), "car");
  }

  export function flies(me: World, vx: number, vy: number) {
    me.knock(vx, vy);
    me.shake = Math.max(me.shake, 0.5);
    me.town.flash("shout", me.hero.x, me.hero.y);
    me.harm.throws("casino");
    me.hurt(THROWN_OUT, "casino");
  }
  export function knock(me: World, vx: number, vy: number, most = 14) {
    const v = Math.hypot(vx, vy);
    const keep = Math.min(0.8, most / v);
    Object.assign(me.hero, {
      vx: vx * keep,
      vy: vy * keep,
      vz: Math.min(6, v * 0.3),
      z: 0.05,
      down: 1.4,
      flails: false,
    });
  }

  export function tumble(me: World) {
    const { hero, travels } = me;
    const flew = hero.z > 0 || hero.vz > 0;
    if (travels?.now) {
      const up = travels.fly(hero, hero.vx * STEP, hero.vy * STEP);
      if (up === null) [hero.vx, hero.vy] = [-hero.vx * 0.3, -hero.vy * 0.3];
      // Over a higher floor they are that much closer to it.
      else hero.z = Math.max(0, hero.z - up);
      me.transit.rises();
    } else {
      const from = { x: hero.x, y: hero.y };
      [hero.x, hero.y] = [hero.x + hero.vx * STEP, hero.y + hero.vy * STEP];
      bounce(me);
      const high = hero.h + hero.z;
      const f = me.town.floors.at(hero.x, hero.y, high);
      if (f) [hero.h, hero.z] = [f.z, Math.max(0, high - f.z)];
      else {
        // Against the side of whatever stands there.
        Object.assign(hero, from, { vx: -hero.vx * 0.3, vy: -hero.vy * 0.3 });
      }
    }
    if (hero.z > 0 || hero.vz > 0) {
      hero.z = Math.max(0, hero.z + hero.vz * STEP);
      hero.vz -= 9.8 * STEP;
      if (hero.z === 0) lands(me);
      return;
    }
    // The ground came up to them.
    if (flew) lands(me);
    hero.vz = 0;
    const v = Math.hypot(hero.vx, hero.vy);
    const next = Math.max(0, v - 7 * STEP);
    if (v > 0) [hero.vx, hero.vy] = [(hero.vx * next) / v, (hero.vy * next) / v];
    // Rolling on, they leave a trail. Their ragdoll does that by itself.
    if (next > 2 && !me.town.dolls.of(hero)) {
      me.mess.smear(hero.x, hero.y, hero.vx, hero.vy);
    }
    if (next === 0) hero.down -= STEP;
    hero.v = 0;
  }

  /** They come down on the street. Only now it hurts, by how fast they still go. */
  function lands(me: World) {
    const { hero } = me;
    const { leapt } = me.climbs;
    me.climbs.leapt = false;
    const deep = !me.travels?.now && hero.vz < -PAIN.fall.from;
    // Water catches them.
    if (!me.travels?.now && me.ground(hero.x, hero.y, hero.h < -APART, hero.h).water) return;
    // Who comes down on their own feet does not skid.
    const over = hero.down > 0 ? painOf("land", Math.hypot(hero.vx, hero.vy)) : 0;
    const fell = deep ? painOf("fall", -hero.vz) : 0;
    const much = over + fell * (leapt ? LEAP.hurts : 1);
    if (deep) {
      // A long way down.
      hero.down = Math.max(hero.down, 1.2);
      me.town.splash(hero.x, hero.y, hero.vx, hero.vy, hero.h);
    }
    if (much <= 0) return;
    me.shake = Math.max(me.shake, Math.min(0.7, 0.15 + much / 70));
    me.belts.aches(much);
    // It did what it is for, and now and then it is gone after that.
    const dice = unit(hash(Math.round(me.town.now * 10), Math.round(hero.x * 10), 3, 61));
    if (!me.helmet || dice >= HELMET.lost) return;
    me.helmet = false;
    me.belts.helmetsLost++;
    const fly = { x: hero.x, y: hero.y, h: hero.h, vx: hero.vx, vy: hero.vy };
    me.town.show({ kind: "shatter", ...fly, made: "metal" });
  }

  /** Who flies does not go through things: off walls, cars, trees and poles, and over other people. */
  function bounce(me: World) {
    const { hero, near } = me;
    const speed = Math.hypot(hero.vx, hero.vy);
    if (speed < 0.5) return;
    const { x, y } = hero;
    let [px, py] = [x, y];
    for (const b of me.around(px, py)) {
      // High in the air they pass over a car, but never over a house.
      const low = hero.z < 1.5 || near.walls.includes(b);
      if (low) [px, py] = pushOut(b, px, py, BODY);
    }
    for (const p of near.panels) {
      if (hero.h + hero.z < p.kind.high && hero.h > -1) [px, py] = pushOut(p, px, py, BODY);
    }
    for (const t of near.kerbs) {
      if (!t.round || Math.abs(t.h - hero.h) > APART) continue;
      const room = BODY + t.round;
      const far = Math.hypot(px - t.x, py - t.y);
      if (far >= room || far === 0) continue;
      [px, py] = [t.x + ((px - t.x) / far) * room, t.y + ((py - t.y) / far) * room];
    }
    const [ex, ey] = [px - x, py - y];
    const deep = Math.hypot(ex, ey);
    if (deep > 1e-4) {
      [hero.x, hero.y] = [px, py];
      const [nx, ny] = [ex / deep, ey / deep];
      const into = hero.vx * nx + hero.vy * ny;
      if (into < 0) {
        hero.vx -= 1.45 * into * nx;
        hero.vy -= 1.45 * into * ny;
        if (into < -PAIN.wall.from) {
          if (!me.travels?.now) me.town.splash(px, py, hero.vx, hero.vy, hero.h);
          me.shake = Math.min(0.8, me.shake + 0.1 - into * 0.025);
          me.town.flash("shout", px, py);
          me.belts.aches(painOf("wall", -into));
        }
      }
    }
    if (Math.abs(hero.h + hero.z) > 1.6 || speed < 3) return;
    for (const w of me.flow.people.walkers) {
      if (Math.hypot(w.x - hero.x, w.y - hero.y) > 0.9) continue;
      // They go down too, and take some of the speed. Both feel it, and hard enough one needs an ambulance.
      const v = Math.hypot(hero.vx, hero.vy);
      if (!me.town.knockDown(w, hero.vx, hero.vy, v < CLASH)) continue;
      if (me.mess.burns(hero)) me.mess.ignite(w, 3);
      [hero.vx, hero.vy] = [hero.vx * KEEPS, hero.vy * KEEPS];
      me.shake = Math.min(0.6, me.shake + v * 0.02);
      me.belts.aches(painOf("body", v));
    }
  }
