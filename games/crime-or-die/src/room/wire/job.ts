/** The job that a player is in, and the car that is locked because of it. */
import type { JobSight } from "../../play/jobsight";
import type { Near, NearReader, NearWriter } from "./near";

/** Half a decimetre is close enough for what goes as text. */
const short = (_: string, v: unknown) => (typeof v === "number" ? Math.round(v * 20) / 20 : v);
export function packJob(w: NearWriter, near: Pick<Near, "job">) {
  w.string(near.job ? JSON.stringify(near.job, short) : "");
}
export function packLocked(w: NearWriter, near: Pick<Near, "locked">) {
  w.u16(near.locked);
}
export function readJob(r: NearReader, near: Pick<Near, "job">) {
  const busy = r.string();
  near.job = busy ? (JSON.parse(busy) as JobSight) : null;
}
export function readLocked(r: NearReader, near: Pick<Near, "locked">) {
  near.locked = r.u16();
}
