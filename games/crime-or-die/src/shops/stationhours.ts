/** When somebody is in a police station or a hospital, and where they go when they leave it. */

/** As a line of the drawing: out of the door that is under that column, and a bit further. */
export const OUT = 99;
export const [DAY, NIGHT] = [[[7, 21]], [[21, 7]]] as const;
/** The change of the shift, three times a day: everybody sits in the briefing for a while. */
export const SHIFT = [
  [7.5, 9],
  [15.5, 17],
  [22.5, 24],
] as const;
/** When the press comes to hear nothing. */
export const NOON = [[11.5, 14]] as const;
