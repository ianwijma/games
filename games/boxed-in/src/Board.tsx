"use client";
/**
 * Boxed In's screen (plan C1 to C8). One full-viewport canvas drawn once per animation frame from
 * `handle.frame()`, a thin input layer for keyboard, mouse and two touch sticks, and a small React
 * HUD on top that only re-renders from the low-rate `view` and a 10 Hz look at the latest snapshot.
 *
 * Wiring: input modules -> this file's `inp` state -> `handle.setControls` (every changed sample,
 * with the muzzle while firing) and `handle.act` (one-off actions, answers shown as a toast).
 * Frame -> scene builder -> renderer and minimap. Sound starts on the first gesture when the shared
 * sound option is on. Rings (heard, not seen) are drawn whatever the option says.
 */
import type { PlayerId } from "@games/game";
import { copyOf, useFeedbackSource, useSound } from "@games/react";
import type { RealtimeBoardProps, RealtimeFrame } from "@games/realtime";
import { TICK_RATE } from "@games/realtime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadSprites } from "./art/sprites";
import { gameMaxHp, gameTutorial, newSeatRow, readRow } from "./client/accessors";
import {
  type Card,
  type CardPress,
  cardOf,
  cardPress,
  commandAction,
  dropSlotAction,
  koSlipText,
  nearestInReach,
  needsSlot,
  pruneRevealed,
  refusalText,
  type Selected,
  slotHint,
  tapSlot,
} from "./client/actions";
import { assistAim } from "./client/assist";
import { type BetBot, BetPanel, RushChip } from "./client/Bet";
import { type CommandId, helpLine } from "./client/bindings";
import {
  type BetUi,
  backerCounts,
  backersOf,
  betFromState,
  betKey,
  canVote,
  nameFor,
  personCount,
  pickOf,
  roundIds,
  seatNames,
} from "./client/bots";
import "./client/boxed-in.css";
import { CoachSlip } from "./client/Coach";
import { type CoachEvent, type CoachView, createCoach } from "./client/coach";
import { DevPanel } from "./client/DevPanel";
import { angleDiff } from "./client/fov";
import {
  ActionButtons,
  EMPTY_STATS,
  type HudStats,
  KeyHints,
  KoSlip,
  lidChipText,
  SpectateChip,
  sameStats,
  Toast,
  TopHud,
} from "./client/Hud";
import { cardPose, hitCard } from "./client/hit";
import { Inventory, itemName } from "./client/Inventory";
import { createDesktopInput, type InputHost } from "./client/input-desktop";
import { createTouchInput } from "./client/input-touch";
import { createMinimap } from "./client/minimap";
import { ConnectionNote, ResultSlip } from "./client/Overlay";
import { createRenderer } from "./client/render";
import { createSceneBuilder, type SceneBuilder } from "./client/scene";
import { createPoseSmoother, type PoseSmoother, pointerAim } from "./client/smooth";
import type { Sound } from "./client/sound";
import { useTips } from "./client/tips";
import type { Scene } from "./client/types";
import { maxHpOfSeat } from "./rules/config";
import {
  type Action,
  type CheatId,
  type Config,
  type Controls,
  type Event,
  NEUTRAL_CONTROLS,
  type SlotId,
  type Snapshot,
  type State,
} from "./rules/types";
import { GUNS, RULES } from "./rules/weapons";
import { mapById } from "./rules/world";
import { insideLid } from "./rules/zone";

export { DemoBoard } from "./client/DemoBoard";

/** The bundler replaces `process.env.NODE_ENV`; this package does not load Node's types. */
declare const process: { env: { NODE_ENV?: string } };

export type BoardProps = RealtimeBoardProps<State, Controls, Action, Config, Snapshot, Event>;
type Frame = RealtimeFrame<State, Snapshot, Event>;

/** Cards this close (token widths) can be picked up; a little under the rules' reach. */
const UI_REACH = RULES.pickupReach - 0.1;
const MAX_MARKS = 8;
const TOAST_MS = 2600;
const KO_SLIP_MS = 3000;
const HUD_MS = 100;
const MS_PER_TICK = 1000 / TICK_RATE;
/** Mouse aim ignores a pointer closer than this many pixels to the token. */
const AIM_DEAD_PX = 4;

interface InputState {
  mx: number;
  my: number;
  fire: boolean;
  /** A press happened since the last frame, even if it is already released: one shot is owed. */
  fireLatch: boolean;
  /** Mouse pointer in canvas pixels, or null. */
  pointer: { x: number; y: number } | null;
  /** Stick aim in radians, or null. */
  aimFixed: number | null;
  assist: boolean;
  /** The player has aimed at least once (before that the host's aim is used). */
  aimed: boolean;
  lastAim: number;
}

/** What the HUD buttons call. Set by the effect that owns the loop. */
interface Api {
  run(action: Action, withShot?: boolean): void;
  command(id: CommandId): void;
  select(card: Selected | null): void;
}

