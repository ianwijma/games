/**
 * The metro, over all else. The street under it was drawn as well, and only a trace of that is left: see `faint` of the `Frame`. The floors
 * themselves are made in `viewbuild.ts`, once somebody looks.
 */
import { isSeen } from "../map/floors";
import { numberOf } from "../map/settings";
import type { Frame, Pass } from "./frame";
import { drawBelow } from "./play";
import { SOLID_BYTES, TILTED_BYTES } from "./solids";
import { metro } from "./viewbuild";
import type { Viewed } from "./viewstate";
import { ride } from "./viewstreet";

/** How bright a floor of the metro is below the one you are on: seen from the halls, and from a line. */
const [UNDER_HALLS, DEEPER] = [0.6, 0.3];

/** One floor of the metro over all that, in the light of its own lamps. `much`: how far it is there. */
function under(me: Viewed, f: Frame, floor: number, much: number) {
  const { gl, camera, look } = me;
  const { own, eyes, riding } = f;
  f.tells.ground = eyes;
  gl.clear(gl.DEPTH_BUFFER_BIT);
  metro(me);
  const people = f.on("show-people") && camera.height < numberOf(look, "detail-distance");
  const melt = () => {
    if (much >= 1) return gl.disable(gl.BLEND);
    gl.enable(gl.BLEND);
    gl.blendColor(0, 0, 0, much);
    gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
  };
  // The floor you are on is lit. What lies deeper is darker, so one is never mistaken for the other.
  for (const lit of [true, false]) {
    const wanted = (own: number) => isSeen(own, floor) && (own === floor) === lit;
    const lamps = lit ? 1 : floor === -1 ? UNDER_HALLS : DEEPER;
    [f.tells.tint, f.tells.dark] = [[1.12 * lamps, 1.04 * lamps, lamps], lamps];
    f.begin(me.kit.programs.solid);
    melt();
    for (const m of me.laid.below) {
      if (wanted(m.floor) && f.near(m.bounds)) f.copies(m.mesh, me.kit.box.count);
    }
    if (riding) f.copies(ride(me, f, wanted), me.kit.box.count);
    if (me.play && me.live.alive && floor === own) {
      const { inner, low } = me.live.alive;
      gl.disable(gl.BLEND);
      if (lit) {
        me.live.alive.countsFrom(f.middle);
        me.live.alive.mess = me.play.mess;
        me.live.alive.dolls = me.play.town.systems.ragdolls;
        drawBelow(me.live.alive, me.others, me.play, me.moment);
        me.refill(me.live.inner, inner.out, SOLID_BYTES);
        me.refill(me.live.tipped.inner, inner.tips, TILTED_BYTES);
        me.refill(me.live.low, low.out, SOLID_BYTES);
      }
      // Those on a deeper floor are in the light of that floor.
      f.copies(lit ? me.live.inner : me.live.low, me.kit.box.count);
      if (lit) f.copies(me.live.tipped.inner, me.kit.wholeBox.count);
      melt();
    }
    // Whoever plays sees real people, and not these pictures of them.
    if (!people || me.play) continue;
    const p = f.begin(me.kit.programs.sprite);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, me.kit.sheet);
    gl.uniform1i(p.at("uSheet"), 0);
    gl.uniform1f(p.at("uGrow"), 1);
    for (const w of me.laid.waiting) {
      if (wanted(w.floor) && f.near(w.bounds)) f.copies(w.mesh, me.kit.square.count);
    }
  }
  gl.disable(gl.BLEND);
}

/** From here on `tells` has the ground and the light of the metro, so nothing of the street can come after this. */
export const below: Pass = (me, f) => {
  const { own, from, part } = f;
  // Out of the metro it fades away, and from floor to floor the new one comes over the old one.
  if (from < 0) under(me, f, from, own < 0 ? 1 : 1 - part);
  if (own < 0) under(me, f, own, part);
};
