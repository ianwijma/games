"use client";
/**
 * Mine or Die's screen (spec 1A, "Screen and controls"): a canvas for the world, down to just above
 * the hotbar; the hotbar, the inventory button and the sheet as plain buttons over it; one input
 * module that owns every touch on the world.
 *
 * Wiring: gestures and keys -> `handle.setControls` (held movement) and `handle.act` (one-off
 * actions; a refusal is shown as a short note). Each animation frame: `handle.frame()` -> the
 * players -> the renderer; names are DOM labels moved by transform. The sheet and the hotbar
 * re-render only when your inventory or queue changes.
 */
import { useHideChat } from "@games/react";
import type { RealtimeBoardProps } from "@games/realtime";
import { useCallback, useEffect, useRef, useState } from "react";
import { sharedSprites } from "./art/shared";
import {
  type Camera,
  clampZoom,
  follow,
  GLIDE_MS,
  GLIDE_STOP_MS,
  glide,
  screenToMove,
  type View,
  ZOOM_DEFAULT,
} from "./client/geometry";
import { bindGestures, createGestures, type GestureHost, STICK_RADIUS } from "./client/gestures";
import { keyMove, MOVE_KEYS, typing } from "./client/keys";
import { type Mine, mineChanged, mineOf, readMine, readPlayers } from "./client/model";
import { actionFor, pickAt } from "./client/pick";
import {
  addPopup,
  gainsOf,
  livePopups,
  PICKUP_WINDOW_MS,
  POPUP_LIFE_MS,
  type Popup,
} from "./client/pickup";
import { createRenderer } from "./client/render";
import {
  HOTBAR,
  INITIAL_UI,
  reconcile,
  type SheetTab,
  setOpen,
  setTab,
  slotTap,
  TIP_MS,
  type UiState,
} from "./client/slots";
import { Hotbar, InventoryButton, Note, Pickups, Sheet, SlotTip, useBlurOnOpen } from "./client/Ui";
import "./client/mine-or-die.css";
import { pitCentre } from "./gen";
import type { ItemId } from "./items";
import { seatColour } from "./palette";
import type { Action, Config, Controls, Event, Snapshot, State } from "./types";

export type BoardProps = RealtimeBoardProps<State, Controls, Action, Config, Snapshot, Event>;

/** How long a refusal stays on screen. */
const NOTE_MS = 2600;

const enabledOf = (p: BoardProps): boolean => p.view.inputEnabled && p.view.seat !== null;

