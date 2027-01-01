/**
 * How fast a patrol drives and runs, how long they look, and when they give up. More than one piece asks `FAST`, `SPRINT`, `TIRED`, `JOG` and
 * `NEVER`. The others are here because they stand in one line with each other: only one piece asks each of them. Each is a first guess, to be
 * tuned by playing.
 */

/** Metres per second: after somebody at heat 1, 2 and 3, on the way to a call, looking around, and to the station. */
export const FAST = { chase: [23, 27, 31], call: 17, look: 8, haul: 17, leave: 10 } as const;
/** An officer who sprints, who is out of breath, and who goes back to the car. */
export const [SPRINT, TIRED, JOG] = [7.6, 5.3, 4.2];
/**
 * Seconds without seeing somebody: how long the ones at the wheel follow the way they went, and how long an officer on foot
 * looks around where they saw them last. From how close by they begin with that, and how many metres they go for it.
 */
export const [LOST, SEARCHES, FROM, ROUNDS] = [4, 16, 1.8, 13];
/** Seconds to look around after a call, metres they walk from the spot, and that they drive when they cannot get out. */
export const [LOOKS, STEPS, ROUND] = [22, 11, 70];
/** Seconds after which a car that cannot get there turns back, and metres from everybody where one that is done goes. */
export const [NEVER, AWAY] = [60, 85];
