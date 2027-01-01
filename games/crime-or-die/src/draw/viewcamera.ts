/**
 * The camera over who plays: how far away and how high it hangs, on which floor, and how big a pixel is. It also lets them move up to
 * the moment of the picture. It works on `lens` of the view.
 */
import { STEP } from "../drive/car";
import { numberOf } from "../map/settings";
import { heightAt } from "../map/terrain";
import { feels } from "../play/feels";
import { carOf } from "../play/guest";
import type { World } from "../play/world";
import { reachOf } from "./reach";
import { enter } from "./viewrooms";
import type { Viewed } from "./viewstate";
import type { Seer } from "./weather";

/** Seconds a zoom has to stay on one side of a border before the picture gets sharper or chunkier. */
const RESTS = 0.15;
/**
 * Whoever wakes up in a hospital or a cell sees themselves from so many metres first (feedback 189). So many seconds
 * later the camera goes up, and it takes so many seconds for that.
 */
const WAKES = { near: 4.5, waits: 1, lasts: 3.4 } as const;
/** Seconds after somebody aimed that the camera stays further away. */
const STAYS = 2;
/** Seconds in which one floor turns into the next while you walk down. */
const FADE = 0.5;

export function resize(me: Viewed) {
  const { canvas, camera, moment } = me;
  const near = numberOf(me.look, "pixel-size") * me.detail.pixel;
  const sharp = 1 / Math.min(2, window.devicePixelRatio || 1);
  // Chunky pixels up close, a sharp map from far away.
  const wish =
    camera.height < 450 ? near : camera.height < 1400 ? Math.max(sharp, near / 2) : sharp;
  // Another size is a whole new screen in the graphics memory. Who zooms in and out quickly passes these
  // borders many times a second, so it waits until the zoom stays on one side.
  if (wish !== me.lens.pixel.wish) Object.assign(me.lens.pixel, { wish, since: moment });
  const rests = Math.abs(moment - me.lens.pixel.since) >= RESTS;
  if (me.lens.pixel.now === 0 || rests) me.lens.pixel.now = wish;
  const pixel = me.lens.pixel.now;
  const w = Math.max(1, Math.round(canvas.clientWidth / pixel));
  const h = Math.max(1, Math.round(canvas.clientHeight / pixel));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  me.lens.width = w;
  me.lens.height = h;
}
/** From one floor to the other in half a second. `part` goes from 0 to 1. */
export function changeFloor(me: Viewed, floor: number): { from: number; part: number } {
  const { moment } = me;
  const { storey } = me.lens;
  // Only who walks sees it change. The lift of the page goes at once.
  if (!me.play || Number.isNaN(storey.now)) me.lens.storey = { now: floor, from: floor, since: -9 };
  else if (floor !== storey.now) me.lens.storey = { now: floor, from: storey.now, since: moment };
  const part = Math.min(1, Math.max(0, (moment - me.lens.storey.since) / FADE));
  const { now, from } = me.lens.storey;
  return { from: part >= 1 ? now : from, part };
}

/** How high the camera hangs. Far away with a narrow lens nothing leans, close by it does a lot. */
export function eyeOf(me: Viewed): number {
  const lens = 0.06 + (numberOf(me.look, "building-lean") / 100) * 1.3;
  return me.camera.height / 2 / lens;
}

/** Where they stand, how high, and from how many metres what hangs there fades. */
export function under(me: Viewed): { x: number; y: number; z: number; reach: number } | null {
  const { play } = me;
  if (!play || play.inside) return null;
  const { run } = play.machines;
  if (run) {
    // Their own crane is in the way of everything below its hook.
    const at = play.focus();
    const arm = run.machine.what === "crane" ? 38 : 15;
    return { x: at.x, y: at.y, z: heightAt(me.known.terrain, at.x, at.y) + arm, reach: 15 };
  }
  const { x, y, car } = play.hero;
  const street = heightAt(me.known.terrain, x, y);
  const z = play.travels?.level?.high ?? street + play.hero.h;
  // Down at the trains the deck of a station is wide, and they want to see what comes.
  return { x, y, z, reach: car ? 2.5 : z < street - 2 ? 8 : 5 };
}

