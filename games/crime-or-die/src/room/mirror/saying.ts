/**
 * What a page says of its player with every message: where they are and how, what they drive, and all reports that the town did not confirm yet.
 *
 * It calls the docks by their name, and asks the ships for the moment on a ferry. That is on purpose: each is one value of this message.
 */
import { tiltOf } from "../../drive/heft";
import { heightAt } from "../../map/terrain";
import { poseOf } from "./pose";
import { NEUTRAL, packControls, soundOfCar, type Controls, type Pose } from "../wire";
import type { SayingPage } from "./piece";



  /** Where the player is and what they did, for the owner's device. */
  export function controls(page: SayingPage, see: [number, number]): Controls {
    const { me } = page;
    if (!me) return { ...NEUTRAL, see, n: page.first, r: [...page.reports] };
    const { hero, shop } = me;
    const { car } = hero;
    const state = poseOf(me);
    const level = me.travels?.level;
    const { terrain } = page.flow.city;
    const pose: Pose = {
      x: hero.x,
      y: hero.y,
      // On a platform or a train: how high that lies above the street, or below it.
      h: level ? level.high - heightAt(terrain, hero.x, hero.y) : hero.h,
      z: hero.z + me.above,
      dir: Math.atan2(hero.dy, hero.dx),
      v: hero.v,
      state,
      shop,
      burns: page.mess.burns(hero),
      sprays: me.jet !== null,
      helmet: me.helmet,
      health: me.vitals.health,
      armour: me.vitals.armour,
      left: me.vitals.left,
      arm: me.fight.armed,
      blows: me.fight.blows,
      sound: car ? soundOfCar(me.horn, me.radio) : 0,
    };
    const t = car?.trailer;
    const wheels = car && {
      ref: page.refTo(car),
      x: car.x,
      y: car.y,
      dir: car.dir % (Math.PI * 200),
      vx: car.vx,
      vy: car.vy,
      spin: car.spin,
      h: car.h,
      vh: car.vh,
      steer: car.steer,
      braking: car.braking,
      burst: car.burst === true,
      dim: car.dim === true,
      damage: Math.min(100, car.damage),
      mends: car.mends & 255,
      tilt: tiltOf(car),
      arm: car.arm ?? null,
      trailer: t ? { x: t.x, y: t.y, dir: t.dir % (Math.PI * 200) } : null,
    };
    // As long as it is not known which town listens, the numbers can be wrong. Then they wait here.
    const r = page.fresh ? [] : page.reports;
    // Before the town said what they had, this page would only take it away from them.
    const g = page.arrives ? null : me.fight.gear;
    const own = { p: pose, w: wheels, k: page.systems.docks.rig(me), g, want: false };
    // On a ferry it has to say when they were there: a tenth of a second later that is three metres further.
    const { ships } = page.systems;
    const moment = ships.ferryUnder(car ?? hero) ? { at: ships.clock ?? page.flow.time } : {};
    return packControls({ ...own, ...moment, see, n: page.first, r });
  }