export function Board(props: BoardProps) {
  const { view, players } = props;
  const propsRef = useRef(props);
  propsRef.current = props;

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const tagRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [ui, setUiState] = useState<UiState>(INITIAL_UI);
  const uiRef = useRef(ui);
  const setUi = useCallback((next: UiState) => {
    uiRef.current = next;
    setUiState(next);
  }, []);

  const [mine, setMineState] = useState<Mine | null>(() => mineOf(view.game, view.seat, undefined));
  const mineRef = useRef(mine);
  const setMine = useCallback((m: Mine | null) => {
    mineRef.current = m;
    setMineState(m);
  }, []);

  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNote = useCallback((text: string) => {
    setNote(text);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setNote(null), NOTE_MS);
  }, []);
  useEffect(
    () => () => {
      if (noteTimer.current) clearTimeout(noteTimer.current);
    },
    [],
  );

  // The name label of the item just tapped (hotbar or sheet); `stamp` restarts its fade.
  const [tip, setTip] = useState<{ index: number; stamp: number } | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTip = useCallback((index: number) => {
    setTip((cur) => ({ index, stamp: (cur?.stamp ?? 0) + 1 }));
    if (tipTimer.current) clearTimeout(tipTimer.current);
    tipTimer.current = setTimeout(() => setTip(null), TIP_MS);
  }, []);
  useEffect(
    () => () => {
      if (tipTimer.current) clearTimeout(tipTimer.current);
    },
    [],
  );

  // The "+2 Wood" popups of work, over your head. Render only; derived from your inventory (below).
  const [popups, setPopups] = useState<Popup[]>([]);
  const popTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popAnchorRef = useRef<HTMLDivElement>(null);
  const pickup = useCallback((gains: { item: ItemId; n: number }[], now: number) => {
    setPopups((cur) => gains.reduce((list, g) => addPopup(list, g, now), cur));
    if (popTimer.current) clearTimeout(popTimer.current);
    popTimer.current = setTimeout(
      () => setPopups((cur) => livePopups(cur, performance.now())),
      POPUP_LIFE_MS + 80,
    );
  }, []);
  useEffect(
    () => () => {
      if (popTimer.current) clearTimeout(popTimer.current);
    },
    [],
  );

  /** Sends a one-off action; a refusal comes back as a note. */
  const run = useCallback(
    (action: Action) => {
      const p = propsRef.current;
      if (!enabledOf(p)) return;
      p.handle.act(action).then(
        (ans) => {
          if (ans.outcome === "refused") showNote(ans.message ?? "Not now.");
        },
        () => {},
      );
    },
    [showNote],
  );

  const tapSlot = useCallback(
    (i: number) => {
      const inv = mineRef.current?.inv ?? [];
      const r = slotTap(uiRef.current, i, inv);
      if (r.ui !== uiRef.current) setUi(r.ui);
      if (r.send) run(r.send);
      // The tap does what it did; the label only names what is in the slot (not after a move).
      else if (inv[i]) showTip(i);
    },
    [run, setUi, showTip],
  );
  const toggle = useCallback(() => setUi(setOpen(uiRef.current, !uiRef.current.open)), [setUi]);
  const close = useCallback(() => {
    if (uiRef.current.open) setUi(setOpen(uiRef.current, false));
  }, [setUi]);
  const onTab = useCallback((t: SheetTab) => setUi(setTab(uiRef.current, t)), [setUi]);
  const onCraft = useCallback(
    (recipe: string, n: number) => run({ type: "craft", recipe, n }),
    [run],
  );
  const onCancelGroup = useCallback(
    (group: number, recipe: string, all: boolean) =>
      run({ type: "cancelCraft", group, recipe, all }),
    [run],
  );
  const onCancelAll = useCallback(() => run({ type: "cancelCraft" }), [run]);

  // While a round is on screen the page itself never scrolls or rubber-bands (iOS).
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("mod-noscroll");
    return () => html.classList.remove("mod-noscroll");
  }, []);

  // The effect below lives for the board's whole life and calls these through a ref.
  const api = useRef({ run, tapSlot, toggle, close, showNote, setMine, setUi, pickup });
  api.current = { run, tapSlot, toggle, close, showNote, setMine, setUi, pickup };

  // A held or highlighted slot that has been emptied is let go.
  useEffect(() => {
    if (!mine) return;
    const next = reconcile(uiRef.current, mine.inv);
    if (next !== uiRef.current) setUi(next);
  }, [mine, setUi]);

  // The chat button sits where the open sheet goes: hide the shell's chat while it is open (d168).
  // Only while the sheet really renders (it needs your inventory).
  const sheetShown = ui.open && mine !== null;
  useHideChat(sheetShown);
  // Opening the sheet closes the on-screen keyboard.
  useBlurOnOpen(sheetShown);

  // The sheet hugs the bottom and rises by the height the keyboard hides (as the chat sheet does).
  useEffect(() => {
    const dock = dockRef.current;
    const viewport = typeof window === "undefined" ? undefined : window.visualViewport;
    if (!dock) return;
    if (!sheetShown || !viewport) {
      dock.style.setProperty("--mod-kb", "0px");
      return;
    }
    const place = () => {
      const hidden = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      dock.style.setProperty("--mod-kb", `${Math.round(hidden)}px`);
    };
    place();
    viewport.addEventListener("resize", place);
    viewport.addEventListener("scroll", place);
    return () => {
      viewport.removeEventListener("resize", place);
      viewport.removeEventListener("scroll", place);
      dock.style.setProperty("--mod-kb", "0px");
    };
  }, [sheetShown]);

  // The loop, the renderer and the input. Lives as long as the board.
  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const renderer = createRenderer(canvas, sharedSprites());
    const cam: Camera = { x: 0, y: 0, zoom: ZOOM_DEFAULT };
    let camReady = false;
    let size = renderer.resize();
    let lastView: View = { ...cam, w: size.w, h: size.h };
    let world: State | null = null;
    /** Where your figure is drawn: the predicted position, glided (see `glide`). */
    const drawn = { x: 0, y: 0 };
    let raf = 0;
    let lastAt = 0;
    let mineShown: Mine | null = mineRef.current;
    /** When your job last ran, on the animation clock: a gain counts as work only just after. */
    let lastWorkAt = Number.NEGATIVE_INFINITY;
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");

    // Held movement: keys win over the stick; only changes are sent.
    const keys = new Set<string>();
    const stick = { x: 0, y: 0 };
    let sent = { x: 0, y: 0 };
    /** The tile you last tapped to work: the renderer lights it while you work (it checks it). */
    let workTarget: { x: number; y: number } | null = null;
    const held = (): boolean => sent.x !== 0 || sent.y !== 0;
    const sendControls = (): void => {
      let m = { x: 0, y: 0 };
      if (enabledOf(propsRef.current)) {
        const k = keyMove(keys);
        m = k.x !== 0 || k.y !== 0 ? k : stick;
      }
      if (m.x === sent.x && m.y === sent.y) return;
      sent = { x: m.x, y: m.y };
      propsRef.current.handle.setControls({ x: m.x, y: m.y });
    };
    const neutral = (): void => {
      keys.clear();
      stick.x = 0;
      stick.y = 0;
      gestures.reset();
      sendControls();
    };

    const tapWorld = (px: number, py: number): void => {
      if (!world) return;
      const pick = pickAt(renderer.pickables(), lastView, px, py);
      const action = actionFor(world, pick);
      if (action?.type === "work") workTarget = { x: action.x, y: action.y };
      if (action) api.current.run(action);
    };

    const host: GestureHost = {
      stick(s) {
        const ring = ringRef.current;
        const knob = knobRef.current;
        if (ring && knob) {
          ring.hidden = s === null;
          if (s) {
            ring.style.transform = `translate(${s.ox - STICK_RADIUS}px, ${s.oy - STICK_RADIUS}px)`;
            const dx = s.px - s.ox;
            const dy = s.py - s.oy;
            const len = Math.hypot(dx, dy);
            const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1;
            knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
          }
        }
        const m = s ? screenToMove(s.x, s.y) : { x: 0, y: 0 };
        stick.x = m.x;
        stick.y = m.y;
        sendControls();
      },
      tap(x, y) {
        const box = canvas.getBoundingClientRect();
        tapWorld(x - box.left, y - box.top);
      },
      pinch(factor) {
        cam.zoom = clampZoom(cam.zoom * factor);
      },
    };
    const gestures = createGestures(host);
    const unbind = bindGestures(root, gestures);

    const onWheel = (e: WheelEvent): void => {
      if (e.target instanceof Element && e.target.closest("[data-control]")) return;
      e.preventDefault();
      cam.zoom = clampZoom(cam.zoom * Math.exp(-e.deltaY * 0.0015));
    };
    root.addEventListener("wheel", onWheel, { passive: false });

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (MOVE_KEYS.has(e.code)) {
        e.preventDefault();
        keys.add(e.code);
        sendControls();
        return;
      }
      if (e.repeat) return;
      if (e.code === "KeyE") api.current.toggle();
      else if (e.code === "Escape") api.current.close();
      else if (/^Digit[1-5]$/.test(e.code)) api.current.tapSlot(Number(e.code.slice(5)) - 1);
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      if (keys.delete(e.code)) sendControls();
    };
    const onVisibility = (): void => {
      if (document.visibilityState === "hidden") neutral();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", neutral);
    document.addEventListener("visibilitychange", onVisibility);

    const refit = (): void => {
      size = renderer.resize();
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refit);
    observer?.observe(canvas);
    window.addEventListener("resize", refit);

    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop);
      const p = propsRef.current;
      const frame = p.handle.frame();
      const dt = lastAt === 0 ? 16 : Math.min(100, now - lastAt);
      lastAt = now;
      if (frame.restored) {
        // A new round or a restored game: the camera jumps, and the runtime forgot what we held.
        camReady = false;
        sent = { x: 0, y: 0 };
        sendControls();
      }
      const game = frame.game;
      if (!game) return;
      world = game.game;
      const seat = p.view.seat;
      const myId = seat === null ? undefined : game.seats[seat];
      for (const fe of frame.events) {
        if (fe.event.t === "note" && fe.event.p === myId) api.current.showNote(fe.event.text);
      }
      if (!enabledOf(p) && (sent.x !== 0 || sent.y !== 0)) sendControls();

      const scene = readPlayers(frame, seat);
      const mine = scene.find((s) => s.seat === seat);
      if (mine) mine.target = workTarget;
      if (mine && mine.job > 0) lastWorkAt = now;
      const centre = pitCentre(game.game.settings.side) + 0.5;
      if (mine) {
        // Your figure is drawn at a glided position, and the camera sits on it (see `glide`).
        if (camReady) glide(drawn, mine, dt, held() ? GLIDE_MS : GLIDE_STOP_MS);
        else {
          drawn.x = mine.x;
          drawn.y = mine.y;
        }
        mine.x = drawn.x;
        mine.y = drawn.y;
      }
      const target = mine ?? scene[0] ?? { x: centre, y: centre };
      if (!camReady) {
        cam.x = target.x;
        cam.y = target.y;
        camReady = true;
      } else if (mine) {
        cam.x = target.x;
        cam.y = target.y;
      } else {
        follow(cam, target, dt, { reducedMotion: motion?.matches === true });
      }
      lastView = { x: cam.x, y: cam.y, zoom: cam.zoom, w: size.w, h: size.h };
      const out = renderer.draw(game.game, lastView, scene);
      for (const l of out.labels) {
        const el = tagRefs.current[l.seat];
        if (!el) continue;
        el.style.display = l.visible ? "" : "none";
        el.style.transform = `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px) translate(-50%, -100%)`;
        // The pick-up popups ride above your own name.
        if (l.seat === seat && popAnchorRef.current) {
          const pops = popAnchorRef.current;
          pops.style.display = l.visible ? "" : "none";
          pops.style.transform = `translate(${l.x.toFixed(1)}px, ${(l.y - 28).toFixed(1)}px)`;
        }
      }

      if (mineChanged(frame, seat, mineShown)) {
        const next = readMine(frame, seat);
        // A gain is work's when a job ran just now and the craft queue did not change with it (a
        // craft's output and a cancel's refund both change the queue). A restored game shows nothing.
        if (
          !frame.restored &&
          mineShown &&
          next &&
          next.craftRef === mineShown.craftRef &&
          now - lastWorkAt <= PICKUP_WINDOW_MS
        ) {
          const gains = gainsOf(mineShown.inv, next.inv);
          if (gains.length > 0) api.current.pickup(gains, now);
        }
        mineShown = next;
        api.current.setMine(mineShown);
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      unbind();
      root.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", neutral);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", refit);
      observer?.disconnect();
    };
  }, []);

  const seats = view.game?.seats ?? [];
  const nameOf = (id: string): string => players.find((p) => p.id === id)?.name ?? id;

  return (
    <div
      ref={rootRef}
      className="mod"
      role="application"
      aria-label="Mine or Die"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="mod-world">
        <canvas ref={canvasRef} className="mod-canvas" role="img" aria-label="The world" />
        <div className="mod-vignette" aria-hidden="true" />
        <div className="mod-tags">
          {seats.map((id, seat) => (
            <div
              key={id}
              ref={(el) => {
                tagRefs.current[seat] = el;
              }}
              className="mod-tag"
              data-seat={seat}
              style={{ color: seatColour(seat) }}
            >
              {nameOf(id)}
            </div>
          ))}
          <Pickups popups={popups} anchorRef={popAnchorRef} />
        </div>
      </div>
      <div ref={ringRef} className="mod-stick" hidden aria-hidden="true">
        <div ref={knobRef} className="mod-knob" />
      </div>
      <div ref={dockRef} className="mod-dock">
        <Note text={note} />
        <div className="mod-btnrow">
          <InventoryButton open={ui.open} onToggle={toggle} />
        </div>
        {sheetShown && mine && (
          <Sheet
            mine={mine}
            ui={ui}
            onSlot={tapSlot}
            onTab={onTab}
            onCraft={onCraft}
            onCancelGroup={onCancelGroup}
            onCancelAll={onCancelAll}
          />
        )}
      </div>
      <Hotbar inv={mine?.inv ?? []} ui={ui} onTap={tapSlot} />
      {tip && mine && (tip.index < HOTBAR || (sheetShown && ui.tab === "items")) && (
        <SlotTip index={tip.index} slot={mine.inv[tip.index] ?? null} stamp={tip.stamp} />
      )}
    </div>
  );
}
