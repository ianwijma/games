/**
 * Scene builder: turns one `RealtimeFrame` plus the page's round copy into what a viewer seat (your
 * own, or the followed one when spectating) sees this frame (plan C1, C2).
 *
 * - other players are interpolated between `shown.from` and `shown.to` (angles the short way round),
 *   your own token is drawn at `frame.predicted`;
 * - bullets are advanced from their snapshot origin by age, and appear only when the shown time
 *   reaches their tick (so they line up with the delayed tokens);
 * - everything is filtered through the viewer's field of view: an unseen enemy is in no list;
 * - events (shots, swings, hits, knock-outs, pick-ups, steps) go to the animation and the sound
 *   module, which turns unseen ones into heard-not-seen rings.
 *
 * The returned `Scene` and its arrays are reused: valid until the next `build`.
 */
import type { Muzzle, RealtimeFrame } from "@games/realtime";
import { TICK_RATE } from "@games/realtime";
import { DEFAULT_RULES, maxHpOfSeat, RADAR_NEAR, type RoundRules } from "../rules/config";
import type { MapData } from "../rules/map";
import { type Event, KIND, type LootEntry, type Snapshot, type State } from "../rules/types";
import { GUNS } from "../rules/weapons";
import { LID_PHASES, lidAt } from "../rules/zone";
import {
  type Game,
  gameAlive,
  gameAliveCount,
  gameLidOff,
  gameLidPace,
  gameLidRects,
  gameLidTiming,
  gameLoot,
  gameMap,
  gameOver,
  gameRules,
  newSeatRow,
  readRow,
  readShots,
  readSwings,
  type SeatRow,
  type SwingRec,
  snapSeatCount,
} from "./accessors";
import { type Animator, createAnimator } from "./anim";
import { castRay, createViewer, type Viewer } from "./fov";
import { createSound, type Sound } from "./sound";
import type { FxEvent, Scene, SceneBullet, SceneLid, SceneToken } from "./types";

const MAX_SEATS = 20;
const NO_REVEALED: ReadonlyMap<number, number> = new Map();
const TURN = Math.PI * 2;
/** A hit is a health drop of at least this much between two snapshots (zone damage is slower). */
const HIT_MIN = 4;
/** An own shot already shown locally hides the host's echo of it for this long. */
const LOCAL_ECHO_MS = 600;
const MAX_BULLETS = 200;
/** A bullet keeps being drawn this long (s) after its end, so a wall hit is seen. */
const BULLET_LINGER = 0.03;

export interface SceneInput {
  /** Your own seat in the round, or null when you are not in it. */
  ownSeat: number | null;
  /** Whose view to draw: your seat, or the followed seat when spectating. */
  viewSeat: number | null;
  /** Names by seat. */
  names?: readonly string[];
  /** Which seats are bots (marked with a BOT tag over the token). */
  bots?: readonly boolean[];
  /** Your local aim in radians (the host's echo of it lags); else the snapshot's aim. */
  localAim?: number | null;
  /**
   * Your own smoothed position, drawn instead of `frame.predicted` for your token, vision cone and
   * camera. Gameplay still uses the raw predicted position.
   */
  ownPos?: { x: number; y: number } | null;
  /** The card flipped face up to look at, and since when (local ms). */
  selectedLoot?: { id: number; since: number } | null;
  /** Cards this player flipped face up that still lie there: id to local ms flipped. */
  revealedLoot?: ReadonlyMap<number, number> | null;
  /**
   * "Full view" only: how far the screen reaches left/right and up/down of the viewer, in world
   * units. Everything inside it counts as seen. Default: within `FOV.fullRange`.
   */
  viewRadius?: { hw: number; hh: number };
  /** Dev demo only: draw every token, fog or not. */
  seeAll?: boolean;
}

export interface SceneBuilder {
  build(frame: RealtimeFrame<State, Snapshot, Event>, input: SceneInput): Scene;
  /**
   * Your own shot, shown at once (tracer, flash, recoil, sound) before the host echoes it. Call
   * when a firing sample is sent. `gun` is the gun kind code.
   */
  localShot(muzzle: Muzzle, gun: number, seat: number, now: number): void;
  /** Forget everything (also done by `build` when `frame.restored`). */
  reset(): void;
  readonly anim: Animator;
  readonly sound: Sound;
}

