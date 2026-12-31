/** What they want with a boat race. */
import type { Handlers } from "../../room/handler";
import { RACE_ASKS } from "./types";

export const RACES = {
  race({ town }, v, r) {
    const what = RACE_ASKS[r[1]];
    if (what) town.systems.races.asks(v, what);
  },
} satisfies Partial<Handlers>;
