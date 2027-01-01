/** The job that a player is in, and the car that is locked because of it. */
import type { WirePart } from "../../room/part";
import type { Near, NearReader, NearWriter } from "../../room/wire/near";
import type { JobSight } from "./types";

/** Half a decimetre is close enough for what goes as text. */
const short = (_: string, v: unknown) => (typeof v === "number" ? Math.round(v * 20) / 20 : v);
function packJob(w: NearWriter, near: Pick<Near, "job">) {
  w.string(near.job ? JSON.stringify(near.job, short) : "");
}
function packLocked(w: NearWriter, near: Pick<Near, "locked">) {
  w.u16(near.locked);
}
function readJob(r: NearReader, near: Pick<Near, "job">) {
  const busy = r.string();
  near.job = busy ? (JSON.parse(busy) as JobSight) : null;
}
function readLocked(r: NearReader, near: Pick<Near, "locked">) {
  near.locked = r.u16();
}
export const JOB: WirePart<"job"> = {
  near({ town }, v, near) {
    near.job = town.systems.jobs.sight(v);
  },
  pack: packJob,
  read: readJob,
  hear({ systems }, { job }) {
    systems.jobs.hears(job);
  },
};
export const LOCKED: WirePart<"locked"> = {
  near({ town }, _v, near) {
    near.locked = town.systems.jobs.locked;
  },
  pack: packLocked,
  read: readLocked,
  hear({ systems }, { locked }) {
    systems.jobs.hearsLocked(locked);
  },
};
