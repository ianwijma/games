/** Everybody on the street who does not play, on a page: what was heard of them, and where they are at a moment between two messages. */
import { mix, mixTurn } from "../../play/track";
import { Line } from "../../traffic/line";
import type { Near, NearWalker } from "../wire/near";
import { Shown } from "./flow";
import { Piece } from "./piece";

/** Nobody walks round a block here: where they are comes in. */
const RING = { line: new Line([0, 1], [0, 0]), zebras: [] };
const BLOCK = { island: 0, block: 0, zone: "suburbs", shape: { x: [], y: [], tag: [] } } as const;

export class StreetOnPage extends Piece {
  private readonly folk = new Map<number, Shown>();
  /** The news about them, `t` seconds on the clock of the city. */
  hears(walkers: Near["walkers"], t: number) {
    for (const w of walkers) this.walker(t, w);
  }
  private walker(t: number, w: NearWalker) {
    let s = this.folk.get(w.id);
    if (!s) {
      if (!w.look) return;
      s = new Shown(w.id, w.look.look, BLOCK as never, 0, null, 0, RING);
      s.hangs = w.look.hangs;
      this.folk.set(w.id, s);
    }
    // They let go of what they had with them.
    if (w.look?.look.item === "none") s.look.item = "none";
    s.track.add({ ...w, t });
  }
  forgets() {
    this.folk.clear();
  }

  /**
   * Where all of them are now, `passed` seconds after the last picture. Who was not in the last message before that, at `known`, is gone,
   * but for who still flies here by themselves.
   */
  goes(now: number, known: number, passed: number) {
    const { people } = this.page.flow;
    people.walkers = [];
    for (const [id, w] of this.folk) {
      const last = w.track.last;
      if ((!last || last.t < known) && w.own < now) this.folk.delete(id);
      else {
        this.walks(w, now, passed);
        people.walkers.push(w);
      }
    }
  }
  private walks(w: Shown, now: number, passed: number) {
    const { page } = this;
    const at = w.track.at(now);
    if (!at) return;
    const { part } = at;
    const [a, b] = [at.a, at.b].map((s) => {
      const told = { t: s.t, x: s.x, y: s.y, h: s.low, dir: s.dir };
      const { x, y, dir } = page.systems.ships.afloat(told, now);
      return { ...s, x, y, dir };
    }) as [typeof at.a, typeof at.b];
    if (w.own > now && b.state !== "fly" && b.state !== "lie") {
      // Hit a moment ago, and the owner's device does not know it yet.
      page.flow.people.glide(w, passed);
      w.z = Math.max(0, w.z + w.vz * passed);
      w.vz -= 9.8 * passed;
      [w.px, w.py, w.pz] = [w.x, w.y, w.z];
      return;
    }
    const t = Math.min(part, 2);
    const inside = Math.min(1, t);
    const dir = mixTurn(a.dir, b.dir, inside);
    [w.x, w.y] = [mix(a.x, b.x, t), mix(a.y, b.y, t)];
    // Their ragdoll goes along at this speed.
    const long = Math.max(0.01, b.t - a.t);
    [w.vx, w.vy] = [(b.x - a.x) / long, (b.y - a.y) / long];
    [w.dx, w.dy, w.v] = [Math.cos(dir), Math.sin(dir), b.v];
    [w.z, w.low, w.hurt] = [mix(a.z, b.z, inside), mix(a.low, b.low, inside), b.hurt];
    [w.px, w.py, w.pz] = [w.x, w.y, w.z];
    if (b.state === "fight" && b.hurt !== (w.swings % 2 === 1)) {
      // Not the first time they are seen like that: only another one is a blow.
      if (w.state === "fight") w.swungAt = now;
      w.swings++;
    }
    w.kneels = b.state === "kneel";
    w.state = b.state === "kneel" ? "work" : b.state;
    w.steps += b.v * passed;
    if (b.burns) page.mess.ignite(w, 0.3);
  }
}
