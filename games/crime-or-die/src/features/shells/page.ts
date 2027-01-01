/** Rockets, grenades and burning bottles on a page. Here they only fly. What they do comes from the owner's device. */
import type { Guest } from "../../play/guest";
import type { Muzzle } from "../../play/muzzle";
import { PATROL } from "../../play/officer";
import type { Happenings } from "../../room/happening";
import type { PageTown } from "../../room/pagetown";
import { Shells } from "./rules";

export class ShellsOnPage extends Shells {
  declare protected readonly town: PageTown;

  /** At once here, and as a report. One from somebody else comes in by `launch`, and that says nothing. */
  override shoots(by: Guest, arm: number, from: Muzzle, far: number, out = false) {
    super.shoots(by, arm, from, far, out);
    const { x, y, h, dir } = from;
    this.town.send(["launch", arm, x, y, h, dir, far]);
  }
  /** What comes down lies there until there is news of the bang. */
  follows() {
    this.moves(false);
  }
  /** Nothing of yesterday flies or burns. The owner's device has a new town by then, and a page goes on with the same one. */
  overnight() {
    this.all.length = 0;
    this.pools.length = 0;
  }
}

export const SHELLS = {
  /** Somebody else sent something off. */
  shell(page, e, myself) {
    if (e.by === myself || !page.me) return;
    const car = page.numbered(e.car);
    // Of nobody who plays: then it is of the army.
    const by = e.by === "" ? PATROL : null;
    page.systems.shells.launch(by, e.arm, e, e.far, page.me.near, e.shop, car);
  },
} satisfies Partial<Happenings>;
