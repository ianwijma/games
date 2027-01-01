/** What the police put on the road, as everybody knows it: spikes, and the end of a bridge that they closed. */
import type { Spot } from "../../play/between";

/** Spikes across a road. Who drives over them has flat tyres. */
export interface Strip extends Spot {
  id: number;
  /** Which way they drive there. It lies square to that, `long` metres from one end to the other. */
  dir: number;
  long: number;
  /** It lies there now. Otherwise an officer still holds it at the side of the road. */
  out: boolean;
}
/** A bridge between two islands, at one of its ends. */
export interface Mouth extends Spot {
  /** Onto the bridge, and half the width of its road. */
  dx: number;
  dy: number;
  half: number;
}
