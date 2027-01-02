/**
 * Shared shapes of the client modules: what the scene builder hands the renderer, the minimap, the
 * animation state and the sound module. Plain data, no drawing, no DOM.
 */
import type { MapData } from "../rules/map";
import type { LootEntry } from "../rules/types";
import type { Viewer } from "./fov";

// -- fx events ---------------------------------------------------------------

export type FxKind =
  | "shot"
  | "swing"
  | "hit"
  | "ko"
  | "pickup"
  | "hop"
  | "step"
  | "lid"
  | "reload"
  | "heal";

/**
 * Something that happened this frame, in world units. Built by the scene builder (and, for steps,
 * the animation), read by the animation and the sound module.
 */
export interface FxEvent {
  kind: FxKind;
  seat: number;
  x: number;
  y: number;
  /** Radians: shot or swing direction. */
  angle: number;
  /** Gun kind (shot), melee kind (swing), damage (hit), loot kind (pickup), stage (lid). */
  value: number;
  /** The viewer can see the source. Unseen sources only make a sound and a ring. */
  seen: boolean;
  /** The viewer's own token. */
  own: boolean;
  /** Played at once from the viewer's own input, before the host's echo (plan: "your shot"). */
  local: boolean;
}

/** A heard-not-seen cue for the renderer: where, which way from the viewer, how loud. */
export interface Ring {
  x: number;
  y: number;
  /** Radians, from the viewer toward the source. */
  angle: number;
  dist: number;
  /** 0..1. */
  strength: number;
}

// -- scene -------------------------------------------------------------------

export interface SceneToken {
  seat: number;
  x: number;
  y: number;
  /** Radians. */
  aim: number;
  hp: number;
  /** This seat's maximum (bots may differ from people). */
  maxHp: number;
  armour: number;
  alive: boolean;
  gliding: boolean;
  reloading: boolean;
  /** Using a bandage (the heal timer runs). */
  healing: boolean;
  /** Active gun kind, -1 for none. */
  gun: number;
  /** Melee kind code (5 flick, 6 rulebook). */
  melee: number;
  /** The viewer's own token. */
  self: boolean;
  name: string;
  /** A bot: its name tag carries a BOT mark. */
  bot: boolean;
  /** Index into PLAYER_STYLES. */
  style: number;
  /** Estimated speed, units a second. */
  speed: number;
  /** Rounds in the active magazine when the snapshot says so. */
  mag: number | null;
}

export interface SceneBullet {
  x: number;
  y: number;
  /** Radians, the flight direction. */
  angle: number;
  /** Gun kind. */
  gun: number;
  seat: number;
}

export interface SceneLid {
  /** The current lid opening `[x0, y0, x1, y1]`. Outside it the lid is closed. */
  rect: [number, number, number, number];
  /** The opening the lid is heading for, while it warns or shrinks. */
  next: [number, number, number, number] | null;
  kind: "warn" | "shrink" | "closed";
  /** Milliseconds until a warning ends; 0 outside a warning. */
  warnLeftMs: number;
  /** Milliseconds until the lid schedule starts (the grace period); 0 once it has. */
  startsInMs: number;
  /** The lid hurts anyone outside the opening in this phase. */
  damaging: boolean;
}

export interface Scene {
  /** Local ms, the same clock `draw` gets. */
  now: number;
  /** Shown tick, fractional. */
  tick: number;
  map: MapData;
  /** Whose view this is, or null when there is no round copy yet. */
  viewerSeat: number | null;
  /** The viewer is a spectator following someone else. */
  following: boolean;
  /** Null until the round has a position for the viewer. */
  viewer: Viewer | null;
  /** Where the camera looks. */
  cam: { x: number; y: number };
  /** Visible tokens only (and always the viewer's own). Reused between builds. */
  tokens: SceneToken[];
  /** Living players outside the view that the room's "Players on the map" setting shows on the minimap. */
  radar: SceneToken[];
  /** Everyone's maximum health in this round (health bars are drawn against it). */
  maxHp: number;
  /** Visible bullets in flight. Reused between builds. */
  bullets: SceneBullet[];
  /** All loot of the round copy (the renderer culls by camera). Not copied. */
  loot: readonly LootEntry[];
  lid: SceneLid | null;
  /** The card the player flipped to look at (drawn face up), or null. `since` is local ms. */
  selectedLoot: { id: number; since: number } | null;
  /** Cards flipped face up that still lie there (drawn face up), id to local ms flipped. */
  revealedLoot: ReadonlyMap<number, number>;
  /** Everything that happened since the previous build. Reused between builds. */
  events: FxEvent[];
  /** Players still in play. */
  alive: number;
  /** Animation state to draw with. */
  fx: AnimView;
}

// -- animation state ---------------------------------------------------------

/** How one token is posed this frame. Offsets are in world units / radians, aim-relative. */
export interface TokenPose {
  /** Extra body rotation, radians. */
  rot: number;
  /** Body offset along world y (hop) and x (hit shake). */
  hop: number;
  shakeX: number;
  /** Held weapon: extra rotation, sideways bob, kick back along the aim. */
  gunRot: number;
  gunBob: number;
  gunKick: number;
  /** Reloading: gun jitter (extra rotation, radians) and dip (sideways, world units). */
  gunShake: number;
  gunDip: number;
  /** Healing: 0..1 pulse of the green glow; 0 when not healing. */
  healGlow: number;
  /** Whole token pushed back along the aim. */
  push: number;
  /** Walking: 0..1 weight of the wobble. */
  walk: number;
  /** Hit overlay: alpha and whether it is the reduced-motion red tint instead of white. */
  flash: number;
  flashRed: boolean;
  /** Melee swing: weapon kind, rotation offset and alpha; `swing` false when idle. */
  swing: boolean;
  swingKind: number;
  swingRot: number;
  swingAlpha: number;
  /** Knocked-out flip: front and back layers. koT is -1 while the token is alive. */
  koT: number;
  frontScaleX: number;
  frontAlpha: number;
  backScaleX: number;
  backAlpha: number;
  backScale: number;
  /** Gliding on a card: 0..1 blend, rider scale and lift; shadow offset. */
  glide: boolean;
  riderScale: number;
  riderLift: number;
  shadowX: number;
  shadowY: number;
  shadowScale: number;
  shadowAlpha: number;
}

export type EffectKind =
  | "flash"
  | "tracer"
  | "spark"
  | "number"
  | "ring"
  | "pickup"
  | "dropcard"
  | "hopcard"
  | "dust"
  | "burst";

/** One short effect. The `computed` block is refreshed by the animation each frame. */
export interface AnimEffect {
  kind: EffectKind;
  start: number;
  ms: number;
  x: number;
  y: number;
  /** Direction, radians (flash, tracer, dropcard, hopcard). */
  angle: number;
  /** Kind of gun or loot, damage, or ring radius, depending on `kind`. */
  n: number;
  /** Tracer length or ring strength. */
  len: number;
  seat: number;
  // computed
  alpha: number;
  scale: number;
  scaleX: number;
  rot: number;
  ox: number;
  oy: number;
  /** Second layer (pickup face). */
  alpha2: number;
  scaleX2: number;
}

export interface AnimView {
  /** Pose per seat (index = seat). Valid for tokens in the current scene. */
  readonly poses: readonly TokenPose[];
  /** Live effects. */
  readonly effects: readonly AnimEffect[];
  readonly reduced: boolean;
}
