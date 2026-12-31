/** The boat race that somebody is in, or that a friend asks them for. */
import type { RaceSight } from "../../play/races";
import type { WirePart } from "../part";

export const RACES: WirePart<"race"> = {
  near({ town }, v, near) {
    near.race = town.systems.races.sight(v);
  },
  pack(w, near) {
    w.string(near.race ? JSON.stringify(near.race) : "");
  },
  read(r, near) {
    const races = r.string();
    near.race = races ? (JSON.parse(races) as RaceSight) : null;
  },
  hear({ systems }, near) {
    systems.races.hears(near.race);
  },
};
