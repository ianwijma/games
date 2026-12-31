/** A boat race on a page. No race runs here: it shows what the owner's device says of one, and sends what somebody wants. */
import type { Guest } from "../../play/guest";
import type { PageTown } from "../../room/pagetown";
import { Races } from "./rules";
import { RACE_ASKS, type RaceAsk, type RaceSight } from "./types";

export class RacesOnPage extends Races {
  declare protected readonly town: PageTown;
  private race: RaceSight | null = null;
  /** When the owner's device said so. Its clock runs on here, so nobody sees it wait for the next message. */
  private raced = 0;

  hears(race: RaceSight | null) {
    [this.race, this.raced] = [race, this.town.now];
  }
  override sight(): RaceSight | null {
    const { race } = this;
    if (!race) return null;
    const passed = this.town.now - this.raced;
    const runs = race.phase === "on" && !race.end;
    const time = runs ? race.time + passed : race.phase === "on" ? race.time : race.time - passed;
    return { ...race, time: Math.max(0, time) };
  }
  override asks(_who: Guest, what: RaceAsk): boolean {
    this.town.send(["race", RACE_ASKS.indexOf(what)]);
    return true;
  }
}
