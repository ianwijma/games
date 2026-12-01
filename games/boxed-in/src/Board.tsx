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
import { useSound } from "@games/react";
import type { RealtimeBoardProps, RealtimeFrame } from "@games/realtime";
import { TICK_RATE } from "@games/realtime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadSprites } from "./art/sprites";
import { newSeatRow, readRow } from "./client/accessors";
import {
  type Card,
  cardOf,
  commandAction,
  dropSlotAction,
  nearestInReach,
  tapCard,
  tapSlot,
} from "./client/actions";
import { assistAim } from "./client/assist";
import type { CommandId } from "./client/bindings";
import "./client/boxed-in.css";
import { angleDiff } from "./client/fov";
import {
  ActionButtons,
  EMPTY_STATS,
  type HudStats,
  SpectateChip,
  sameStats,
  Toast,
  TopHud,
} from "./client/Hud";
import { Inventory, itemName } from "./client/Inventory";
import { createDesktopInput, type InputHost } from "./client/input-desktop";
import { createTouchInput } from "./client/input-touch";
import { createMinimap } from "./client/minimap";
import { ConnectionNote, ResultSlip } from "./client/Overlay";
import { createRenderer } from "./client/render";
import { createSceneBuilder, type SceneBuilder } from "./client/scene";
import type { Sound } from "./client/sound";
import type { Scene } from "./client/types";
import {
  type Action,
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

export { DemoBoard } from "./client/DemoBoard";

/** The bundler replaces `process.env.NODE_ENV`; this package does not load Node's types. */
declare const process: { env: { NODE_ENV?: string } };

export type BoardProps = RealtimeBoardProps<State, Controls, Action, Config, Snapshot, Event>;
type Frame = RealtimeFrame<State, Snapshot, Event>;

/** Cards this close (token widths) can be picked up; a little under the rules' reach. */
const UI_REACH = RULES.pickupReach - 0.1;
const MAX_MARKS = 8;
const TOAST_MS = 2600;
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
  select(card: Card | null): void;
}

