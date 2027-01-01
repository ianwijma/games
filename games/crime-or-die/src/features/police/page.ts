/**
 * The desk of the police on the page of a player. There are no police here: the page says how strong they are, and what somebody does goes up
 * as a report. Where the spikes and the closed bridges are comes in.
 */
import type { Guest } from "../../play/guest";
import type { Strength } from "../../play/law";
import type { Head } from "../../room/head";
import type { PageTown } from "../../room/pagetown";
import { Desk } from "./rules";

export class DeskOnPage extends Desk {
  declare protected readonly town: PageTown;
  /** How strong the police of this world are. The page says so: here nobody thinks about them. */
  strength: Strength = "off";
  override forces(): Strength {
    return this.strength;
  }
  override policed(): boolean {
    return this.strength !== "off";
  }
  override suspects(_who: Guest, heat: number) {
    this.town.send(["wanted", heat]);
  }
  override caught() {
    this.town.send(["caught"]);
  }
  override yields() {
    this.town.send(["yield"]);
  }
  /** Only the town says who has flat tyres. */
  override spikes() {}
}

/** What the round says of them. A page has the desk of a page, and only `PageHost` knows that by its type. */
export const showsStrength = (page: PageTown, { police }: Head) => {
  (page.systems.desk as DeskOnPage).strength = police;
};
