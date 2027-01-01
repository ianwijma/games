/** What a page shows to whoever travels by train, tram or bus. */
import type { Departure } from "../../traffic/departures";

/** What the sign says where somebody waits. */
export interface Board {
  name: string;
  list: Departure[];
  /** The last stop of a line: here they only get off, and it goes back from the other side. */
  ends?: boolean;
}

export interface Choice {
  label: string;
  act: () => void;
  /** It is a bus at the kerb, and they are not on a platform. */
  bus?: boolean;
}
