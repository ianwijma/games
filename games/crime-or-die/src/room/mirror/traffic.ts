/** What drives by itself, on a page: what was heard of it, and where that is at a moment between two messages. */
import { FLEET } from "../../drive/vehicles";
import { hashText } from "../../map/num";
import { curve, mix, mixTurn } from "../../play/track";
import type { Near, NearBody } from "../wire/near";
import { Puppet } from "./flow";
import { Piece } from "./piece";

export class TrafficOnPage extends Piece {
  private readonly puppets = new Map<number, Puppet>();
  /** The news about it, `t` seconds on the clock of the city. */
  hears(bodies: Near["bodies"], t: number) {
    const { flow } = this.page;
    for (const b of bodies) this.body(t, b);
    // What they took themselves stays away until the owner's device has heard of it.
    for (const id of flow.took) {
      if (bodies.some((b) => b.id === id)) continue;
      flow.took.delete(id);
      // The picture is a bit behind the messages. Left there it would drive again for that long, beside the
      // loose one, and whoever touches it takes a second one out.
      this.puppets.delete(id);
    }
  }
  private body(t: number, b: NearBody) {
    let p = this.puppets.get(b.id);
    if (!p) {
      const service = b.line ? this.page.flow.timetable.get(b.line.service) : undefined;
      // Without its looks nobody can draw it. They come again in a moment.
      if (!b.look && !service) return;
      p = new Puppet(b.id, b.look, service);
      if (service && b.line) {
        p.number = b.line.number;
        if (b.look) p.vehicle = FLEET[b.look.vehicle];
      }
      this.puppets.set(b.id, p);
    }
    p.track.add({ ...b, t });
  }
  /** Takes what came loose in the town out of the traffic here. Null: it was not on this page. */
  outOf(was: number): Puppet | null {
    const { flow } = this.page;
    for (const [id, p] of this.puppets) {
      if (hashText(`b:${id}`) !== was) continue;
      this.puppets.delete(id);
      flow.bodies = flow.bodies.filter((b) => b !== p);
      // Never drawn yet, so it has no spot.
      return p.fx === 0 && p.fy === 0 ? null : p;
    }
    return null;
  }
  forgets() {
    this.puppets.clear();
  }

  /** Where all of it is now. What was not in the last message before that, at `known`, is gone. */
  goes(now: number, known: number) {
    const { flow } = this.page;
    flow.bodies = [];
    flow.riders.clear();
    for (const [id, p] of this.puppets) {
      const last = p.track.last;
      if (!last || last.t < known) this.puppets.delete(id);
      else if (!flow.took.has(id)) this.drives(p, now);
    }
  }
  private drives(p: Puppet, now: number) {
    const { flow } = this.page;
    const at = p.track.at(now);
    if (!at) return;
    const { a, b, part } = at;
    const t = Math.min(part, 3);
    p.v = b.v;
    p.braking = b.braking;
    p.stop = b.siren ? 0 : null;
    p.h = mix(a.h, b.h, Math.min(1, t));
    if (p.service && b.line) {
      // On its own line: only how far it is counts. Over the end of a ring it begins again.
      const same = a.line?.leg === b.line.leg && Math.abs(a.line.at - b.line.at) < 60;
      p.leg = b.line.leg;
      p.s = same && a.line ? mix(a.line.at, b.line.at, t) : b.line.at;
      p.was = p.s;
      flow.riders.set(`${p.service.id}:${p.number}`, p);
      const [front, back] = [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ];
      p.locate(p.s + 1.2, front);
      p.locate(p.s - 1.2, back);
      const len = Math.hypot(front.x - back.x, front.y - back.y) || 1;
      [p.dx, p.dy] = [(front.x - back.x) / len, (front.y - back.y) / len];
      [p.x, p.y] = [(front.x + back.x) / 2, (front.y + back.y) / 2];
      [p.fx, p.fy] = [p.x, p.y];
    } else {
      const long = Math.max(0.01, b.t - a.t);
      const dir = mixTurn(a.dir, b.dir, Math.min(1, t));
      const way = (s: NearBody) => [Math.cos(s.dir) * s.v, Math.sin(s.dir) * s.v] as const;
      const [[ax, ay], [bx, by]] = [way(a), way(b)];
      p.fx = curve(a.x, ax, b.x, bx, t, long);
      p.fy = curve(a.y, ay, b.y, by, t, long);
      [p.dx, p.dy, p.s, p.was] = [Math.cos(dir), Math.sin(dir), 0, 0];
      p.tail = mixTurn(a.tail, b.tail, Math.min(1, t));
      const middle = { x: 0, y: 0 };
      p.locate(0, middle);
      [p.x, p.y] = [middle.x, middle.y];
    }
    flow.bodies.push(p);
  }
}