export function Board(props: BoardProps) {
  const { view, players, me, config } = props;
  const propsRef = useRef(props);
  propsRef.current = props;

  const [soundOn] = useSound();
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const soundRef = useRef<Sound | null>(null);
  // A tap in the lobby already counts: browsers remember the page was touched.
  const gestured = useRef(
    typeof navigator !== "undefined" && navigator.userActivation?.hasBeenActive === true,
  );

  // Coaching tips: only in tutorial rounds, and only while this device has them on.
  const [tipsOn] = useTips();
  const tipsOnRef = useRef(tipsOn);
  tipsOnRef.current = tipsOn;
  const [coachView, setCoachView] = useState<CoachView | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useFeedbackSource({ picture: () => canvasRef.current && copyOf(canvasRef.current) });
  const miniRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const visualsRef = useRef<HTMLDivElement>(null);
  const marksRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);

  const [stats, setStats] = useState<HudStats>(EMPTY_STATS);
  const [selected, setSelectedState] = useState<Selected | null>(null);
  const selectedRef = useRef<Selected | null>(null);
  const [dropFor, setDropFor] = useState<SlotId | null>(null);
  const [toast, setToast] = useState<{ text: string; hint: boolean } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [koSlip, setKoSlip] = useState<string | null>(null);
  const koTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [touch, setTouch] = useState(false);
  const touchRef = useRef(false);
  touchRef.current = touch;
  const keyLine = useMemo(() => helpLine(), []);

  // The round's seats: the people, then the bots (which are not lobby players).
  const roundSeats = roundIds(view.game);
  const { names, bots } = useMemo(() => seatNames(roundSeats, players), [roundSeats, players]);
  const namesRef = useRef(names);
  namesRef.current = names;
  const botsRef = useRef(bots);
  botsRef.current = bots;

  // Bets (only bots left): read from the replica's round state every frame.
  const [bet, setBet] = useState<BetUi | null>(null);
  const betRef = useRef<BetUi | null>(null);
  const [betBots, setBetBots] = useState<BetBot[]>([]);
  const tickRef = useRef({ tick: 0, at: 0 });
  const getTick = useCallback(() => {
    const t = tickRef.current;
    return t.tick + Math.min(2, (performance.now() - t.at) / MS_PER_TICK);
  }, []);

  const spectating = view.spectate !== null;
  const ended = props.phase === "ended" || view.result !== null;
  const kit = view.seat !== null ? (view.game?.game.players[view.seat] ?? null) : null;

  const showToast = useCallback((text: string, hint = false) => {
    setToast({ text, hint });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const showKoSlip = useCallback((text: string) => {
    setKoSlip(text);
    if (koTimer.current) clearTimeout(koTimer.current);
    koTimer.current = setTimeout(() => setKoSlip(null), KO_SLIP_MS);
  }, []);

  const select = useCallback((card: Selected | null) => {
    selectedRef.current = card;
    setSelectedState(card);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (koTimer.current) clearTimeout(koTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (window.matchMedia?.("(pointer: coarse)").matches) setTouch(true);
  }, []);

  // Sound: off until the shared option is on AND the player has touched the page once.
  useEffect(() => {
    const s = soundRef.current;
    if (!s) return;
    if (soundOn) {
      if (gestured.current) s.enable();
    } else s.setEnabled(false);
  }, [soundOn]);

  // The loop, the renderer and the input modules. Rebuilt only when the map changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    const layer = layerRef.current;
    const visuals = visualsRef.current;
    const marksBox = marksRef.current;
    if (!canvas || !layer || !visuals || !marksBox) return;
    const map = mapById(config.map);
    let stopped = false;
    let raf = 0;
    let teardown = () => {};

    const inp: InputState = {
      mx: 0,
      my: 0,
      fire: false,
      fireLatch: false,
      pointer: null,
      aimFixed: null,
      assist: false,
      aimed: false,
      lastAim: 0,
    };
    const last: { frame: Frame | null; scene: Scene | null; pos: { x: number; y: number } | null } =
      {
        frame: null,
        scene: null,
        pos: null,
      };
    let renderer: ReturnType<typeof createRenderer> | null = null;
    let builder: SceneBuilder | null = null;

    const enabled = (): boolean => {
      const v = propsRef.current.view;
      return v.inputEnabled && v.spectate === null && v.seat !== null;
    };

    const kitNow = () => {
      const v = propsRef.current.view;
      return v.seat !== null ? (v.game?.game.players[v.seat] ?? null) : null;
    };

    const muzzle = () =>
      last.pos ? { x: last.pos.x, y: last.pos.y, aim: inp.lastAim } : undefined;

    // What the player did, for the coach: filled here and by the loop, drained by the loop.
    const coachEvents: CoachEvent[] = [];
    const cardKinds = new Map<number, number>();

    const run = (action: Action, withShot = false): void => {
      if (!enabled()) return;
      const shot = withShot ? muzzle() : undefined;
      propsRef.current.handle.act(action, shot).then(
        (ans) => {
          if (ans.outcome === "refused") {
            const r = refusalText(action, ans.message);
            showToast(r.text, r.hint);
          } else if (
            action.type === "reload" ||
            action.type === "swap" ||
            action.type === "melee"
          ) {
            coachEvents.push({ t: action.type });
          }
        },
        () => {},
      );
    };

    /** The frame clock, which `Selected.since` and the flip animation use. */
    const clockNow = (): number => last.frame?.now ?? 0;
    /** Cards this player flipped that still lie there (id to flip time); they stay face up. */
    const revealed = new Map<number, number>();
    let lastFireAt = Number.NEGATIVE_INFINITY;

    /** Does what `cardPress` decided for `card`. */
    const applyPress = (press: CardPress, card: Card | null): void => {
      if (press.type === "select" && card) {
        revealed.set(card.id, clockNow());
        select({ ...card, since: clockNow() });
      } else if (press.type === "take" && card) {
        // Stays revealed until it is gone from the ground (a refused take leaves it face up).
        select(null);
        run({ type: "pickUp", loot: card.id, slot: press.slot });
      } else select(null);
    };

    const command = (id: CommandId): void => {
      const k = kitNow();
      if (!k) return;
      const loot = last.frame?.game?.game.loot ?? [];
      const nearest = last.pos ? nearestInReach(loot, last.pos.x, last.pos.y, UI_REACH) : null;
      if (id === "pickUpNearest") {
        // First press flips the nearest card face up (it stays), a second takes it.
        if (nearest) applyPress(cardPress(revealed, nearest, k), nearest);
        return;
      }
      const action = commandAction(id, k, nearest, selectedRef.current);
      if (action) {
        if (action.type === "pickUp") select(null);
        run(action, action.type === "melee");
      }
    };

    api.current = { run, command, select };

    /** World units from the camera centre to the canvas edges (Full view's reach). */
    const screenRadius = (): { hw: number; hh: number } | undefined => {
      if (!renderer) return undefined;
      const { cx, cy, scale } = renderer.camera;
      const rect = canvas.getBoundingClientRect();
      if (scale <= 0) return undefined;
      return {
        hw: Math.max(cx, rect.width - cx) / scale,
        hh: Math.max(cy, rect.height - cy) / scale,
      };
    };

    /** The card within pick-up reach under a canvas point, or null. */
    const cardAt = (cx: number, cy: number, precise = false): Card | null => {
      if (!renderer || !last.pos || !last.frame?.game) return null;
      const rect = canvas.getBoundingClientRect();
      const x = cx - rect.left;
      const y = cy - rect.top;
      // A finger gets a generous radius; a mouse has to be on the card as it is drawn.
      const reachPx = Math.max(32, renderer.camera.scale * 1.2);
      let best: Card | null = null;
      let bestD = reachPx;
      for (const l of last.frame.game.game.loot) {
        if (Math.hypot(l[2] - last.pos.x, l[3] - last.pos.y) > UI_REACH) continue;
        const s = renderer.worldToScreen(l[2], l[3]);
        const d = Math.hypot(s.x - x, s.y - y);
        if (precise) {
          // Every revealed card is drawn upright and larger: hit-test it as drawn.
          const pose = cardPose(l[0], revealed.has(l[0]), renderer.camera.scale);
          if (d < bestD && hitCard(x, y, s.x, s.y, pose.scale, pose.rot)) {
            bestD = d;
            best = cardOf(l);
          }
          continue;
        }
        if (d <= bestD) {
          bestD = d;
          best = cardOf(l);
        }
      }
      return best;
    };

    /** A touch tap or a mouse click on the board: look at a card, take it, or drop the selection. */
    const pressAt = (cx: number, cy: number, mouse = false): boolean => {
      const k = kitNow();
      let card = cardAt(cx, cy, mouse);
      // A mouse click is a shot first: it only counts as a card press on a card that needs a look
      // (walk-over cards never), and never in the middle of shooting.
      if (mouse && card && (!needsSlot(card.kind) || clockNow() - lastFireAt < 500)) card = null;
      if (!k || !card) {
        select(null);
        return false;
      }
      applyPress(cardPress(revealed, card, k), card);
      return true;
    };

    const doTap = (cx: number, cy: number, kind: "touch" | "mouse"): void => {
      const p = propsRef.current;
      if (p.view.spectate) {
        p.handle.follow("next");
        return;
      }
      if (kind !== "touch" || !enabled()) return;
      pressAt(cx, cy);
    };

    const host: InputHost = {
      enabled,
      move(x, y) {
        inp.mx = x;
        inp.my = y;
      },
      aimPointer(cx, cy) {
        const r = canvas.getBoundingClientRect();
        inp.pointer = { x: cx - r.left, y: cy - r.top };
        inp.aimFixed = null;
        inp.assist = false;
      },
      aimAngle(angle, assist) {
        inp.aimFixed = angle;
        inp.pointer = null;
        inp.assist = assist;
        inp.aimed = true;
      },
      fire(on) {
        inp.fire = on;
        if (on) inp.fireLatch = true;
        lastFireAt = clockNow();
      },
      command,
      tap: doTap,
      cardClick: (cx, cy) => pressAt(cx, cy, true),
    };
    const desktop = createDesktopInput(layer, host);
    const touchIn = createTouchInput(layer, host, visuals);

    // Controls last sent, to send only changes (and every frame while firing, for the muzzle).
    let sent: Controls | null = null;
    let wasEnabled = false;

    const neutral = (): void => {
      desktop.reset();
      touchIn.reset();
      inp.mx = 0;
      inp.my = 0;
      inp.fire = false;
      inp.fireLatch = false;
      sent = { ...NEUTRAL_CONTROLS, aim: inp.lastAim };
      propsRef.current.handle.setControls(sent);
    };

    const onBlur = (): void => neutral();
    const onVisibility = (): void => {
      if (document.visibilityState === "hidden") neutral();
    };
    const onLayerDown = (e: PointerEvent): void => {
      if (e.pointerType !== "mouse") setTouch(true);
    };
    const onGesture = (): void => {
      gestured.current = true;
      if (soundOnRef.current) soundRef.current?.enable();
    };
    const onEscape = (e: KeyboardEvent): void => {
      if (e.key === "Escape" && selectedRef.current) select(null);
    };
    window.addEventListener("keydown", onEscape);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    layer.addEventListener("pointercancel", neutral);
    layer.addEventListener("pointerdown", onLayerDown);
    window.addEventListener("pointerdown", onGesture, true);
    window.addEventListener("keydown", onGesture, true);

    const markEls: HTMLDivElement[] = [];
    const markEl = (i: number): HTMLDivElement => {
      let el = markEls[i];
      if (!el) {
        el = document.createElement("div");
        el.className = "bx-mark";
        marksBox.appendChild(el);
        markEls[i] = el;
      }
      return el;
    };

    function init(sprites: Awaited<ReturnType<typeof loadSprites>> | Record<string, never>): void {
      if (stopped) return;
      const r = createRenderer(canvas as HTMLCanvasElement, map, sprites);
      const b = createSceneBuilder();
      renderer = r;
      builder = b;
      soundRef.current = b.sound;
      if (soundOnRef.current && gestured.current) b.sound.enable();
      const mini = miniRef.current ? createMinimap(miniRef.current, map) : null;

      // Test hook for browser scripts: never in a production build; else only with
      // localStorage.bxDebug set. Read only.
      let debugOn = false;
      if (process.env.NODE_ENV !== "production") {
        try {
          debugOn = localStorage.getItem("bxDebug") === "1";
        } catch {}
      }
      if (debugOn) {
        (window as unknown as { __bx: unknown }).__bx = {
          snap: () => ({
            rows: (() => {
              const out: unknown[] = [];
              const lt = last.frame?.latest;
              const tmp = newSeatRow();
              for (let s = 0; lt && s < 20; s++) {
                if (readRow(lt.snapshot, s, tmp)) out.push({ ...tmp });
                else break;
              }
              return out;
            })(),
            pos: last.pos,
            aim: inp.lastAim,
            tick: last.frame?.game?.tick ?? null,
            players: last.frame?.game?.game.players ?? null,
            loot: last.frame?.game?.game.loot ?? null,
            tokens: last.scene?.tokens.map((t) => ({ seat: t.seat, x: t.x, y: t.y, hp: t.hp })),
            bullets: last.scene?.bullets.length ?? 0,
            cam: { x: r.camera.x, y: r.camera.y, scale: r.camera.scale },
            seat: propsRef.current.view.seat,
          }),
          w2s: (x: number, y: number) => {
            const s = r.worldToScreen(x, y);
            const rc = (canvas as HTMLCanvasElement).getBoundingClientRect();
            return { x: s.x + rc.left, y: s.y + rc.top };
          },
        };
      }

      const updateLayout = (): void => {
        r.resize();
        mini?.resize();
        const probe = probeRef.current;
        if (!probe) return;
        const cs = getComputedStyle(probe);
        const safe = {
          top: Number.parseFloat(cs.paddingTop) || 0,
          right: Number.parseFloat(cs.paddingRight) || 0,
          bottom: Number.parseFloat(cs.paddingBottom) || 0,
          left: Number.parseFloat(cs.paddingLeft) || 0,
        };
        const bh = bottomRef.current?.getBoundingClientRect().height ?? 0;
        rootRef.current?.style.setProperty("--bx-bottom", `${Math.round(bh + 16)}px`);
        r.setInsets({
          top: safe.top + 56,
          right: safe.right,
          bottom: safe.bottom + bh + 16,
          left: safe.left,
        });
      };
      const ro = new ResizeObserver(updateLayout);
      ro.observe(canvas as HTMLCanvasElement);
      if (bottomRef.current) ro.observe(bottomRef.current);
      updateLayout();

      const row = newSeatRow();
      const ownRow = newSeatRow();
      let hudAt = -1e9;
      let hudPrev: HudStats = EMPTY_STATS;
      let smoother: PoseSmoother | null = null;
      let smootherMap: string | null = null;
      let drawnPos: { x: number; y: number } | null = null;
      let smoothAt = 0;
      let firedTick = -1;
      let firedSince = 0;
      let nextLocalShot = 0;
      let dryToasted = false;
      let roundSeen = propsRef.current.view.round;
      let betKeyShown = "";
      let botsKey = "";
      let lastTick = -1;
      const botRow = newSeatRow();
      const coach = createCoach();
      let coachShown = "";

      const updateMarks = (frame: Frame, _scene: Scene, on: boolean): void => {
        let n = 0;
        const sel = selectedRef.current;
        let selSeen = false;
        const pos = last.pos;
        if (on && pos && frame.game) {
          for (const l of frame.game.game.loot) {
            if (Math.hypot(l[2] - pos.x, l[3] - pos.y) > UI_REACH) continue;
            const isSel = sel !== null && sel.id === l[0];
            if (isSel) selSeen = true;
            if (n >= MAX_MARKS) continue;
            const el = markEl(n++);
            const s = r.worldToScreen(l[2], l[3]);
            const size = Math.max(44, r.camera.scale * 1.7);
            el.style.display = "block";
            el.style.width = `${size}px`;
            el.style.height = `${size}px`;
            el.style.transform = `translate(${s.x - size / 2}px, ${s.y - size / 2}px)`;
            el.className = isSel ? "bx-mark sel" : "bx-mark";
            if (isSel) {
              el.dataset.label = itemName(l[1]);
              const k = kitNow();
              const hint = k ? slotHint(l[1], k, touchRef.current) : null;
              if (hint) el.dataset.hint = hint;
              else delete el.dataset.hint;
            } else {
              delete el.dataset.hint;
            }
          }
        }
        for (let i = n; i < markEls.length; i++)
          (markEls[i] as HTMLDivElement).style.display = "none";
        // Out of reach: look away. The card itself stays face up where it lies.
        if (sel && !selSeen) select(null);
      };

      const loop = (): void => {
        if (stopped) return;
        raf = requestAnimationFrame(loop);
        const p = propsRef.current;
        const frame = p.handle.frame();
        last.frame = frame;
        // A new round or a restored game starts from nothing: send the real state again. Read
        // before any early return: `frame.restored` is true for one frame only, and the runtime
        // has already cleared its held controls.
        if (frame.restored || p.view.round !== roundSeen) {
          if (p.view.round !== roundSeen) {
            coach.reset();
            revealed.clear();
          }
          roundSeen = p.view.round;
          sent = null;
          if (frame.restored) {
            // The smoothed position belongs to the old game: do not aim from it under the new camera.
            smoother?.reset();
            drawnPos = null;
          }
        }
        // A pick-up answered "accepted" can still lose the card to a lower seat in the same tick.
        if (!frame.restored) {
          // Kinds of the cards seen so far: a "take" event only names the card by id.
          const seenLoot = frame.game?.game.loot;
          if (seenLoot) {
            for (const l of seenLoot) cardKinds.set(l[0], l[1]);
            pruneRevealed(revealed, seenLoot);
          }
          for (const fe of frame.events) {
            if (fe.event.t === "spawn") cardKinds.set(fe.event.loot[0], fe.event.loot[1]);
          }
          if (cardKinds.size > 2000) cardKinds.clear();
          for (const fe of frame.events) {
            if (fe.event.t === "claimLost" && fe.event.seat === p.view.seat) {
              showToast("Someone got it first");
            }
            if (fe.event.t === "take" && fe.event.by === p.view.seat) {
              coachEvents.push({ t: "take", kind: cardKinds.get(fe.event.id) });
            }
            if (fe.event.t === "ko" && fe.event.seat === p.view.seat) {
              showKoSlip(koSlipText(fe.event.place, roundIds(p.view.game).length));
            }
          }
        }
        const game = frame.game;
        const latest = frame.latest;
        // Nothing to show yet, or nothing new: the last picture stays on the canvas.
        if (!game) return;

        // The bets: read from the replica's round state every frame (events may be missed by a
        // backgrounded tab; the state never is).
        {
          const nb = betFromState(game.game);
          betRef.current = nb;
          const key = betKey(nb);
          if (key !== betKeyShown) {
            betKeyShown = key;
            setBet(nb);
            if (nb === null) {
              botsKey = "";
              setBetBots([]);
            }
          }
          const tickNow = Math.max(game.tick, latest?.tick ?? 0);
          if (tickNow !== lastTick) {
            lastTick = tickNow;
            tickRef.current = { tick: tickNow, at: performance.now() };
          }
        }
        if (!latest) {
          // Until the first snapshot, act from where the restored game has me, not the old spot.
          const mine = p.view.seat !== null ? game.game.players[p.view.seat] : undefined;
          if (frame.restored && mine) last.pos = { x: mine.x, y: mine.y };
          // No snapshot (reload on the results screen): the round copy's last frame, all tokens.
          const sc = b.build(frame, {
            ownSeat: p.view.seat,
            viewSeat: null,
            names: namesRef.current,
            bots: botsRef.current,
            localAim: null,
            viewRadius: screenRadius(),
          });
          last.scene = sc;
          r.draw(sc, frame.now);
          mini?.draw(sc);
          if (hudPrev.left !== sc.alive) {
            hudPrev = { ...hudPrev, left: sc.alive };
            setStats(hudPrev);
          }
          return;
        }

        const v = p.view;
        const ownSeat = v.seat;
        const spec = v.spectate !== null;
        let viewSeat = ownSeat;
        if (spec) {
          const f = v.spectate?.following ?? null;
          const i = f === null ? -1 : roundIds(game).indexOf(f);
          viewSeat = i >= 0 ? i : null;
        }
        const on = enabled();

        // Where I am: predicted, else the snapshot's row.
        let ownKnown = false;
        if (ownSeat !== null && readRow(latest.snapshot, ownSeat, ownRow)) ownKnown = true;
        const pos =
          frame.predicted ?? (ownKnown && ownRow.alive ? { x: ownRow.x, y: ownRow.y } : last.pos);
        last.pos = pos;

        // Aim.
        let aim = inp.lastAim;
        if (on && pos) {
          if (inp.pointer) {
            // The camera follows your token, so it sits at the screen centre (the camera position
            // lags a frame behind `pos`, which made the aim swing with every step).
            // Aim from the token as drawn: last frame's smooth position under last frame's camera,
            // so the two agree and the aim does not swing with every simulation step.
            const from = (!spec && drawnPos) || pos;
            const at = r.worldToScreen(from.x, from.y);
            const a = pointerAim(inp.pointer.x, inp.pointer.y, at.x, at.y, AIM_DEAD_PX);
            if (a !== null) {
              aim = a;
              inp.aimed = true;
            }
          } else if (inp.aimFixed !== null) {
            aim = inp.aimFixed;
            const prev = last.scene;
            if (inp.assist && prev?.viewer) aim = assistAim(aim, pos, prev.tokens, prev.viewer);
          }
        }
        inp.lastAim = aim;

        // A smooth position for drawing (token, cone, camera); `pos` stays the raw one for gameplay.
        let ownPos: { x: number; y: number } | null = null;
        if (!spec && frame.predicted) {
          if (frame.restored || !smoother || smootherMap !== game.game.map) {
            smoother = createPoseSmoother(mapById(game.game.map));
            smootherMap = game.game.map;
          }
          const dtMs = Math.min(100, Math.max(0, frame.now - smoothAt));
          ownPos = smoother.update(dtMs, on ? inp.mx : 0, on ? inp.my : 0, frame.predicted);
        } else {
          smoother?.reset();
        }
        smoothAt = frame.now;
        drawnPos = ownPos;

        const scene = b.build(frame, {
          ownSeat,
          viewSeat,
          names: namesRef.current,
          bots: botsRef.current,
          localAim: on && inp.aimed ? aim : null,
          viewRadius: screenRadius(),
          ownPos,
          selectedLoot: selectedRef.current
            ? { id: selectedRef.current.id, since: selectedRef.current.since }
            : null,
          revealedLoot: revealed,
        });
        last.scene = scene;

        // Controls.
        if (on) {
          const send = inp.aimed ? aim : ownKnown ? ownRow.aim : aim;
          // A press and release between two frames still fires once (the latch is read here).
          const firing = inp.fire || inp.fireLatch;
          inp.fireLatch = false;
          // Firing means looking away from the card.
          if (firing && selectedRef.current) select(null);
          const c: Controls = { x: inp.mx, y: inp.my, aim: send, fire: firing };
          const s = sent;
          const changed =
            !s ||
            c.x !== s.x ||
            c.y !== s.y ||
            c.fire !== s.fire ||
            Math.abs(angleDiff(c.aim, s.aim)) > 0.004;
          if (changed || c.fire) {
            p.handle.setControls(c, c.fire && pos ? { x: pos.x, y: pos.y, aim: c.aim } : undefined);
            sent = c;
          }
          // Your shot shows at once: tracer and recoil, approximated from the weapon table.
          if (firing && ownSeat !== null && pos && ownKnown && ownRow.alive && !ownRow.gliding) {
            const spec2 = ownRow.gun >= 0 ? GUNS[ownRow.gun] : undefined;
            if (latest.tick !== firedTick) {
              firedTick = latest.tick;
              firedSince = 0;
            }
            const mag = ownRow.mag === null ? Number.POSITIVE_INFINITY : ownRow.mag - firedSince;
            if (spec2 && !ownRow.reloading && mag > 0 && frame.now >= nextLocalShot) {
              nextLocalShot = frame.now + spec2.cooldown * MS_PER_TICK;
              firedSince++;
              coachEvents.push({ t: "fire" });
              b.localShot(
                {
                  x: (ownPos ?? pos).x + Math.cos(aim) * RULES.muzzle,
                  y: (ownPos ?? pos).y + Math.sin(aim) * RULES.muzzle,
                  aim,
                },
                ownRow.gun,
                ownSeat,
                frame.now,
              );
            }
          }
          // Trigger pulled on an empty magazine with nothing in reserve: say so, once per pull.
          if (!firing) dryToasted = false;
          else if (
            !dryToasted &&
            ownKnown &&
            ownRow.alive &&
            !ownRow.gliding &&
            ownRow.gun >= 0 &&
            ownRow.mag === 0 &&
            ownRow.ammo === 0
          ) {
            dryToasted = true;
            showToast("No spare ammo");
          }
          wasEnabled = true;
        } else if (wasEnabled) {
          wasEnabled = false;
          neutral();
          sent = null;
        }

        r.draw(scene, frame.now);
        mini?.draw(scene);
        updateMarks(frame, scene, on);

        // The coach: tips in a tutorial round, from what is already on screen.
        const evs = coachEvents.splice(0);
        const over = p.phase === "ended" || v.result !== null;
        const kitRow = ownSeat !== null ? game.game.players[ownSeat] : undefined;
        let tip: CoachView | null = null;
        if (gameTutorial(game) && !over && ownSeat !== null && kitRow && ownKnown) {
          const pos2 = pos ?? { x: ownRow.x, y: ownRow.y };
          tip = coach.update(
            {
              tick: latest.tick,
              out: spec || !ownRow.alive,
              alive: ownRow.alive,
              x: pos2.x,
              y: pos2.y,
              hp: ownRow.hp,
              maxHp: gameMaxHp(game),
              gliding: ownRow.gliding,
              healing: ownRow.healing,
              gunInHand: ownRow.gun >= 0,
              mag: ownRow.mag,
              ammo: ownRow.ammo,
              gunsHeld: kitRow.guns.filter((g) => g !== null).length,
              heals: kitRow.heals,
              loot: game.game.loot,
              tokens: scene.tokens,
              ownSeat,
              lid: scene.lid,
              lidStage: game.game.lid?.n ?? 0,
            },
            evs,
            frame.now,
          );
        } else coach.update(null, evs, frame.now);
        if (!tipsOnRef.current) tip = null;
        const shownKey = tip ? `${tip.tip.id}|${tip.done}` : "";
        if (shownKey !== coachShown) {
          coachShown = shownKey;
          setCoachView(tip);
          const hl = tip?.tip.highlight;
          if (hl) rootRef.current?.setAttribute("data-coach", hl);
          else rootRef.current?.removeAttribute("data-coach");
        }

        // The HUD numbers, about 10 times a second.
        if (frame.now - hudAt >= HUD_MS) {
          hudAt = frame.now;
          const ok = ownSeat !== null && readRow(latest.snapshot, ownSeat, row);
          const next: HudStats = {
            hp: ok ? row.hp : hudPrev.hp,
            maxHp: scene.maxHp,
            armour: ok ? row.armour : hudPrev.armour,
            mag: ok ? row.mag : null,
            ammo: ok ? row.ammo : null,
            reloading: ok ? row.reloading : false,
            healing: ok ? row.healing : false,
            alive: ok ? row.alive : true,
            gliding: ok ? row.gliding && row.alive : false,
            left: scene.alive,
            lid: lidChipText(scene.lid),
            outside:
              ok &&
              row.alive &&
              !row.gliding &&
              scene.lid?.damaging === true &&
              !insideLid(scene.lid.rect, row.x, row.y),
          };
          if (!sameStats(hudPrev, next)) {
            hudPrev = next;
            setStats(next);
          }
          // The bots still in, for the betting sheet.
          const openBet = betRef.current;
          if (openBet && !openBet.rushed) {
            const ids = roundIds(game);
            const counts = backerCounts(openBet.picks);
            const list: BetBot[] = [];
            for (let seat = personCount(ids); seat < ids.length; seat++) {
              if (!readRow(latest.snapshot, seat, botRow) || !botRow.alive) continue;
              list.push({
                seat,
                name: namesRef.current[seat] ?? `Bot ${seat + 1}`,
                hp: botRow.hp,
                maxHp: maxHpOfSeat(game.game, seat),
                backers: counts.get(seat) ?? 0,
              });
            }
            const key = list.map((b) => `${b.seat}:${b.hp}:${b.maxHp}:${b.backers}`).join("|");
            if (key !== botsKey) {
              botsKey = key;
              setBetBots(list);
            }
          }
        }
      };
      raf = requestAnimationFrame(loop);

      teardown = () => {
        ro.disconnect();
        r.destroy();
        mini?.destroy();
        b.sound.destroy();
        if (soundRef.current === b.sound) soundRef.current = null;
      };
    }

    loadSprites(4).then(init, () => init({}));

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      teardown();
      desktop.destroy();
      touchIn.destroy();
      window.removeEventListener("keydown", onEscape);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      layer.removeEventListener("pointercancel", neutral);
      layer.removeEventListener("pointerdown", onLayerDown);
      window.removeEventListener("pointerdown", onGesture, true);
      window.removeEventListener("keydown", onGesture, true);
      for (const el of markEls) el.remove();
      api.current = null;
      void renderer;
      void builder;
    };
  }, [config.map, select, showToast, showKoSlip]);

  // -- HUD handlers ----------------------------------------------------------

  const onTapSlot = useCallback(
    (slot: SlotId) => {
      setDropFor(null);
      const k = propsRef.current.view.game?.game.players[propsRef.current.view.seat ?? -1];
      if (!k) return;
      const card = selectedRef.current;
      const action = tapSlot(slot, card, k);
      if (action) {
        select(null);
        api.current?.run(action);
      } else if (card) showToast(slotHint(card.kind, k, touchRef.current) ?? "Not that slot", true);
    },
    [select, showToast],
  );

  const onHoldSlot = useCallback((slot: SlotId) => {
    const k = propsRef.current.view.game?.game.players[propsRef.current.view.seat ?? -1];
    if (k && dropSlotAction(slot, k)) setDropFor(slot);
  }, []);

  const onDrop = useCallback((slot: SlotId) => {
    setDropFor(null);
    const k = propsRef.current.view.game?.game.players[propsRef.current.view.seat ?? -1];
    const action = k ? dropSlotAction(slot, k) : null;
    if (action) api.current?.run(action);
  }, []);

  const onBet = useCallback(
    (seat: number) => {
      const action: Action = { type: "bet", seat };
      propsRef.current.handle.act(action).then(
        (ans) => {
          if (ans.outcome === "refused") {
            const r = refusalText(action, ans.message);
            showToast(r.text, r.hint);
          }
        },
        () => {},
      );
    },
    [showToast],
  );

  const onCheat = useCallback(
    (id: CheatId) => {
      const action: Action = { type: "cheat", id };
      propsRef.current.handle.act(action).then(
        (ans) => {
          if (ans.outcome === "refused") showToast(ans.message ?? "Cheat refused", true);
        },
        () => {},
      );
    },
    [showToast],
  );

  const followed = view.spectate?.following ?? null;
  const followedName = followed === null ? null : nameFor(followed, players);
  const mine = pickOf(bet, view.seat);
  // Someone who left the room and came back has picks[seat] === -2: no vote, no sheet.
  const betOpen = bet !== null && !bet.rushed && spectating && !ended && canVote(bet, view.seat);
  const rushOn = bet !== null && bet.rushed && spectating && !ended;
  const winnerSeat = view.result?.winner ? roundSeats.indexOf(view.result.winner) : -1;
  const backers =
    ended && bet && winnerSeat >= 0
      ? backersOf(bet.picks, winnerSeat)
          .map((s) => roundSeats[s])
          .filter((id): id is PlayerId => id !== undefined)
      : [];

  return (
    <div className="bx" ref={rootRef}>
      <canvas className="bx-canvas" ref={canvasRef} />
      <div className="bx-layer" ref={layerRef} />
      <div className="bx-marks" ref={marksRef} aria-hidden="true" />
      <div className="bx-visuals" ref={visualsRef} aria-hidden="true" />
      <div className="bx-probe" ref={probeRef} aria-hidden="true" />
      <div className="bx-hud">
        <TopHud
          stats={stats}
          leave={props.leave}
          minimapRef={miniRef}
          spectating={spectating}
          offline={view.overlay === "reconnecting"}
        />
        <div className="bx-notes">
          <CoachSlip
            view={coachView}
            touch={touch}
            crowded={spectating || stats.outside || stats.lid !== null}
          />
          <KoSlip text={koSlip} />
          {spectating && !ended && (
            <SpectateChip
              name={followedName?.name ?? null}
              bot={followedName?.bot ?? false}
              out={view.seat !== null}
              onNext={() => props.handle.follow("next")}
            />
          )}
          {rushOn && <RushChip backing={mine >= 0 ? (names[mine] ?? null) : null} />}
          <ConnectionNote overlay={view.overlay} />
        </div>
        <ActionButtons
          touch={touch}
          gliding={stats.gliding && !spectating}
          reloading={stats.reloading}
          alive={stats.alive && !spectating && !ended && view.seat !== null}
          onReload={() => api.current?.run({ type: "reload" })}
          onMelee={() => api.current?.run({ type: "melee" }, true)}
          onHopOff={() => api.current?.run({ type: "hopOff" })}
        />
        {betOpen && bet && (
          <BetPanel
            bots={betBots}
            mine={mine}
            mineName={mine >= 0 ? (names[mine] ?? null) : null}
            until={bet.until}
            getTick={getTick}
            onPick={onBet}
          />
        )}
        {view.game?.game.rules?.dev === true && !ended && <DevPanel onCheat={onCheat} />}
        <Toast text={toast?.text ?? null} hint={toast?.hint ?? false} />
        <div className="bx-bottom" ref={bottomRef}>
          {!spectating && !touch && stats.alive && !ended && <KeyHints line={keyLine} />}
          {!spectating && (
            <Inventory
              kit={kit}
              mag={stats.mag}
              ammo={stats.ammo}
              hp={stats.hp}
              maxHp={stats.maxHp}
              healing={stats.healing}
              touch={touch}
              selected={selected}
              dropFor={dropFor}
              onTapSlot={onTapSlot}
              onHoldSlot={onHoldSlot}
              onDrop={onDrop}
              onDismissDrop={() => setDropFor(null)}
            />
          )}
        </div>
      </div>
      {ended && (
        <ResultSlip
          result={view.result}
          me={me}
          players={players}
          isOwner={props.isOwner}
          backers={backers}
          backedWinner={me !== null && backers.includes(me)}
          backToLobby={props.backToLobby}
          leave={props.leave}
        />
      )}
    </div>
  );
}
