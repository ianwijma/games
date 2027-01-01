/** The numbers of the road: how fast, how busy and how long, by its class. */

/** Metres per second by class of road: nothing, highway, boulevard, avenue, street, and a dirt road. */
export const SPEED = [0, 21, 14, 12.5, 9, 8];
/** How many cars there are, compared with a street. */
export const BUSY = [0, 2.6, 2.4, 2, 1, 0.5];
/** The longest that may drive there on its own. */
export const LONGEST = [0, 17, 17, 17, 10, 10];
export const PACE: Record<
  "car" | "heavy" | "bus" | "tram",
  { top: number; gain: number; brake: number }
> = {
  car: { top: 0, gain: 2.4, brake: 2.8 },
  heavy: { top: 0, gain: 1.1, brake: 1.9 },
  bus: { top: 11, gain: 1.1, brake: 1.4 },
  tram: { top: 12.5, gain: 1.1, brake: 1.3 },
};

/** Seconds per step, of the cars and of the people. What you see lies in between two steps. */
export const TICK = 0.1;
export const MOST_CARS = 900;
/** Metres from one place in a lane to the next. Together 60 on a kilometre of street. */
export const LANE_PLACE = 33;
