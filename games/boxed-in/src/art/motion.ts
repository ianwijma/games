/**
 * Boxed In motion sheet (task A2) as data.
 *
 * Units: distances in token widths (1 = one token, 60 sprite units); time in ms; angles in degrees.
 * +x is the aim direction, +y is to the player's right. Positions are relative to the token centre
 * (or to the muzzle for effects). `at` is 0..1 of the animation's duration. Everything animates
 * transform and alpha only. Easings are CSS timing functions.
 *
 * Every entry has `full` and `reduced`. `reduced` is what is played when the player prefers reduced
 * motion: no shaking, no strobing, no loops that exist only for flavour. Information that matters
 * (a hit, a shot you cannot see, the box lid edge) stays, as a still or a short fade.
 */
import type { GunId, WeaponId } from "./sprites";

export interface Key {
  at: number;
  x?: number;
  y?: number;
  rot?: number;
  scale?: number;
  /** Horizontal squash, for card flips. */
  scaleX?: number;
  alpha?: number;
}

export interface Anim {
  /** One cycle, in ms. */
  ms: number;
  easing: string;
  loop: boolean;
  /** Keyframes per named part. A part is drawn by the canvas code; names are listed in `parts`. */
  tracks: Readonly<Record<string, readonly Key[]>>;
}

export interface Motion {
  full: Anim;
  reduced: Anim | null;
  /** What `reduced` keeps. */
  kept: string;
  /** What `reduced` removes. */
  removed: string;
}

// ---------------------------------------------------------------- walking and holding

/** Walk: 700 ms per step cycle. Plays while the token moves; speed scales ms (faster = shorter). */
export const walkWobble: Motion = {
  full: {
    ms: 700,
    easing: "ease-in-out",
    loop: true,
    tracks: {
      body: [
        { at: 0, rot: -4, y: 0 },
        { at: 0.25, rot: 0, y: -0.033 },
        { at: 0.5, rot: 4, y: 0 },
        { at: 0.75, rot: 0, y: -0.033 },
        { at: 1, rot: -4, y: 0 },
      ],
      /** The two hands swap, 0.083 token widths either side. */
      handA: [
        { at: 0, x: 0.083 },
        { at: 0.5, x: -0.083 },
        { at: 1, x: 0.083 },
      ],
      handB: [
        { at: 0, x: -0.083 },
        { at: 0.5, x: 0.083 },
        { at: 1, x: -0.083 },
      ],
      /** Three dust puffs behind the token, 233 ms apart, drifting back 0.27 and shrinking. */
      dust: [
        { at: 0, x: 0, scale: 1, alpha: 0.85 },
        { at: 1, x: -0.27, scale: 0.3, alpha: 0 },
      ],
    },
  },
  reduced: {
    ms: 700,
    easing: "linear",
    loop: false,
    tracks: { body: [{ at: 0, rot: 0, y: 0 }] },
  },
  kept: "The token slides to its position and turns to face its aim. Nothing else moves.",
  removed: "Tilt, hop, hand swap and dust puffs.",
};

/** Gun sway while walking: the held gun rocks out of phase with the body and bobs. */
export const gunSway: Motion = {
  full: {
    ms: 700,
    easing: "ease-in-out",
    loop: true,
    tracks: {
      gun: [
        { at: 0, rot: -3 },
        { at: 0.5, rot: 3 },
        { at: 1, rot: -3 },
      ],
      /** Half a cycle behind the body wobble; 350 ms period, 0.025 token widths. */
      bob: [
        { at: 0, y: 0 },
        { at: 0.5, y: -0.025 },
        { at: 1, y: 0 },
      ],
    },
  },
  reduced: null,
  kept: "The gun is held still, pointing along the aim.",
  removed: "Sway and bob.",
};

// ---------------------------------------------------------------- shooting

export interface RecoilSpec {
  /** Time from shot to rest. For rapid guns this stays under the shot interval. */
  ms: number;
  easing: string;
  /** How far the gun jumps back, token widths. */
  kick: number;
  /** How far the whole token is pushed back, token widths. */
  push: number;
  /** Melee only: swing arc in degrees (centred on the aim) and the part of `ms` spent swinging. */
  arc?: number;
  windup?: number;
}

