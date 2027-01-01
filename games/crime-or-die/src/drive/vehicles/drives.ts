/** How every vehicle drives. The numbers come from research 28 and 29. */

/** How something drives. Metres, seconds and kilos. */
export interface Drive {
  mass: number;
  /** Metres between the axles, and which part of that lies before the centre of mass. */
  axles: number;
  front: number;
  /** The circle it turns in, between walls. */
  circle: number;
  top: number;
  /** Metres per second faster, every second: the most the front and the rear tyres can do. */
  gripFront: number;
  gripRear: number;
  /** What is left of the rear grip with the handbrake on. */
  hand: number;
  pull: number;
  brake: number;
  /** Seconds the tyres need to grab. More feels heavier. */
  bite: number;
  /** How fast the wheels turn, in radians per second. */
  steer: number;
  /** How much the gas takes from the rear grip. */
  loose: number;
}

const drive = (
  mass: number,
  axles: number,
  front: number,
  circle: number,
  top: number,
  gripFront: number,
  gripRear: number,
  hand: number,
  pull: number,
  brake: number,
  bite: number,
  steer: number,
  loose: number,
): Drive => ({
  mass,
  axles,
  front,
  circle,
  top,
  gripFront,
  gripRear,
  hand,
  pull,
  brake,
  bite,
  steer,
  loose,
});

const floats = (mass: number, top: number): Drive =>
  drive(mass, 3.4, 0.45, 12, top, 1.7, 1.7, 1, 5, 4, 0.3, 1, 0);

/** Every way of driving there is. A vehicle takes the one that fits it best. */
export const DRIVES = {
  small: drive(1100, 2.5, 0.42, 10, 26, 22, 23, 0.3, 10, 20, 0.05, 7, 0),
  sedan: drive(1450, 2.8, 0.46, 11, 30, 20, 21, 0.28, 10, 19, 0.07, 6, 0.15),
  taxi: drive(1600, 2.9, 0.47, 10.5, 29, 19, 19.5, 0.25, 9.5, 18, 0.09, 6, 0.15),
  sports: drive(1350, 2.55, 0.52, 11, 38, 27, 28, 0.28, 15, 24, 0.035, 8, 0.3),
  super: drive(1300, 2.6, 0.55, 11, 46, 30, 32, 0.28, 20, 28, 0.03, 8.5, 0.25),
  muscle: drive(1700, 2.9, 0.48, 12, 36, 21, 19, 0.2, 15, 17, 0.08, 5.5, 0.6),
  heavy: drive(2000, 3.2, 0.48, 12.5, 30, 17, 18, 0.28, 9, 17, 0.12, 5, 0.15),
  offroad: drive(2300, 2.9, 0.49, 12, 29, 16, 17.5, 0.28, 9, 17, 0.12, 5, 0.1),
  pickup: drive(2100, 3.4, 0.46, 13, 28, 16.5, 15, 0.22, 9, 16, 0.12, 5, 0.4),
  van: drive(2400, 3.5, 0.47, 13, 25, 14, 15.5, 0.28, 6.5, 14, 0.14, 4.5, 0),
  truck: drive(6500, 4.2, 0.52, 16.5, 22, 11, 12.5, 0.4, 4.5, 11, 0.18, 3.2, 0),
  lorry: drive(8000, 3.7, 0.35, 14.5, 23, 10, 11.5, 0.5, 3.5, 9, 0.2, 2.8, 0),
  /** The same with a trailer behind it. */
  towing: drive(26000, 3.7, 0.35, 22, 20, 10, 11.5, 1, 2.3, 6, 0.2, 2.8, 0),
  bus: drive(12000, 5.9, 0.58, 21.5, 21, 9.5, 11, 0.5, 3.5, 9, 0.22, 2.6, 0),
  tractor: drive(4500, 2.6, 0.6, 10, 12, 10, 11, 0.6, 4, 10, 0.1, 3, 0),
  /** On tracks: slow, heavy, and it turns nearly on the spot. */
  tracks: drive(21000, 2.6, 0.5, 5, 6.5, 10, 11, 0.6, 3.4, 9, 0.2, 2.6, 0),
  /** Eight wheels under a lot of steel. */
  armour: drive(14000, 4.4, 0.5, 16, 24, 13, 14.5, 0.35, 5.5, 13, 0.18, 3.4, 0),
  /** Slower than anything that comes after it, heavier than all of that, and on tracks it turns in its own length. */
  tank: drive(42000, 3.6, 0.5, 7, 15, 12, 13, 0.6, 4.8, 11, 0.16, 3, 0),
  /** A tram beside its rails: it only slides. */
  derailed: drive(15000, 6, 0.5, 40, 1, 9, 10, 0.6, 0.1, 6, 0.3, 1, 0),
  police: drive(1750, 2.95, 0.48, 11, 36, 24, 25, 0.27, 13.5, 22, 0.05, 7, 0.2),
  ambulance: drive(3500, 3.7, 0.5, 13.5, 28, 14.5, 16, 0.32, 7, 14, 0.13, 4.5, 0),
  fire: drive(13000, 4.6, 0.52, 18.5, 24, 11, 12.5, 0.45, 4.3, 10, 0.19, 2.8, 0),
  bike: drive(230, 1.45, 0.5, 6.5, 38, 24, 25, 0.55, 17, 18, 0.03, 9, 0.15),
  scooter: drive(150, 1.35, 0.5, 5.5, 20, 18, 19, 0.6, 7, 13, 0.04, 8, 0),
  /** A golf cart: faster than a real one, or nobody would take it, and it turns nearly on the spot. */
  cart: drive(420, 1.65, 0.48, 5.4, 11, 13, 13.5, 0.5, 5.5, 11, 0.05, 7, 0),
  /** On water: how heavy, and how fast. The rest of how a boat goes is in `drive/boat.ts`. */
  dinghy: floats(420, 13),
  motorboat: floats(1800, 23),
  cruiser: floats(5200, 17),
  patrolboat: floats(2600, 24),
  yacht: floats(5200, 6.5),
  tug: floats(42000, 8),
  trawler: floats(60000, 8.5),
  ferry: floats(420000, 10),
  barge: floats(900000, 6),
  /** Boats that race (row 470): a bit slower than the real ones, or nobody can steer them between the piers. */
  tunnel: floats(620, 37),
  gofast: floats(4400, 31),
  sprint: floats(600, 29),
  jetski: floats(390, 26),
  motoryacht: floats(28000, 14),
  superyacht: floats(780000, 11),
  /** Two hulls and a lot of engine, so it is as fast as the old speedboats (row 494). */
  fastferry: floats(620000, 25),
  /**
   * A hundred metres long: it answers after seconds, and needs half a minute to stop. For `paddle` in `play/afloat.ts`. There
   * `steer` is how far it turns in a second, `bite` how many seconds that takes, and `gripRear` which part of going sideways
   * the water takes off every second. The axles do nothing.
   */
  boxship: drive(5200000, 60, 0.5, 200, 7.5, 0.5, 0.5, 1, 0.42, 0.3, 2.6, 0.075, 0),
} satisfies Record<string, Drive>;
