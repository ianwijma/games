/**
 * How big something in the air is for whoever shoots at it. Apart, because bullets (`fight/shooting.ts`) and rockets
 * (`features/shells/rules.ts`) both ask it, and the helicopter itself does not.
 */

/** Metres from the middle of a helicopter that a bullet or a rocket still hits. */
export const BROAD = 1.9;