/** Peak at 6% of `ms`, back at rest by 30%. Melee swings wind up, sweep, then recover. */
export const recoil: Record<WeaponId, RecoilSpec> = {
  "pea-pistol": { ms: 220, easing: "ease-out", kick: 0.067, push: 0.017 },
  popper: { ms: 90, easing: "ease-out", kick: 0.03, push: 0.008 },
  scatter: { ms: 420, easing: "ease-out", kick: 0.117, push: 0.05 },
  "dart-rifle": { ms: 160, easing: "ease-out", kick: 0.08, push: 0.02 },
  longshot: { ms: 500, easing: "ease-out", kick: 0.15, push: 0.07 },
  flick: { ms: 260, easing: "cubic-bezier(.6,0,.4,1)", kick: 0, push: 0, arc: 90, windup: 0.2 },
  rulebook: {
    ms: 420,
    easing: "cubic-bezier(.6,0,.4,1)",
    kick: 0,
    push: 0,
    arc: 120,
    windup: 0.25,
  },
};

export const recoilReduced = {
  gun: "Kick is kept at half distance, as a single 60 ms nudge with no return bounce.",
  melee: "The weapon appears at the end of the swing for 120 ms, then fades. No sweep.",
  removed: "Token push, wind-up and overshoot.",
} as const;

/**
 * Reloading: the held gun shakes while the flag is on, in bursts. Everything is `sin` based (no
 * randomness): fast back-and-forth jolts, `rotDeg` degrees of rotation and `dip` token widths
 * sideways, at `hz` cycles a second, with the strength swelling and fading `burstHz` times a
 * second so the jolts come in bunches. Reduced motion drops the jolts and keeps a still sideways
 * dip of `dip`.
 */
export const reloadShake = {
  rotDeg: 24,
  hz: 14,
  dip: 0.14,
  burstHz: 2.5,
} as const;

/**
 * Healing: a ring around the token, a cream band with a green edge so it reads on the felt. It
 * pulses between `min` and `max` (alpha, and the radius moves by `swell` token widths) at `hz`.
 * Reduced motion draws it at a steady `steady`.
 */
export const healGlow = {
  /** The cream band and the green edge. */
  colour: "#fffaf0",
  edge: "#1f8a4c",
  hz: 1.6,
  min: 0.4,
  max: 1,
  steady: 0.85,
  /** Ring radius, band width and edge width, token widths. */
  radius: 0.74,
  width: 0.16,
  edgeWidth: 0.07,
  /** Radius swing over a pulse, token widths. */
  swell: 0.1,
} as const;

export interface FlashSpec {
  ms: number;
  /** Diameter in token widths, and how far in front of the muzzle it is centred. */
  size: number;
  ahead: number;
  /** Cone half-angle for the Scatter, otherwise 0. */
  coneDeg: number;
}

/** Star flash: scales 0.3 -> 1.15 in the first 25% (alpha 1), then 1.5 and out. */
export const muzzleFlash: Record<GunId, FlashSpec> & { easing: string; keys: readonly Key[] } = {
  easing: "ease-out",
  keys: [
    { at: 0, scale: 0.3, alpha: 0, rot: 0 },
    { at: 0.25, scale: 1.15, alpha: 1, rot: 10 },
    { at: 1, scale: 1.5, alpha: 0, rot: 20 },
  ],
  "pea-pistol": { ms: 90, size: 0.33, ahead: 0.1, coneDeg: 0 },
  popper: { ms: 50, size: 0.25, ahead: 0.1, coneDeg: 0 },
  scatter: { ms: 110, size: 0.9, ahead: 0.2, coneDeg: 24 },
  "dart-rifle": { ms: 70, size: 0.3, ahead: 0.12, coneDeg: 0 },
  longshot: { ms: 120, size: 0.6, ahead: 0.16, coneDeg: 0 },
};

export const muzzleFlashReduced = {
  kept: "One still flash at 60% size, 60 ms, no scale or spin. It marks where the shot left.",
  removed: "Scale-up, rotation and the second fade stage.",
} as const;

/** The Scatter shows exactly 8 pellets: a symmetric 42 degree cone. Angles from the aim, degrees. */
export const SCATTER_PELLET_ANGLES = [-21, -15, -9, -3, 3, 9, 15, 21] as const;
export const SCATTER_PELLETS = SCATTER_PELLET_ANGLES.length; // 8, as in the rules