export function Board(props: BoardProps) {
  const { view, players, me, config } = props;
  const propsRef = useRef(props);
  propsRef.current = props;

  const [soundOn] = useSound();
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;
  const soundRef = useRef<Sound | null>(null);
  const gestured = useRef(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const visualsRef = useRef<HTMLDivElement>(null);
  const marksRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);

  const [stats, setStats] = useState<HudStats>(EMPTY_STATS);
  const [selected, setSelectedState] = useState<Card | null>(null);
  const selectedRef = useRef<Card | null>(null);
  const [dropFor, setDropFor] = useState<SlotId | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [touch, setTouch] = useState(false);

  const seats = view.game?.seats ?? [];
  const names = useMemo(
    () => seats.map((id, i) => players.find((p) => p.id === id)?.name ?? `Player ${i + 1}`),
    [seats, players],
  );
  const namesRef = useRef(names);
  namesRef.current = names;

  const spectating = view.spectate !== null;
  const ended = props.phase === "ended" || view.result !== null;
  const kit = view.seat !== null ? (view.game?.game.players[view.seat] ?? null) : null;

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const select = useCallback((card: Card | null) => {
    selectedRef.current = card;
    setSelectedState(card);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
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

    const run = (action: Action, withShot = false): void => {
      if (!enabled()) return;
      const shot = withShot ? muzzle() : undefined;
      propsRef.current.handle.act(action, shot).then(
        (ans) => {
          if (ans.outcome === "refused") showToast(ans.message ?? "Not now");
        },
        () => {},
      );
    };

    const command = (id: CommandId): void => {
      const k = kitNow();
      if (!k) return;
      const loot = last.frame?.game?.game.loot ?? [];
      const nearest = last.pos ? nearestInReach(loot, last.pos.x, last.pos.y, UI_REACH) : null;
      const action = commandAction(id, k, nearest);
      if (action) run(action, action.type === "melee");
    };

    api.current = { run, command, select };

    const doTap = (cx: number, cy: number, kind: "touch" | "mouse"): void => {
      const p = propsRef.current;
      if (p.view.spectate) {
        p.handle.follow("next");
        return;
      }
      if (kind !== "touch" || !enabled() || !renderer || !last.pos || !last.frame?.game) return;
      const rect = canvas.getBoundingClientRect();
      const x = cx - rect.left;
      const y = cy - rect.top;
      const reachPx = Math.max(32, renderer.camera.scale * 1.2);
      let best: Card | null = null;
      let bestD = reachPx;
      for (const l of last.frame.game.game.loot) {
        if (Math.hypot(l[2] - last.pos.x, l[3] - last.pos.y) > UI_REACH) continue;
        const s = renderer.worldToScreen(l[2], l[3]);
        const d = Math.hypot(s.x - x, s.y - y);
        if (d <= bestD) {
          bestD = d;
          best = cardOf(l);
        }
      }
      if (!best) {
        select(null);
        return;
      }
      if (selectedRef.current?.id === best.id) {
        select(null);
        return;
      }
      const action = tapCard(best);
      if (action) {
        select(null);
        run(action);
      } else select(best);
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
      },
      command,
      tap: doTap,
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
      let firedTick = -1;
      let firedSince = 0;
      let nextLocalShot = 0;
      let roundSeen = propsRef.current.view.round;

      const updateMarks = (frame: Frame, scene: Scene, on: boolean): void => {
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
            if (isSel) el.dataset.label = itemName(l[1]);
          }
        }
        for (let i = n; i < markEls.length; i++)
          (markEls[i] as HTMLDivElement).style.display = "none";
        if (sel && !selSeen) select(null);
        void scene;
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
          roundSeen = p.view.round;
          sent = null;
        }
        // A pick-up answered "accepted" can still lose the card to a lower seat in the same tick.
        if (!frame.restored) {
          for (const fe of frame.events) {
            if (fe.event.t === "claimLost" && fe.event.seat === p.view.seat) {
              showToast("Someone got it first");
            }
          }
        }
        const game = frame.game;
        const latest = frame.latest;
        // Nothing to show yet, or nothing new: the last picture stays on the canvas.
        if (!game) return;
        if (!latest) {
          // No snapshot (reload on the results screen): the round copy's last frame, all tokens.
          const sc = b.build(frame, {
            ownSeat: p.view.seat,
            viewSeat: null,
            names: namesRef.current,
            localAim: null,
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
          const i = f === null ? -1 : game.seats.indexOf(f);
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
            const s = r.worldToScreen(pos.x, pos.y);
            const dx = inp.pointer.x - s.x;
            const dy = inp.pointer.y - s.y;
            if (Math.hypot(dx, dy) > AIM_DEAD_PX) {
              aim = Math.atan2(dy, dx);
              inp.aimed = true;
            }
          } else if (inp.aimFixed !== null) {
            aim = inp.aimFixed;
            const prev = last.scene;
            if (inp.assist && prev?.viewer) aim = assistAim(aim, pos, prev.tokens, prev.viewer);
          }
        }
        inp.lastAim = aim;

        const scene = b.build(frame, {
          ownSeat,
          viewSeat,
          names: namesRef.current,
          localAim: on && inp.aimed ? aim : null,
        });
        last.scene = scene;

        // Controls.
        if (on) {
          const send = inp.aimed ? aim : ownKnown ? ownRow.aim : aim;
          // A press and release between two frames still fires once (the latch is read here).
          const firing = inp.fire || inp.fireLatch;
          inp.fireLatch = false;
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
              b.localShot(
                {
                  x: pos.x + Math.cos(aim) * RULES.muzzle,
                  y: pos.y + Math.sin(aim) * RULES.muzzle,
                  aim,
                },
                ownRow.gun,
                ownSeat,
                frame.now,
              );
            }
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

        // The HUD numbers, about 10 times a second.
        if (frame.now - hudAt >= HUD_MS) {
          hudAt = frame.now;
          const ok = ownSeat !== null && readRow(latest.snapshot, ownSeat, row);
          const next: HudStats = {
            hp: ok ? row.hp : hudPrev.hp,
            armour: ok ? row.armour : hudPrev.armour,
            mag: ok ? row.mag : null,
            ammo: ok ? row.ammo : null,
            reloading: ok ? row.reloading : false,
            alive: ok ? row.alive : true,
            gliding: ok ? row.gliding && row.alive : false,
            left: scene.alive,
          };
          if (!sameStats(hudPrev, next)) {
            hudPrev = next;
            setStats(next);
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
  }, [config.map, select, showToast]);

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
      } else if (card) showToast("That card does not go there");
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

  const nameOf = (id: PlayerId | null): string | null =>
    id === null ? null : (players.find((p) => p.id === id)?.name ?? null);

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
        {spectating && !ended && (
          <SpectateChip
            name={nameOf(view.spectate?.following ?? null)}
            onNext={() => props.handle.follow("next")}
          />
        )}
        <ConnectionNote overlay={view.overlay} />
        <ActionButtons
          touch={touch}
          gliding={stats.gliding && !spectating}
          reloading={stats.reloading}
          alive={stats.alive && !spectating && !ended && view.seat !== null}
          onReload={() => api.current?.run({ type: "reload" })}
          onMelee={() => api.current?.run({ type: "melee" }, true)}
          onHopOff={() => api.current?.run({ type: "hopOff" })}
        />
        <Toast text={toast} />
        <div className="bx-bottom" ref={bottomRef}>
          {!spectating && (
            <Inventory
              kit={kit}
              mag={stats.mag}
              ammo={stats.ammo}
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
          backToLobby={props.backToLobby}
          leave={props.leave}
        />
      )}
    </div>
  );
}
