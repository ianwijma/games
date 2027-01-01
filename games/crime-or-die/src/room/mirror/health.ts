/** Helping a friend up, on a page: that somebody did goes up as a report, and that they were helped up themselves comes down as a number. */
import { FirstAid } from "../../play/firstaid";
import type { PageTown } from "../pagetown";

export class FirstAidOnPage extends FirstAid {
  declare protected readonly town: PageTown;
  /** How often somebody helped them up, as far as this page knows. */
  helped = 0;

  override helpUp(friend: string) {
    this.town.send(["help", friend]);
  }
  /** The first message, or the first one after a break: what happened before that is no news. */
  knows(helped: number) {
    this.helped = helped;
  }
  /** Another number than last time: somebody just did. */
  hears(helped: number) {
    if (helped === this.helped) return;
    this.helped = helped;
    this.town.me?.getUp();
  }
}
