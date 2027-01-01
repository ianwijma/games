/**
 * Loose parts of a pier, on a page. They are in `rafts` of the town, go on here as they were told, and slowly to where they really are.
 */
import { STEP, turnTo } from "../../drive/car";
import type { Raft } from "../../play/rafts";
import type { NearRaft } from "../wire/near";
import { Piece } from "./piece";

export class RaftsOnPage extends Piece {
  /** Where the owner's device has each part of a pier that floats. */
  readonly floats = new Map<Raft, NearRaft>();
  /** News about those that are close. A device that took over counts from the start again, so what was here before is made again. */
  hears(all: readonly NearRaft[] | null) {
    if (!all) return;
    const { rafts } = this.page;
    const { floats } = this;
    for (const news of all) {
      const { id, look, vx, vy, spin } = news;
      let raft = rafts.all.find((r) => r.id === id);
      if (look && (!raft || raft.stamp !== look.stamp || !floats.has(raft))) {
        const { planks } = this.page.ground;
        const part = look.keys.map((key) => planks.of(key)).filter((p) => p !== undefined);
        if (part.length === 0) continue;
        raft = rafts.comes(id, look.stamp, part, news);
      }
      if (!raft) continue;
      Object.assign(raft, { vx, vy, spin });
      floats.set(raft, { ...news });
    }
    for (const raft of floats.keys()) if (!rafts.all.includes(raft)) floats.delete(raft);
    // Close by they hear of all of them, so one that is not in there fell apart.
    const { x, y } = this.page.me?.focus() ?? { x: Infinity, y: Infinity };
    if (all.length >= 8) return;
    for (const raft of [...floats.keys()]) {
      if (all.some((o) => o.id === raft.id) || Math.hypot(raft.x - x, raft.y - y) > 150) continue;
      rafts.drop(raft);
      floats.delete(raft);
    }
  }
  /** They stay where they are until there is news of them. */
  forgets() {
    this.floats.clear();
  }
  /** They go on as they were told, and slowly to where they really are. */
  floatOn() {
    for (const [raft, at] of this.floats) {
      [at.x, at.y, at.dir] = [at.x + at.vx * STEP, at.y + at.vy * STEP, at.dir + at.spin * STEP];
      const was = { x: raft.x, y: raft.y, dir: raft.dir };
      const things = [
        ...this.page.mess.stains,
        ...this.page.shells.pools,
        ...this.page.supplies.all,
      ];
      const isOn = (x: number, y: number, h: number) => Math.abs(h) < 0.6 && !!raft.at(x, y);
      const on = things.filter((o) => isOn(o.x, o.y, o.h));
      const k = 0.06;
      // First who lies on it, and only then it moves.
      this.page.dolls.rides(isOn, (bodies) => {
        raft.place({
          x: raft.x + (at.x - raft.x) * k,
          y: raft.y + (at.y - raft.y) * k,
          dir: raft.dir + turnTo(raft.dir, at.dir) * k,
        });
        raft.carry(was, [...on, ...bodies]);
        return raft.dir - was.dir;
      });
    }
  }
}