/** Every pellet flies this far (token widths) while it fades, then is gone. */
export const scatterPellets: Motion = {
  full: {
    ms: 160,
    easing: "cubic-bezier(.2,.7,.3,1)",
    loop: false,
    tracks: {
      pellet: [
        { at: 0, x: 0, scale: 1, alpha: 0 },
        { at: 0.1, alpha: 1 },
        { at: 0.7, alpha: 1 },
        { at: 1, x: 0.7, scale: 0.8, alpha: 0 },
      ],
    },
  },
  reduced: {
    ms: 120,
    easing: "linear",
    loop: false,
    tracks: {
      pellet: [
        { at: 0, x: 0.5, alpha: 1 },
        { at: 1, x: 0.5, alpha: 0 },
      ],
    },
  },
  kept: "All 8 pellets, drawn still at 0.5 token widths for 120 ms then faded.",
  removed: "Their flight.",
};

/** A bullet's tracer streak: lifetime and length by gun (token widths). Fades linearly. */
export const tracerLife = {
  ms: 140,
  easing: "linear",
  /** Longer for fast guns. The Longshot's streak lasts longer so a far shot is still readable. */
  byGun: {
    "pea-pistol": { ms: 120, length: 0.5 },
    popper: { ms: 80, length: 0.35 },
    scatter: { ms: 100, length: 0.2 },
    "dart-rifle": { ms: 130, length: 0.8 },
    longshot: { ms: 220, length: 1.8 },
  } satisfies Record<GunId, { ms: number; length: number }>,
  keys: [
    { at: 0, alpha: 0.95 },
    { at: 1, alpha: 0 },
  ] satisfies readonly Key[],
  reduced: {
    kept: "The same streak at the same length, with the same lifetime. It is how a shot reads, not decoration.",
    removed: "Nothing; there is no motion beyond the fade, which is already a fade.",
  },
} as const;

// ---------------------------------------------------------------- taking damage

export const hitFlash: Motion = {
  full: {
    ms: 700,
    easing: "linear",
    loop: false,
    tracks: {
      /** Pure white overlay on the token, one flash, 130 ms. */
      flash: [
        { at: 0, alpha: 0 },
        { at: 0.02, alpha: 1 },
        { at: 0.19, alpha: 0 },
      ],
      /** 0.033 token widths, four swings in about 250 ms. */
      shake: [
        { at: 0, x: 0 },
        { at: 0.05, x: 0.033 },
        { at: 0.1, x: -0.033 },
        { at: 0.16, x: 0.033 },
        { at: 0.22, x: -0.017 },
        { at: 0.36, x: 0 },
      ],
      /** The damage number rises 0.133 token widths over 55% of the time, then fades. */
      number: [
        { at: 0, y: 0, alpha: 0 },
        { at: 0.08, alpha: 1 },
        { at: 0.55, y: -0.133, alpha: 1 },
        { at: 0.8, y: -0.133, alpha: 0 },
      ],
      /** hit-spark at the impact point. */
      spark: [
        { at: 0, scale: 0.4, alpha: 1 },
        { at: 0.15, scale: 1.1, alpha: 1 },
        { at: 0.3, scale: 1.3, alpha: 0 },
      ],
    },
  },
  reduced: {
    ms: 500,
    easing: "ease-out",
    loop: false,
    tracks: {
      /** A held red tint instead of a white strobe. */
      flash: [
        { at: 0, alpha: 0.5 },
        { at: 0.6, alpha: 0.5 },
        { at: 1, alpha: 0 },
      ],
      number: [
        { at: 0, alpha: 1 },
        { at: 0.8, alpha: 1 },
        { at: 1, alpha: 0 },
      ],
    },
  },
  kept: "A 500 ms red tint (no white strobe) and the damage number in place.",
  removed: "Shake, the number's rise and the spark burst.",
};

// ---------------------------------------------------------------- loot cards

/** The loot card (the shared CardBack) flips to its face when picked up, then flies to the HUD slot. */
export const pickupFlip: Motion = {
  full: {
    ms: 400,
    easing: "ease-in-out",
    loop: false,
    tracks: {
      /** Back, squashes to a line in 90 ms; the face (face-*) takes over and opens in 120 ms. */
      back: [
        { at: 0, scaleX: 1, scale: 1, alpha: 1 },
        { at: 0.225, scaleX: 0, scale: 1.15, alpha: 1 },
        { at: 0.226, scaleX: 0, alpha: 0 },
      ],
      face: [
        { at: 0.225, scaleX: 0, scale: 1.15, alpha: 0 },
        { at: 0.226, alpha: 1 },
        { at: 0.525, scaleX: 1, scale: 1.15, alpha: 1 },
        /** Holds for 60 ms, then glides to the slot on the HUD (target set by the canvas). */
        { at: 0.675, scaleX: 1, scale: 1.15, alpha: 1 },
        { at: 1, scaleX: 1, scale: 0.4, alpha: 0 },
      ],
    },
  },
  reduced: {
    ms: 200,
    easing: "ease-out",
    loop: false,
    tracks: {
      back: [
        { at: 0, alpha: 1 },
        { at: 1, alpha: 0 },
      ],
      face: [
        { at: 0, alpha: 0 },
        { at: 1, alpha: 1 },
      ],
    },
  },
  kept: "The card changes to its face with a 200 ms cross-fade, so you still see what you picked up.",
  removed: "Squash flip, pop to 1.15 and the glide to the HUD.",
};

