/** The job of the group, as somebody on a page sees it. */
import type { JobSight } from "../../play/jobsight";
import type { Near } from "../wire/near";
import { Piece } from "./piece";

export class JobOnPage extends Piece {
  /** What they see of it, and the car that is locked because of it, or 0. */
  job: JobSight | null = null;
  locked = 0;
  /** The news about it. */
  hired(near: Near) {
    [this.job, this.locked] = [near.job, near.locked];
  }
}
