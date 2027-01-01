/**
 * Wooden piers and their loose parts, on a page. What breaks is seen here at once, and goes up as a report. What comes loose from the land
 * then, the owner's device says. Those that float go on here as they were told, and slowly to where they really are.
 */
import { STEP, turnTo } from "../../drive/car";
import type { Guest } from "../../play/guest";
import type { PageTown } from "../../room/pagetown";
import type { NearRaft } from "../../room/wire/near";
import type { Plank } from "../../traffic/planks";
import { Rafts } from "./rules";
import type { Raft } from "./rules-raft";

export class RaftsOnPage extends Rafts {
  declare protected readonly town: PageTown;
  /** Where the owner's device has each part of a pier that floats. */
  readonly floats = new Map<Raft, NearRaft>();

  override splinter(p: Plank, vx: number, vy: number, by: Guest | null) {
    if (this.town.stands.taken.has(p.key) && !this.of(p.key)) return;
    super.splinter(p, vx, vy, by);
    this.town.send(["panel", p.key, vx, vy]);
  }
  /** What nothing holds to the land any more, and what falls apart in two, the owner's device says. */
  override hangsLoose() {}
  override comesOff(key: string) {
    this.of(key)?.planks.delete(key);
  }

  /** News about those that are close. A device that took over counts from the start again, so what was here before is made again. */
  hears(all: readonly NearRaft[] | null) {
    if (!all) return;
    const { floats, town } = this;
    for (const news of all) {
      const { id, look, vx, vy, spin } = news;
      let raft = this.all.find((r) => r.id === id);
      if (look && (!raft || raft.stamp !== look.stamp || !floats.has(raft))) {
        const { planks } = town.ground;
        const part = look.keys.map((key) => planks.of(key)).filter((p) => p !== undefined);
        if (part.length === 0) continue;
        raft = this.comes(id, look.stamp, part, news);
      }
      if (!raft) continue;
      Object.assign(raft, { vx, vy, spin });
      floats.set(raft, { ...news });
    }
    for (const raft of floats.keys()) if (!this.all.includes(raft)) floats.delete(raft);
    // Close by they hear of all of them, so one that is not in there fell apart.
    const { x, y } = town.me?.focus() ?? { x: Infinity, y: Infinity };
    if (all.length >= 8) return;
    for (const raft of [...floats.keys()]) {
      if (all.some((o) => o.id === raft.id) || Math.hypot(raft.x - x, raft.y - y) > 150) continue;
      this.drop(raft);
      floats.delete(raft);
    }
  }
  /** They stay where they are until there is news of them. */
  forgets() {
    this.floats.clear();
  }
  /** They go on as they were told, and slowly to where they really are. */
  follows() {
    const { town } = this;
    for (const [raft, at] of this.floats) {
      [at.x, at.y, at.dir] = [at.x + at.vx * STEP, at.y + at.vy * STEP, at.dir + at.spin * STEP];
      const was = { x: raft.x, y: raft.y, dir: raft.dir };
      const things = [...town.mess.stains, ...town.systems.shells.pools, ...town.systems.finds.all];
      const isOn = (x: number, y: number, h: number) => Math.abs(h) < 0.6 && !!raft.at(x, y);
      const on = things.filter((o) => isOn(o.x, o.y, o.h));
      const k = 0.06;
      // First who lies on it, and only then it moves.
      town.systems.ragdolls.rides(isOn, (bodies) => {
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
