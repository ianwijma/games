/**
 * Puts a moment of a drive on the road: the cars, what stands along it, and what a crash leaves. It only
 * fills lists of boxes and spots.
 */
import { KINDS, LANE, STREAM } from "../course";
import type { Drive } from "../drive";
import type { Frame } from "./drawer";
import { AMBER, c, createKit, DARK, hash, type Rgb, WHITE } from "./kit";
import type { CarLook, RoadLook } from "./look";
import { drawMine } from "./mine";
import { BEHIND, createRoadside } from "./roadside";
import { LAMP } from "./shaders";
import type { Show } from "./show";
import { drawOther, drawPolice } from "./traffic";

export interface Scene {
  /** The car that you drive. */
  own: CarLook;
  /** Where your best run ended, in metres from the start. Null: no line. */
  best: number | null;
  /** One picture. `ahead`: seconds since the last step, so it glides on every screen. */
  fill(drive: Drive, show: Show, ahead: number): Frame;
  /** Only your car on an empty road, from the side of its back: for a picture of it. */
  portrait(): Frame;
}

export function createScene(look: RoadLook, own: CarLook): Scene {
  const kit = createKit(look);
  const { boxes, spots } = kit;
  const roadside = createRoadside(kit);
  const scene: Scene = {
    own,
    best: null,
    fill(drive, show, ahead) {
      boxes.clear();
      spots.clear();
      const { wreck, eye, time } = show;
      const more = drive.over ? 0 : ahead;
      const far = drive.far + drive.speed * more + show.after;
      const u = drive.u + (drive.speed - STREAM) * more + show.after;
      const x = drive.x + drive.vx * more;
      for (const v of drive.traffic) {
        const z = u - v.at;
        if (z - KINDS[v.kind].long / 2 > eye.z + BEHIND || z < -look.fog.far) continue;
        const luck = [v.look, hash(v.id, 7)] as const;
        if (wreck?.id === v.id) {
          const { push, side } = wreck;
          const pose = { x: v.x + push * side * 0.5, z: z - push * 5, yaw: push * side * -0.35 };
          drawOther(kit, v.kind, luck, pose, { brake: true });
          continue;
        }
        const on = v.blinks >= 0 && v.lane !== v.to && Math.floor(v.blinks * 6) % 2 === 0;
        const blink = on ? (v.to > v.lane ? 1 : -1) : 0;
        drawOther(kit, v.kind, luck, { x: v.x, z }, { blink });
      }
      if (wreck) {
        const { y, yaw, pitch, roll } = wreck;
        drawMine(kit, scene.own, { x: x + wreck.x, z: 0, y, yaw, pitch, roll }, time, true);
      } else {
        const lean = Math.max(-1, Math.min(1, drive.vx / 20));
        const pose = { x, z: 0, yaw: -lean * 0.2, roll: lean * 0.09, pitch: show.squat };
        drawMine(kit, scene.own, pose, time, false);
      }
      if (show.police < 0.98) {
        const pose = { x: show.policeX, z: 5.6 + show.police * 28, yaw: -show.policeV * 0.02 };
        drawPolice(kit, pose, time);
      }
      const mine = c(scene.own.paint);
      for (const p of show.bits) {
        const at: Rgb = [p.x, p.y, p.z];
        if (p.spark) {
          spots.glow(at, 0.7 * p.left + 0.15, AMBER, 1.6 * Math.min(1, p.left * 3));
        } else {
          const size: Rgb = [p.size, p.size * 0.5, p.size * 0.8];
          const turn: Rgb = [p.turn, p.turn * 1.3, 0];
          boxes.add(at, size, p.paint ? mine : DARK, { round: 0.03 }, turn);
        }
      }
      if (look.snows && !show.calm) roadside.snow(far, eye, wreck ? 0 : drive.speed, time);
      else for (const s of show.streaks) spots.streak([s.x, s.y, s.z], 0.07, s.long, WHITE, s.much);
      if (scene.best !== null) {
        const z = far - scene.best;
        if (z < eye.z + BEHIND + 4 && z > -look.fog.far) roadside.finish(z);
      }
      roadside.fill(far, eye, time);
      return { boxes, spots, eye, far, mine: x };
    },
    portrait() {
      boxes.clear();
      spots.clear();
      // Between two lines of the road, where the light of a lamp is.
      drawMine(kit, scene.own, { x: LANE / 2, z: 0, yaw: 0.62 }, 0.4, false);
      const eye = { x: LANE / 2, y: 2.35, z: 6.6, down: 0.27, roll: 0, wide: 0.66 };
      return { boxes, spots, eye, far: LAMP / 2 + 4, mine: LANE / 2 };
    },
  };
  return scene;
}
