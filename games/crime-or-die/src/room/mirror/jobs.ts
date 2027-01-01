/** The jobs of the group on a page. None runs here: it shows what the owner's device says of the one they are in, and sends what they do. */
import type { Guest } from "../../play/guest";
import { Jobs } from "../../play/jobs";
import { DOES, type Does, type JobSight } from "../../play/jobsight";
import type { Loose } from "../../play/loose";
import type { PageTown } from "../pagetown";

export class JobsOnPage extends Jobs {
  declare protected readonly town: PageTown;
  /** What they see of it. After a break in the connection that stays until there is news of it. */
  private job: JobSight | null = null;
  /** The number of the car that is locked because of it, or 0. */
  private barred = 0;

  hears(job: JobSight | null) {
    this.job = job;
  }
  hearsLocked(car: number) {
    this.barred = car;
  }
  override sight(): JobSight | null {
    return this.job;
  }
  override does(_who: Guest, what: Does, on = true) {
    this.town.send(["job", DOES.indexOf(what), on]);
    // At once in their own hands. Whether that is so the owner's device says a moment later.
    if (this.job && what !== "work") {
      this.job = { ...this.job, carries: what === "take", can: "none" };
    }
  }
  /** Nobody gets into this one. A car that only this page knows of has number 0, and is never the one. */
  isLocked(car: Loose): boolean {
    return this.barred > 0 && this.town.numberOf(car) === this.barred;
  }
}
