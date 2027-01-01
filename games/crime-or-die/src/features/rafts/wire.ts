/**
 * Which parts of piers float round a player, and what their page does with that. Their bytes share one with the oil, so those are in
 * `room/wire/afloat.ts`.
 */
import type { Around } from "../../room/around";
import type { Host, TellPart } from "../../room/part";
import type { Visitor } from "../../room/visitor";
import type { NearRaft } from "../../room/wire/near";
import type { Raft } from "./rules-raft";

/** Metres in which they hear of parts of piers that float, the most of them, and in every how many messages. */
const [ADRIFT, MOST_ADRIFT, SLOWLY] = [260, 12, 4] as const;

/** The parts of piers that float round a player, the closest first. Null: they do not have to hear of those now. */
function raftsFor({ town }: Host, v: Visitor, around: Around): NearRaft[] | null {
  const { all, stamps } = town.systems.rafts;
  const { adrift } = v;
  if (++adrift.quiet < SLOWLY && adrift.stamps === stamps) return null;
  v.adrift = { quiet: 0, stamps };
  const far = (r: Raft) => Math.hypot(r.x - around.x, r.y - around.y) - r.far;
  return all
    .filter((r) => far(r) < ADRIFT)
    .sort((a, b) => far(a) - far(b))
    .slice(0, MOST_ADRIFT)
    .map((r, i) => {
      const { id, stamp, dir, vx, vy, spin } = r;
      const tells = around.looks("rafts", i, stamp);
      const look = tells ? { stamp, keys: [...r.planks.keys()] } : null;
      return { id, x: r.x, y: r.y, dir, vx, vy, spin, look };
    });
}
export const RAFTS: TellPart<"rafts"> = {
  near(host, v, near, around) {
    near.rafts = raftsFor(host, v, around);
  },
  hear({ systems }, { rafts }) {
    systems.rafts.hears(rafts);
  },
};
