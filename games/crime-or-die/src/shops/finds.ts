/** The names of what somebody can find, on the street or in a machine. The rules are in `play/supplies.ts`. */

/** A new one goes at the end: they go over the wire by their number. `cash`: a bag with all that somebody had on them. */
export const FINDS = [
  "cash",
  "crate",
  "health",
  "armour",
  "bullets",
  "pistol",
  "smg",
  "shotgun",
  "molotov",
  "rocket",
  "flamer",
  "grenade",
  "minigun",
  "launcher",
  "fireworks",
  "revolver",
  "rifle",
  "sniper",
  // Never on the street: it is not in `OFTEN`.
  "teddy",
] as const;
export type Find = (typeof FINDS)[number];