/** Knock-out: the token flips to the dark round card back and its loot card drops beside it. */
export const knockOutFlip: Motion = {
  full: {
    ms: 700,
    easing: "ease-in-out",
    loop: false,
    tracks: {
      front: [
        { at: 0, scaleX: 1, alpha: 1 },
        { at: 0.35, scaleX: 0, alpha: 1 },
        { at: 0.351, alpha: 0 },
      ],
      /** `knock-out` sprite. Settles slightly smaller and darker than a live token. */
      back: [
        { at: 0.35, scaleX: 0, scale: 1, alpha: 0 },
        { at: 0.351, alpha: 1 },
        { at: 0.6, scaleX: 1, scale: 0.92, alpha: 1 },
      ],
      /** The loot card falls 0.47 token widths, turning from -25 to 12 degrees, with a 3 px bounce. */
      loot: [
        { at: 0.34, x: 0.87, y: -0.47, rot: -25, alpha: 0 },
        { at: 0.4, alpha: 1 },
        { at: 0.54, x: 0.87, y: 0, rot: 12 },
        { at: 0.6, y: -0.05, rot: 12 },
        { at: 0.66, y: 0, rot: 12, alpha: 1 },
        { at: 1, y: 0, rot: 12, alpha: 1 },
      ],
    },
  },
  reduced: {
    ms: 200,
    easing: "ease-out",
    loop: false,
    tracks: {
      front: [
        { at: 0, alpha: 1 },
        { at: 1, alpha: 0 },
      ],
      back: [
        { at: 0, alpha: 0, scale: 0.92 },
        { at: 1, alpha: 1, scale: 0.92 },
      ],
      loot: [
        { at: 0, x: 0.87, y: 0, rot: 12, alpha: 0 },
        { at: 1, x: 0.87, y: 0, rot: 12, alpha: 1 },
      ],
    },
  },
  kept: "Cross-fade from token to the dark card back, the loot card appears where it would land.",
  removed: "Flip, fall and bounce.",
};

// ---------------------------------------------------------------- dropping in

/**
 * Gliding in on a face-down card (the shared CardBack; only the shadow is a sprite).
 * The token rides 1.25x, the glider-shadow trails 0.35 across and 0.5 down and shrinks to 0.8.
 * Speed is a gameplay number; the animation is the pose, so `ms` is the bank-in blend.
 */
export const dropInGlide: Motion = {
  full: {
    ms: 600,
    easing: "ease-out",
    loop: false,
    tracks: {
      /** Blend into the gliding pose when the round starts. */
      rider: [
        { at: 0, scale: 1, y: 0 },
        { at: 1, scale: 1.25, y: -0.1 },
      ],
      card: [
        { at: 0, rot: 0 },
        /** Tilts toward the turn, up to 8 degrees, driven by the steering input. */
        { at: 1, rot: 0 },
      ],
      shadow: [
        { at: 0, x: 0.1, y: 0.15, scale: 1, alpha: 0.35 },
        { at: 1, x: 0.35, y: 0.5, scale: 0.8, alpha: 0.25 },
      ],
    },
  },
  reduced: {
    ms: 150,
    easing: "ease-out",
    loop: false,
    tracks: {
      rider: [
        { at: 0, scale: 1.25 },
        { at: 1, scale: 1.25 },
      ],
      shadow: [
        { at: 0, x: 0.35, y: 0.5, scale: 0.8, alpha: 0.25 },
        { at: 1, x: 0.35, y: 0.5, scale: 0.8, alpha: 0.25 },
      ],
    },
  },
  kept: "The raised pose (1.25x token, offset shadow) appears with a 150 ms fade.",
  removed: "The blend-in and the turn tilt.",
};

