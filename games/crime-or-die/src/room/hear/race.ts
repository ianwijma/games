/** What they want with a boat race. */
import { RACE_ASKS } from "../../play/races";
import type { Handlers } from "../handler";

export const RACES = {
  race({ town }, v, r) {
    const what = RACE_ASKS[r[1]];
    if (what) town.systems.races.asks(v, what);
  },
} satisfies Partial<Handlers>;