/** Who looks around in the fog, and where their headlights point. */
export function seer(me: Viewed): Seer | null {
  const { play } = me;
  if (!play) return null;
  const { x, y, car } = play.hero;
  if (!car) return { x, y, speed: 0, beam: null };
  return {
    x,
    y,
    speed: Math.hypot(car.vx, car.vy),
    beam: [Math.cos(car.dir), Math.sin(car.dir)],
  };
}
/** From very close to somebody who wakes up, slowly to the usual `goal`. Null: they are awake for a while. */
function wakingUp(me: Viewed, goal: number, wide: number): number | null {
  const t = (me.moment - me.lens.wakes - WAKES.waits) / WAKES.lasts;
  if (t >= 1) return null;
  const part = Math.max(0, t);
  const near = WAKES.near * Math.max(1, 1 / wide);
  // The same factor every moment, or it would shoot away in the beginning.
  return near * (goal / near) ** (part * part * (3 - 2 * part));
}
/** Lets them move up to this moment, and keeps the camera on them. */
export function runPlay(me: Viewed, play: World, wide: number) {
  feels(play.town, me.sky.weather);
  play.time = me.moment;
  // In a room the clock can go back, when the owner's device goes on from a save.
  if (me.moment < me.played) me.played = me.moment;
  const passed = Math.min(0.1, me.moment - me.played);
  me.played = Math.max(me.played, me.moment - 0.1);
  while (me.played + STEP <= me.moment) {
    me.played += STEP;
    play.town.systems.ships.clock = me.played;
    play.step(me.wish());
  }
  enter(me, play, passed);
  const { hero } = play;
  const at = play.focus();
  const { vx, vy } = at;
  // From a car they see far enough already.
  const drives = carOf(hero) !== null;
  // Whoever aims a gun sees a bit more, to every side. They stay in the middle: a picture that moves along to where they
  // aim swings with every move of the mouse (feedback 207).
  const watch = play.inside || drives ? null : play.fight.watch;
  // With a sniper rifle a lot more, or they would shoot at what is not on the screen.
  const wider = watch ? Math.min(0.3, watch.reach / 90) + Math.max(0, watch.reach - 34) / 40 : 0;
  if (watch) me.lens.aimed = { times: 1 + wider, at: me.moment };
  if (drives !== me.lens.drove) [me.lens.drove, me.lens.zoom] = [drives, 1];
  if (play.woke !== me.lens.woke) {
    [me.lens.woke, me.lens.zoom] = [play.woke, 1];
    if (me.flashes) me.lens.wakes = me.moment;
  }
  // For a moment after the last shot too, or every tap would pump the picture in and out.
  const aims = !drives && !play.inside && Math.abs(me.moment - me.lens.aimed.at) < STAYS;
  const usual = (reachOf(play) * numberOf(me.look, "play-distance")) / 100;
  const short = usual * me.lens.zoom * (aims ? me.lens.aimed.times : 1);
  const goal = short * Math.max(1, 1 / wide);
  const { camera } = me;
  // Out quickly, in slowly, so a short brake does not make the picture jump.
  // Who turns the wheel wants to see it at once.
  const quick = me.moment - me.lens.zoomed < 0.6;
  const zoom = 1 - Math.exp(-passed / (quick ? 0.09 : goal > camera.height ? 0.5 : 1.2));
  camera.height = wakingUp(me, goal, wide) ?? camera.height + (goal - camera.height) * zoom;
  const speed = Math.hypot(vx, vy);
  // In a shop the camera hangs right above you, so no wall leans over the floor.
  // In a fast car you see mostly what comes.
  const [most, more] = drives ? [0.38, 0.75] : [0.12, 0.3];
  const ahead = Math.min(short * most, speed * more);
  const look = play.inside ? 0 : ahead / Math.max(0.1, speed);
  // To another shop or stop the camera jumps along, instead of flying over the whole city.
  const jumped = Math.hypot(at.x - camera.x, at.y - camera.y) > 120;
  const pull = jumped ? 1 : 1 - Math.exp(-passed * 6);
  // They stay in the middle of what is left to see.
  const { right, bottom } = me.covered;
  const [besides, below] = [(right / 2) * camera.height * wide, (bottom / 2) * camera.height];
  camera.x += (at.x + vx * look + besides - camera.x) * pull;
  camera.y += (at.y + vy * look + below - camera.y) * pull;
  const { level } = play.travels ?? {};
  // Down into a storm drain it goes along, but not up with a jump: then you see the car come closer.
  const low = Math.min(0, hero.h);
  const high = level ? level.high - heightAt(me.known.terrain, camera.x, camera.y) : low;
  me.lens.climb += (high - me.lens.climb) * pull;
}