/** Hop off: the token drops to the board and the card flutters away. */
export const hopOff: Motion = {
  full: {
    ms: 320,
    easing: "cubic-bezier(.5,0,.9,.5)",
    loop: false,
    tracks: {
      rider: [
        { at: 0, scale: 1.25, y: -0.1 },
        { at: 0.75, scale: 1, y: 0 },
        /** Lands with a 0.04 squash-and-return. */
        { at: 0.88, scale: 0.94, y: 0 },
        { at: 1, scale: 1, y: 0 },
      ],
      shadow: [
        { at: 0, x: 0.35, y: 0.5, scale: 0.8, alpha: 0.25 },
        { at: 0.75, x: 0.05, y: 0.07, scale: 1, alpha: 0.35 },
        { at: 1, x: 0.05, y: 0.07, scale: 1, alpha: 0.35 },
      ],
      /** The empty card tumbles 0.9 token widths forward and fades over 600 ms (outlives `ms`). */
      card: [
        { at: 0, x: 0, rot: 0, alpha: 1 },
        { at: 1, x: 0.9, rot: 25, alpha: 0.4 },
      ],
    },
  },
  reduced: {
    ms: 120,
    easing: "ease-out",
    loop: false,
    tracks: {
      rider: [
        { at: 0, scale: 1.25 },
        { at: 1, scale: 1 },
      ],
      card: [
        { at: 0, alpha: 1 },
        { at: 1, alpha: 0 },
      ],
    },
  },
  kept: "The token returns to normal size in 120 ms and the card fades out.",
  removed: "Squash on landing, the card's tumble and the shadow glide.",
};

// ---------------------------------------------------------------- the box lid and sound

export interface LidSpec {
  /** One tile of the lid-edge strip is 40 units long = 0.667 token widths. */
  tileTw: number;
  /** Band thickness in token widths. */
  bandTw: number;
  /** The edge pattern slides along the edge, tile lengths per second. */
  scrollTilesPerSecond: number;
  /** Shown this long before each shrink starts (ms), pulsing. */
  warningMs: number;
}

export const lidClosingEdge: Motion & { spec: LidSpec } = {
  spec: { tileTw: 0.667, bandTw: 0.8, scrollTilesPerSecond: 0.8, warningMs: 5000 },
  full: {
    ms: 1000,
    easing: "ease-in-out",
    loop: true,
    tracks: {
      /** Warning pulse: the band breathes 0.6 to 1 alpha once a second. */
      pulse: [
        { at: 0, alpha: 0.6 },
        { at: 0.5, alpha: 1 },
        { at: 1, alpha: 0.6 },
      ],
      /** While shrinking: the edge pattern marches along the edge (see spec) and the edge moves in smoothly. */
      march: [
        { at: 0, x: 0 },
        { at: 1, x: 0.533 },
      ],
    },
  },
  reduced: {
    ms: 1000,
    easing: "linear",
    loop: false,
    tracks: { pulse: [{ at: 0, alpha: 1 }] },
  },
  kept: "The edge band, in place and moving only as far as the zone itself moves. The warning shows as a solid, fully opaque band.",
  removed: "Pulse and the marching pattern.",
};

/** Heard-not-seen: a ring grows from where a sound came from. Radius is set by loudness. */
export const heardRing: Motion & { radiusTw: { near: number; far: number } } = {
  radiusTw: { near: 1.4, far: 2.6 },
  full: {
    ms: 600,
    easing: "ease-out",
    loop: false,
    tracks: {
      ring: [
        { at: 0, scale: 0.4, alpha: 0.9 },
        { at: 1, scale: 1, alpha: 0 },
      ],
    },
  },
  reduced: {
    ms: 400,
    easing: "ease-out",
    loop: false,
    tracks: {
      /** Appears at full size and fades; it still shows direction and distance. */
      ring: [
        { at: 0, scale: 1, alpha: 0.9 },
        { at: 1, scale: 1, alpha: 0 },
      ],
    },
  },
  kept: "The ring, at final size, fading over 400 ms. It stays because it is the only cue when sound is off.",
  removed: "The growth from 0.4 to full size.",
};

// ---------------------------------------------------------------- index

export const MOTION = {
  walkWobble,
  gunSway,
  recoil,
  reloadShake,
  healGlow,
  muzzleFlash,
  scatterPellets,
  tracerLife,
  hitFlash,
  pickupFlip,
  knockOutFlip,
  dropInGlide,
  hopOff,
  lidClosingEdge,
  heardRing,
} as const;

export type MotionKey = keyof typeof MOTION;

/** Returns true when the player prefers reduced motion. Safe to call outside a browser. */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