interface BulletState {
  ox: number;
  oy: number;
  angle: number;
  gun: number;
  seat: number;
  tick: number;
  speed: number;
  maxDist: number;
  fired: boolean;
}

function newToken(seat: number): SceneToken {
  return {
    seat,
    x: 0,
    y: 0,
    aim: 0,
    hp: 0,
    maxHp: 100,
    armour: 0,
    alive: false,
    gliding: false,
    reloading: false,
    healing: false,
    gun: -1,
    melee: KIND.flick,
    self: false,
    name: "",
    bot: false,
    style: seat,
    speed: 0,
    mag: null,
  };
}

/** Linear interpolation of angles the short way round. */
export function lerpAngle(a: number, b: number, f: number): number {
  let d = (b - a) % TURN;
  if (d > Math.PI) d -= TURN;
  else if (d < -Math.PI) d += TURN;
  return a + d * f;
}

export function createSceneBuilder(options: { anim?: Animator; sound?: Sound } = {}): SceneBuilder {
  const anim = options.anim ?? createAnimator();
  const sound = options.sound ?? createSound();

  const all: SceneToken[] = Array.from({ length: MAX_SEATS }, (_, i) => newToken(i));
  const present: boolean[] = new Array(MAX_SEATS).fill(false);
  const rowA = newSeatRow();
  const rowB = newSeatRow();
  const bullets: BulletState[] = [];
  let swings: SwingRec[] = [];
  let lastIngested = -1;
  const prevHp: number[] = new Array(MAX_SEATS).fill(-1);
  let hpTick = -1;
  const prevReload: boolean[] = new Array(MAX_SEATS).fill(false);
  const prevHeal: boolean[] = new Array(MAX_SEATS).fill(false);
  const lootById = new Map<number, LootEntry>();
  let lootSize = -1;
  const localAt: number[] = new Array(MAX_SEATS).fill(-1e9);
  const shotTick: number[] = new Array(MAX_SEATS).fill(-1);
  let localEvents: FxEvent[] = [];

  const snapBuf: { tick: number; snapshot: Snapshot }[] = [];
  const sceneBullets: SceneBullet[] = [];
  const bulletPool: SceneBullet[] = [];
  const scene: Scene = {
    now: 0,
    tick: 0,
    map: undefined as unknown as MapData,
    viewerSeat: null,
    following: false,
    viewer: null,
    cam: { x: 0, y: 0 },
    tokens: [],
    radar: [],
    maxHp: 100,
    bullets: sceneBullets,
    loot: [],
    lid: null,
    selectedLoot: null,
    revealedLoot: NO_REVEALED,
    events: [],
    alive: 0,
    fx: anim,
  };
  const lid: SceneLid = {
    rect: [0, 0, 0, 0],
    next: null,
    kind: "warn",
    warnLeftMs: 0,
    startsInMs: 0,
    damaging: false,
  };

  function reset(): void {
    bullets.length = 0;
    swings = [];
    lastIngested = -1;
    prevHp.fill(-1);
    hpTick = -1;
    prevReload.fill(false);
    prevHeal.fill(false);
    lootById.clear();
    lootSize = -1;
    localAt.fill(-1e9);
    shotTick.fill(-1);
    localEvents = [];
    anim.clear();
    sound.clear();
  }

  function fx(
    kind: FxEvent["kind"],
    seat: number,
    x: number,
    y: number,
    angle: number,
    value: number,
    viewer: Viewer | null,
    own: boolean,
  ): FxEvent {
    return {
      kind,
      seat,
      x,
      y,
      angle,
      value,
      seen: own || (viewer ? viewer.canSeeXY(x, y, 0.5) : false),
      own,
      local: false,
    };
  }

  function ingest(snaps: readonly { tick: number; snapshot: Snapshot }[]): void {
    for (const s of snaps) {
      if (s.tick <= lastIngested) continue;
      lastIngested = s.tick;
      for (const r of readShots(s.snapshot)) {
        const spec = GUNS[r.gun];
        if (!spec) continue;
        const max = castRay(
          scene.map.walls,
          r.x,
          r.y,
          Math.cos(r.angle),
          Math.sin(r.angle),
          spec.range,
        );
        bullets.push({
          ox: r.x,
          oy: r.y,
          angle: r.angle,
          gun: r.gun,
          seat: r.seat,
          tick: r.tick,
          speed: spec.speed,
          maxDist: max,
          fired: false,
        });
      }
      if (bullets.length > MAX_BULLETS) bullets.splice(0, bullets.length - MAX_BULLETS);
      for (const w of readSwings(s.snapshot)) swings.push(w);
    }
  }

  /**
   * "Players on the map": the minimap also shows living players the viewer cannot see, those within
   * `RADAR_NEAR` tokens ("near") or all of them ("all"). Every snapshot already carries every seat's
   * position, so this is only a choice of what to draw.
   */
  function fillRadar(rules: RoundRules, viewSeat: number | null): void {
    if (rules.radar === "off" || viewSeat === null) return;
    const me = all[viewSeat];
    if (!me || !present[viewSeat]) return;
    for (let seat = 0; seat < MAX_SEATS; seat++) {
      const t = all[seat] as SceneToken;
      if (seat === viewSeat || !present[seat] || !t.alive || scene.tokens.includes(t)) continue;
      if (rules.radar === "near" && Math.hypot(t.x - me.x, t.y - me.y) > RADAR_NEAR) continue;
      scene.radar.push(t);
    }
  }

  function build(frame: RealtimeFrame<State, Snapshot, Event>, input: SceneInput): Scene {
    const now = frame.now;
    if (frame.restored) reset();
    scene.now = now;
    scene.events.length = 0;
    scene.tokens.length = 0;
    scene.radar.length = 0;
    sceneBullets.length = 0;
    scene.viewer = null;
    scene.viewerSeat = null;
    scene.following = false;
    scene.lid = null;
    scene.loot = [];
    scene.selectedLoot = input.selectedLoot ?? null;
    scene.revealedLoot = input.revealedLoot ?? NO_REVEALED;

    const game: Game | null = frame.game;
    const latest = frame.latest;
    const rules = game ? gameRules(game) : DEFAULT_RULES;
    const fullView = rules.vision === "full";
    scene.maxHp =
      game && input.ownSeat !== null ? maxHpOfSeat(game.game, input.ownSeat) : rules.maxHp;
    if (game && !latest) {
      // No snapshots yet: the round copy's last known frame (a reload at the results screen, or a
      // restore during play, which clears the snapshots until the next one arrives).
      const map = gameMap(game);
      scene.map = map;
      scene.cam.x = map.width / 2;
      scene.cam.y = map.height / 2;
      const ps = game.game.players;
      // Only a finished round shows everyone. During play the same restored positions go through
      // the viewer's field of view, like any frame with a snapshot would.
      const open = gameOver(game);
      const vSeat = input.viewSeat ?? input.ownSeat;
      let fallbackViewer: Viewer | null = null;
      if (!open && vSeat !== null) {
        const vp = ps[vSeat];
        if (vp?.alive) {
          const vg = vp.guns[vp.slot];
          fallbackViewer = createViewer(
            map,
            { x: vp.x, y: vp.y },
            vp.aim,
            vg ? vg[0] : -1,
            fullView,
            input.viewRadius,
          );
          scene.viewer = fallbackViewer;
          scene.viewerSeat = vSeat;
          scene.following = vSeat !== input.ownSeat;
          scene.cam.x = vp.x;
          scene.cam.y = vp.y;
        }
      }
      // Seats left over from a bigger earlier round are not in this one.
      for (let seat = ps.length; seat < MAX_SEATS; seat++) present[seat] = false;
      for (let seat = 0; seat < Math.min(MAX_SEATS, ps.length); seat++) {
        const p = ps[seat];
        if (!p) continue;
        const t = all[seat] as SceneToken;
        t.x = p.x;
        t.y = p.y;
        t.aim = p.aim;
        t.hp = p.hp;
        t.maxHp = maxHpOfSeat(game.game, seat);
        t.armour = p.armour;
        t.alive = p.alive;
        t.gliding = false;
        t.reloading = false;
        t.healing = false;
        const g = p.guns[p.slot];
        t.gun = g ? g[0] : -1;
        t.melee = p.melee;
        t.mag = null;
        t.self = seat === input.ownSeat;
        t.name = input.names?.[seat] ?? `P${seat + 1}`;
        t.bot = input.bots?.[seat] === true;
        t.style = seat;
        t.speed = 0;
        present[seat] = true;
        if (
          open ||
          seat === input.ownSeat ||
          seat === vSeat ||
          (fallbackViewer?.canSeeXY(t.x, t.y, 0.5) ?? false)
        ) {
          scene.tokens.push(t);
        }
        if (open && p.place === 1) {
          // The winner sits above the result slip, which covers the middle of the screen.
          scene.cam.x = p.x;
          scene.cam.y = p.y + 8;
        }
      }
      scene.loot = gameLoot(game);
      scene.alive = gameAliveCount(game);
      fillRadar(rules, vSeat);
      anim.update(scene, now);
      return scene;
    }
    if (!game || !latest) {
      anim.update(scene, now);
      return scene;
    }
    // A restored game plays nothing older than the snapshot it restored to.
    if (frame.restored) lastIngested = latest.tick;
    const map = gameMap(game);
    scene.map = map;

    // -- time and snapshot pair ------------------------------------------------
    const shown = frame.shown;
    const from = shown?.from ?? latest;
    const to = shown?.to ?? latest;
    const frac = shown ? Math.min(1, Math.max(0, shown.frac)) : 0;
    const shownTick = from.tick + (to.tick - from.tick) * frac;
    scene.tick = shownTick;
    const hpSnap = frac < 0.5 ? from : to;

    // -- interpolate every seat ---------------------------------------------
    const seatCount = Math.min(
      MAX_SEATS,
      snapSeatCount(to.snapshot),
      snapSeatCount(from.snapshot) || MAX_SEATS,
    );
    for (let seat = 0; seat < MAX_SEATS; seat++) {
      const t = all[seat] as SceneToken;
      if (seat >= seatCount) {
        present[seat] = false;
        continue;
      }
      const okA = readRow(from.snapshot, seat, rowA);
      const okB = readRow(to.snapshot, seat, rowB);
      if (!okA && !okB) {
        present[seat] = false;
        continue;
      }
      present[seat] = true;
      const a: SeatRow = okA ? rowA : rowB;
      const b: SeatRow = okB ? rowB : rowA;
      const pickRow = frac < 0.5 ? a : b;
      t.x = a.x + (b.x - a.x) * frac;
      t.y = a.y + (b.y - a.y) * frac;
      t.aim = lerpAngle(a.aim, b.aim, frac);
      t.hp = pickRow.hp;
      t.maxHp = game ? maxHpOfSeat(game.game, seat) : rules.maxHp;
      t.armour = pickRow.armour;
      t.alive = pickRow.alive && gameAlive(game, seat);
      t.gliding = pickRow.gliding;
      t.reloading = pickRow.reloading;
      t.healing = pickRow.healing;
      t.gun = pickRow.gun;
      t.melee = pickRow.rulebook ? KIND.rulebook : KIND.flick;
      t.mag = pickRow.mag;
      t.self = seat === input.ownSeat;
      t.name = input.names?.[seat] ?? `P${seat + 1}`;
      t.bot = input.bots?.[seat] === true;
      t.style = seat;
      t.speed = 0;
    }

    // Your own token is where you predict it, and faces where you aim.
    const own = input.ownSeat !== null ? all[input.ownSeat] : undefined;
    if (own && input.ownSeat !== null && present[input.ownSeat] && own.alive) {
      // `ownPos` is the smoothed position (client/smooth.ts): token, cone and camera share it.
      const at = input.ownPos ?? frame.predicted;
      if (at && !own.gliding) {
        own.x = at.x;
        own.y = at.y;
      }
      if (typeof input.localAim === "number" && Number.isFinite(input.localAim)) {
        own.aim = input.localAim;
      }
    }

    // -- viewer -------------------------------------------------------------
    const vs = input.viewSeat;
    const vt = vs !== null ? all[vs] : undefined;
    let viewer: Viewer | null = null;
    if (vs !== null && vt && present[vs]) {
      viewer = createViewer(map, { x: vt.x, y: vt.y }, vt.aim, vt.gun, fullView, input.viewRadius);
      scene.viewer = viewer;
      scene.viewerSeat = vs;
      scene.following = vs !== input.ownSeat;
      scene.cam.x = vt.x;
      scene.cam.y = vt.y;
    } else {
      scene.cam.x = map.width / 2;
      scene.cam.y = map.height / 2;
    }

    // -- visible tokens ---------------------------------------------------------
    if (viewer) {
      for (let seat = 0; seat < MAX_SEATS; seat++) {
        if (!present[seat]) continue;
        const t = all[seat] as SceneToken;
        if (
          input.seeAll ||
          seat === vs ||
          seat === input.ownSeat ||
          viewer.canSeeXY(t.x, t.y, 0.5)
        ) {
          scene.tokens.push(t);
        }
      }
      fillRadar(rules, vs);
    }

    // -- shots and swings from snapshots ------------------------------------
    snapBuf[0] = from;
    snapBuf[1] = to;
    snapBuf[2] = latest;
    ingest(snapBuf);
    const nowS = shownTick;
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i] as BulletState;
      const age = (nowS - b.tick) / TICK_RATE;
      if (age < 0) continue;
      if (!b.fired) {
        b.fired = true;
        const echo = b.seat === input.ownSeat && now - (localAt[b.seat] as number) < LOCAL_ECHO_MS;
        if (!echo && shotTick[b.seat] !== b.tick) {
          shotTick[b.seat] = b.tick;
          scene.events.push(
            fx("shot", b.seat, b.ox, b.oy, b.angle, b.gun, viewer, b.seat === input.ownSeat),
          );
        }
      }
      const dist = b.speed * age;
      if (dist > b.maxDist + b.speed * BULLET_LINGER) {
        bullets.splice(i, 1);
        continue;
      }
      const d = Math.min(dist, b.maxDist);
      const x = b.ox + Math.cos(b.angle) * d;
      const y = b.oy + Math.sin(b.angle) * d;
      if (viewer?.canSeeXY(x, y, 0.2)) {
        let sb = bulletPool[sceneBullets.length];
        if (!sb) {
          sb = { x: 0, y: 0, angle: 0, gun: 0, seat: 0 };
          bulletPool.push(sb);
        }
        sb.x = x;
        sb.y = y;
        sb.angle = b.angle;
        sb.gun = b.gun;
        sb.seat = b.seat;
        sceneBullets.push(sb);
      }
    }
    if (swings.length) {
      const keep: SwingRec[] = [];
      for (const w of swings) {
        if (w.tick > nowS) {
          keep.push(w);
          continue;
        }
        const t = all[w.seat];
        if (t && present[w.seat]) {
          scene.events.push(
            fx("swing", w.seat, t.x, t.y, w.angle, w.kind, viewer, w.seat === input.ownSeat),
          );
        }
      }
      swings = keep;
    }

    // -- hits: a health drop between two snapshots --------------------------
    if (hpSnap.tick !== hpTick) {
      const primed = hpTick >= 0;
      hpTick = hpSnap.tick;
      for (let seat = 0; seat < seatCount; seat++) {
        const t = all[seat] as SceneToken;
        if (!present[seat]) continue;
        const was = prevHp[seat] as number;
        if (primed && was >= 0 && t.alive && was - t.hp >= HIT_MIN) {
          scene.events.push(
            fx("hit", seat, t.x, t.y, 0, was - t.hp, viewer, seat === input.ownSeat),
          );
        }
        prevHp[seat] = t.alive ? t.hp : 0;
        // Reload and heal: the flag going from off to on, once per snapshot step.
        const own = seat === input.ownSeat;
        if (primed && t.alive && t.reloading && !prevReload[seat]) {
          scene.events.push(fx("reload", seat, t.x, t.y, t.aim, 0, viewer, own));
        }
        if (primed && t.alive && t.healing && !prevHeal[seat]) {
          scene.events.push(fx("heal", seat, t.x, t.y, t.aim, 0, viewer, own));
        }
        prevReload[seat] = t.alive && t.reloading;
        prevHeal[seat] = t.alive && t.healing;
      }
    }

    // -- the round's own events ---------------------------------------------
    for (const fe of frame.restored ? [] : frame.events) {
      const e = fe.event;
      switch (e.t) {
        case "ko": {
          const t = all[e.seat];
          if (t && present[e.seat]) {
            scene.events.push(
              fx("ko", e.seat, t.x, t.y, t.aim, e.place, viewer, e.seat === input.ownSeat),
            );
          }
          break;
        }
        case "take": {
          const l = lootById.get(e.id);
          if (l && e.by >= 0) {
            scene.events.push(
              fx(
                "pickup",
                e.by,
                l[2] as number,
                l[3] as number,
                0,
                l[1] as number,
                viewer,
                e.by === input.ownSeat,
              ),
            );
          }
          lootById.delete(e.id);
          break;
        }
        case "land": {
          scene.events.push(
            fx("hop", e.seat, e.x, e.y, all[e.seat]?.aim ?? 0, 0, viewer, e.seat === input.ownSeat),
          );
          break;
        }
        case "lid":
          scene.events.push(fx("lid", -1, 0, 0, 0, e.stage, viewer, false));
          break;
        default:
          break;
      }
    }
    for (const le of localEvents) scene.events.push(le);
    localEvents = [];

    // -- loot, lid, counts --------------------------------------------------
    const loot = gameLoot(game);
    scene.loot = loot;
    if (frame.restored || frame.events.length > 0 || loot.length !== lootSize) {
      lootById.clear();
      for (const l of loot) lootById.set(l[0], l);
      lootSize = loot.length;
    }
    const rects = gameLidRects(game);
    // Lid off: no rectangles, so no lid on screen, no countdown chip and no warnings.
    if (rects.length > 0 && !gameLidOff(game)) {
      const pace = gameLidPace(game);
      const { k, at } = gameLidTiming(game);
      const l = lidAt(rects, shownTick, pace, k, at);
      const ph = LID_PHASES[l.phase];
      lid.rect = l.rect;
      lid.kind = ph?.kind ?? "closed";
      const target = ph && ph.kind !== "closed" ? rects[ph.stage] : undefined;
      lid.next = target
        ? [target[0] as number, target[1] as number, target[2] as number, target[3] as number]
        : null;
      // Phase times are in schedule time; real ticks = phase end * k / pace + at.
      lid.warnLeftMs =
        ph?.kind === "warn"
          ? Math.max(0, (((ph.end * k) / pace + at - shownTick) / TICK_RATE) * 1000)
          : 0;
      lid.startsInMs = Math.max(0, ((at - shownTick) / TICK_RATE) * 1000);
      lid.damaging = (ph?.dps ?? 0) > 0;
      scene.lid = lid;
    }
    scene.alive = gameAliveCount(game);

    // -- animation and sound ------------------------------------------------
    anim.update(scene, now);
    for (const ring of sound.handle(scene.events, viewer, now)) anim.addRing(ring, now);
    return scene;
  }

  return {
    build,
    localShot(muzzle, gun, seat, now) {
      localAt[seat] = now;
      localEvents.push({
        kind: "shot",
        seat,
        x: muzzle.x,
        y: muzzle.y,
        angle: muzzle.aim,
        value: gun,
        seen: true,
        own: true,
        local: true,
      });
    },
    reset,
    anim,
    sound,
  };
}
