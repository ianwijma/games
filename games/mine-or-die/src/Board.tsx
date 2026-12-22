"use client";
/**
 * Mine or Die's screen (spec 1A and 1B, "Screens and controls"): a canvas for the world, down to just
 * above the hotbar; the HUD, the hotbar, the inventory button, the sheets and the build buttons as
 * plain controls over it; one input module that owns every touch on the world.
 *
 * Wiring: gestures and keys -> `handle.setControls` (held movement) and `handle.act` (one-off
 * actions; a refusal is shown as a short note). Each animation frame: `handle.frame()` -> the
 * players, the buildings' pictures and the ghost -> the renderer; names are DOM labels moved by
 * transform. The sheets, the hotbar and the HUD re-render only when what they show changes.
 *
 * While the day is not on (phase "shift" or "over") the day-end screen covers the board and the
 * controls are neutral; when the round has ended the shell's game-over slip takes its place.
 */
import { GameOver, useHideChat, useTestTools } from "@games/react";
import type { RealtimeBoardProps } from "@games/realtime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sharedSprites } from "./art/shared";
import { botName, botsOf } from "./bots";
import { BeltSim, STEP_MS } from "./client/beltsim";
import {
  type BuildState,
  buildCount,
  buildingKind,
  carried,
  chosenOre,
  dragGhost,
  dropGhost,
  follow as followGhost,
  type GhostTile,
  ghostTiles,
  grabGhost,
  holdKind,
  IDLE,
  moveTo,
  oreOptions,
  overBelt,
  pickOre,
  placeProblem,
  planSlots,
  turn,
  unpin,
} from "./client/builder";
import { caretsOf, ghostCarets } from "./client/carets";
import { type ArmClock, armClock } from "./client/clock";
import { DayEnd } from "./client/dayend";
import { formatMoney, groupDigits } from "./client/format";
import { GoOnSlip } from "./client/GoOn";
import {
  type Camera,
  clampZoom,
  diamondAt,
  follow,
  GLIDE_MS,
  GLIDE_STOP_MS,
  glide,
  screenToMove,
  type View,
  ZOOM_DEFAULT,
  ZOOM_MIN,
} from "./client/geometry";
import {
  bindGestures,
  createGestures,
  type GestureHost,
  knobOffset,
  STICK_RADIUS,
} from "./client/gestures";
import {
  BuildBar,
  Hud,
  type HudState,
  Menu,
  type OptionsAnchor,
  OptionsMenu,
  PriceSlip,
} from "./client/Hud";
import { JoinBanner, type JoinControls } from "./client/Join";
import { keyMove, MOVE_KEYS, typing } from "./client/keys";
import { type Mine, mineChanged, mineOf, readMine, readPlayers } from "./client/model";
import { PlayersSheet } from "./client/Players";
import { perfStats } from "./client/perfstats";
import { actionFor, pickAt } from "./client/pick";
import { addSeatGains, liveSeatPopups, POPUP_LIFE_MS, type SeatPopups } from "./client/pickup";
import { createRenderer, type Extras, type GhostDraw } from "./client/render";
import { type ArmPicture, type Pictures, pictureKey } from "./client/scene";
import {
  HOTBAR,
  INITIAL_UI,
  ITEM_NAMES,
  letGo,
  reconcile,
  type SheetTab,
  setOpen,
  setTab,
  slotDrop,
  slotTap,
  TIP_MS,
  type UiState,
} from "./client/slots";
import { tagLifts } from "./client/tags";
import {
  Hotbar,
  InventoryButton,
  Note,
  Pickups,
  Sheet,
  SlotTip,
  useBlurOnOpen,
  useSlotDrag,
} from "./client/Ui";
import { WorldSettings } from "./client/WorldSettings";
import { CONTENTS } from "./contents";
import { secondsLeft } from "./day";
import { footprint } from "./factory";
import type { AreaCache } from "./game";
import { pitCentre } from "./gen";
import type { ItemId } from "./items";
import { M } from "./messages";
import { playerColour, seatColour } from "./palette";
import { pictureHandle, pictureView } from "./picture.handle";
import { TUNING } from "./tuning";
import type {
  Action,
  Building,
  BuildingKind,
  Config,
  Controls,
  Event,
  Head,
  MineStatus,
  Rot,
  Snapshot,
  State,
} from "./types";
import { buildingAt, buildingOrigin, isPit, locate, oresUnder } from "./world";
import "./client/mine-or-die.css";

/**
 * What the board draws from while the area cache does not carry the world's parts (2C step A): the
 * head as the game keeps it, turned into the legacy full picture (`pictureOf`) by `Board` below.
 */
export type BoardProps = RealtimeBoardProps<State, Controls, Action, Config, Snapshot, Event>;

/** How long a refusal stays on screen. */
const NOTE_MS = 2600;
/** How long the price slip stays at a day's start (Defaults). */
const SLIP_MS = 5000;

/** Stands in for the price list before the round's state is known. */
const NO_PRICES: State["prices"] = {};

const enabledOf = (p: BoardProps): boolean => p.view.inputEnabled && p.view.seat !== null;

/** What the build buttons show; the loop updates it only when it changes. */
interface BuildUi {
  kind: BuildingKind | null;
  count: number;
  /** Belts of the line that turn a belt already there (d219). */
  turns: number;
  canTurn: boolean;
  canConfirm: boolean;
  /** A mine ghost over several ore kinds: the kinds with their tile counts, and the one it takes. */
  ores: readonly { item: ItemId; n: number }[];
  ore: ItemId | null;
}
const NO_BUILD: BuildUi = {
  kind: null,
  count: 0,
  turns: 0,
  canTurn: false,
  canConfirm: false,
  ores: [],
  ore: null,
};

/** The building whose options menu is open, and where it opened. */
interface Options {
  x: number;
  y: number;
  kind: BuildingKind;
  at: OptionsAnchor;
}

const sameOres = (a: BuildUi["ores"], b: BuildUi["ores"]): boolean =>
  a.length === b.length && a.every((o, i) => o.item === b[i]?.item && o.n === b[i]?.n);

const hudOf = (state: State, me: string | undefined): HudState => ({
  money: state.money,
  earned: state.earned,
  quota: state.quota,
  day: state.day,
  left: secondsLeft(state),
  votes: state.votes.length,
  voters: state.voters,
  voted: me !== undefined && state.votes.includes(me),
});

const sameHud = (a: HudState, b: HudState): boolean =>
  a.money === b.money &&
  a.earned === b.earned &&
  a.quota === b.quota &&
  a.day === b.day &&
  a.left === b.left &&
  a.votes === b.votes &&
  a.voters === b.voters &&
  a.voted === b.voted;

function BoardCore(props: BoardProps) {
  const { view, players } = props;
  const propsRef = useRef(props);
  propsRef.current = props;
  // Test tools (null in a release): the next world tap may belong to a tile tool, and the page
  // toggles (zoom out, chunk grid) are read each frame. The loop below reads it through a ref.
  const testTools = useTestTools();
  const toolsRef = useRef(testTools);
  toolsRef.current = testTools;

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

  // The "+2 Wood" popups of work, over every player's head, one stack per seat. Render only; they
  // come from the host's `gain` events (below).
  const [popups, setPopups] = useState<SeatPopups>([]);
  // One cleanup per gain: a single shared timer was restarted by every gain of every player, so in a
  // busy room it never fired and expired popups stayed in the DOM.
  const popTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const popAnchors = useRef<(HTMLDivElement | null)[]>([]);
  const pickup = useCallback((seat: number, gains: { item: ItemId; n: number }[], now: number) => {
    setPopups((cur) => addSeatGains(cur, seat, gains, now));
    const timers = popTimers.current;
    const timer = setTimeout(() => {
      timers.delete(timer);
      setPopups((cur) => liveSeatPopups(cur, performance.now()));
    }, POPUP_LIFE_MS + 80);
    timers.add(timer);
  }, []);
  useEffect(
    () => () => {
      for (const timer of popTimers.current) clearTimeout(timer);
      popTimers.current.clear();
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

  /**
   * An owner action whose verdict the screen waits for (a pick, then the let-in; an assign): the
   * refusal text, or null once the rules accepted it.
   */
  const ask = useCallback(async (action: Action): Promise<string | null> => {
    try {
      const ans = await propsRef.current.handle.act(action);
      return ans.outcome === "refused" ? (ans.message ?? "Not now.") : null;
    } catch {
      return "Not now.";
    }
  }, []);

  // --- the HUD, the menu, the price slip ---------------------------------------------------------

  const state = view.game?.game ?? null;
  const phase = state?.phase ?? "day";
  const [hud, setHudState] = useState<HudState | null>(() =>
    state ? hudOf(state, view.seat === null ? undefined : view.game?.seats[view.seat]) : null,
  );
  const hudRef = useRef(hud);
  const setHud = useCallback((next: HudState) => {
    hudRef.current = next;
    setHudState(next);
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [slip, setSlip] = useState(false);
  const lastDay = useRef<number | null>(null);

  // Each day's start shows the price slip for 5 s; a reload in the middle of a day shows nothing.
  const day = hud?.day;
  const left = hud?.left;
  const dayMinutes = state?.settings.dayMinutes;
  useEffect(() => {
    if (day === undefined || left === undefined || dayMinutes === undefined) return;
    if (phase !== "day" || lastDay.current === day) return;
    const first = lastDay.current === null;
    lastDay.current = day;
    if (first && dayMinutes * 60 - left >= SLIP_MS / 1000) return;
    setSlip(true);
  }, [day, left, dayMinutes, phase]);
  useEffect(() => {
    if (!slip) return;
    const timer = setTimeout(() => setSlip(false), SLIP_MS);
    return () => clearTimeout(timer);
  }, [slip]);

  // --- building ---------------------------------------------------------------------------------

  const buildRef = useRef<BuildState>(IDLE);
  const ghostRef = useRef<{
    tiles: GhostTile[];
    problem(kind: BuildingKind, x: number, y: number, rot: Rot): string | null;
    /** The ore a mine ghost will take. */
    ore: ItemId | null;
  } | null>(null);
  /** Belts of a laid line the host has not accepted yet, drawn as pending ghosts. */
  const pendingRef = useRef<GhostDraw[]>([]);
  const layingRef = useRef(false);
  const [buildUi, setBuildUi] = useState<BuildUi>(NO_BUILD);
  /** How many belts of the line are still waiting for a verdict (0 when none is being laid). */
  const [laying, setLaying] = useState(0);
  const [options, setOptions] = useState<Options | null>(null);
  /** The open options menu, for the render loop: its building shows its in and out carets. */
  const optionsRef = useRef<Options | null>(null);
  optionsRef.current = options;

  /**
   * Confirm: one `place` per green tile in line order, each sent after the verdict of the one before
   * (spec "Laying belts" 4 and 5). The slots are planned now from the inventory as it is now. A
   * refusal stops the rest and shows its reason.
   */
  const confirmBuild = useCallback(async () => {
    if (layingRef.current) return;
    const first = propsRef.current;
    const bs = buildRef.current;
    const g = ghostRef.current;
    const kind = bs.kind;
    if (!enabledOf(first) || !kind || !g || g.tiles.length === 0) return;
    const tiles = g.tiles.filter((t) => t.ok);
    if (tiles.length === 0) {
      const t = g.tiles[0] as GhostTile;
      showNote(g.problem(kind, t.x, t.y, t.rot) ?? M.cannotBuildThere);
      return;
    }
    // A belt over a belt of the same way has nothing to do; one over another way turns it and
    // uses no belt from the inventory (d219). Only the empty tiles are paid for.
    const work = tiles.filter((t) => t.over !== "same");
    if (work.length === 0) return;
    const inv = mineRef.current?.inv ?? [];
    const fresh = work.filter((t) => t.over === null).length;
    const slots = planSlots(inv, kind, uiRef.current.held, fresh);
    if (fresh > 0 && slots.length === 0) {
      showNote(M.nothingInSlot);
      return;
    }
    const plan: { t: GhostTile; slot: number }[] = [];
    let used = 0;
    for (const t of work) {
      if (t.over === "turn") plan.push({ t, slot: slots[0] ?? uiRef.current.held ?? 0 });
      else if (used < slots.length) plan.push({ t, slot: slots[used++] as number });
      else break;
    }
    const todo = plan.map((s) => s.t);
    layingRef.current = true;
    setLaying(todo.length);
    pendingRef.current = todo.map((t) => ({ kind, ...t, ok: null }));
    try {
      for (let i = 0; i < todo.length; i++) {
        const t = todo[i] as GhostTile;
        const ans = await propsRef.current.handle.act({
          type: "place",
          slot: (plan[i] as { slot: number }).slot,
          item: kind,
          x: t.x,
          y: t.y,
          rot: t.rot,
          // A mine names the ore it was shown with, so the host builds what the ghost said.
          ...(kind === "mine" && g.ore ? { ore: g.ore } : {}),
        });
        pendingRef.current = pendingRef.current.slice(1);
        setLaying(pendingRef.current.length);
        if (ans.outcome === "refused") {
          showNote(ans.message ?? "Not now.");
          break;
        }
        if (ans.outcome !== "accepted") break;
      }
    } catch {
      // The session closed under it: there is nothing more to place.
    } finally {
      pendingRef.current = [];
      layingRef.current = false;
      buildRef.current = unpin(dropGhost(buildRef.current));
      setLaying(0);
    }
  }, [showNote]);

  const turnBuild = useCallback(() => {
    buildRef.current = turn(buildRef.current);
  }, []);

  /** The player picked an ore for the mine ghost: the ghost wears it and the place names it. */
  const pickBuildOre = useCallback((ore: ItemId) => {
    buildRef.current = pickOre(buildRef.current, ore);
  }, []);

  const picsRef = useRef<{
    belts: BeltSim;
    mines: Map<string, MineStatus>;
    ores: Map<string, ItemId>;
    chests: Map<string, boolean>;
    arms: Map<string, ArmPicture>;
  }>({
    belts: new BeltSim(),
    mines: new Map(),
    ores: new Map(),
    chests: new Map(),
    arms: new Map(),
  });

  /**
   * A hold on a building (or a right-click) opens its options menu near the point held: Grab all
   * items, a mine's ore, Remove. `x`, `y` are client coordinates.
   */
  const openOptions = useCallback((b: Building, x: number, y: number) => {
    const p = propsRef.current;
    const world = p.view.game?.game;
    const box = rootRef.current?.getBoundingClientRect();
    if (!world || !box || !enabledOf(p) || world.phase !== "day") return;
    setOptions({
      x: b.x,
      y: b.y,
      kind: b.kind,
      at: { x: x - box.left, y: y - box.top, w: box.width, h: box.height },
    });
  }, []);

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
  // A drag from one slot to another: the same `move` as tap-then-tap.
  const dropSlot = useCallback(
    (from: number, to: number | null) => {
      const r = slotDrop(uiRef.current, from, to, mineRef.current?.inv ?? []);
      if (r.ui !== uiRef.current) setUi(r.ui);
      if (r.send) run(r.send);
    },
    [run, setUi],
  );
  const toggle = useCallback(() => setUi(setOpen(uiRef.current, !uiRef.current.open)), [setUi]);
  const close = useCallback(() => {
    if (uiRef.current.open) setUi(setOpen(uiRef.current, false));
  }, [setUi]);
  const drag = useSlotDrag(dropSlot);
  // Escape lets go of one thing per press: a menu, dialog, options menu or the chat first (each
  // closes itself on the same key, so this stays out of the way), then the sheet, then the held item.
  const overlayRef = useRef(false);
  const pressEscape = useCallback(() => {
    if (overlayRef.current || document.querySelector(".chat.sheet")) return;
    if (uiRef.current.open) setUi(setOpen(uiRef.current, false));
    else setUi(letGo(uiRef.current));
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
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  // The world settings dialog (owner): opening it closes the menu; a day end closes it too.
  const [worldOpen, setWorldOpen] = useState(false);
  const openWorld = useCallback(() => {
    setMenuOpen(false);
    setWorldOpen(true);
  }, []);
  const closeWorld = useCallback(() => setWorldOpen(false), []);
  // The players sheet (owner), the same way.
  const [playersOpen, setPlayersOpen] = useState(false);
  const openPlayers = useCallback(() => {
    setMenuOpen(false);
    setPlayersOpen(true);
  }, []);
  const closePlayers = useCallback(() => setPlayersOpen(false), []);
  useEffect(() => {
    if (phase !== "day") {
      setWorldOpen(false);
      setPlayersOpen(false);
      setOptions(null);
    }
  }, [phase]);
  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), []);
  const closeOptions = useCallback(() => setOptions(null), []);
  const closeSlip = useCallback(() => setSlip(false), []);

  // While a round is on screen the page itself never scrolls or rubber-bands (iOS).
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("mod-noscroll");
    return () => html.classList.remove("mod-noscroll");
  }, []);

  // The effect below lives for the board's whole life and calls these through a ref.
  const api = useRef({
    run,
    tapSlot,
    pressEscape,
    toggle,
    close,
    showNote,
    setMine,
    setUi,
    pickup,
    setHud,
    setBuildUi,
    confirmBuild,
    turnBuild,
    openOptions,
  });
  api.current = {
    run,
    tapSlot,
    pressEscape,
    toggle,
    close,
    showNote,
    setMine,
    setUi,
    pickup,
    setHud,
    setBuildUi,
    confirmBuild,
    turnBuild,
    openOptions,
  };

  // A held or highlighted slot that has been emptied is let go.
  useEffect(() => {
    if (!mine) return;
    const next = reconcile(uiRef.current, mine.inv);
    if (next !== uiRef.current) setUi(next);
  }, [mine, setUi]);

  // The chat button sits where the open sheet goes: hide the shell's chat while it is open (d168).
  // Only while the sheet really renders (it needs your inventory). The menu hides it the same way.
  const sheetShown = ui.open && mine !== null;
  overlayRef.current = menuOpen || worldOpen || playersOpen || options !== null;
  // Between days the day-end sequence owns the screen (its report mounts the chat inline): the
  // floating button would sit over the player list. The options menu can open anywhere.
  useHideChat(
    sheetShown || menuOpen || worldOpen || playersOpen || phase !== "day" || options !== null,
  );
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
    const renderer = createRenderer(canvas, sharedSprites);
    const cam: Camera = { x: 0, y: 0, zoom: ZOOM_DEFAULT };
    let camReady = false;
    let size = renderer.resize();
    let lastView: View = { ...cam, w: size.w, h: size.h };
    let world: State | null = null;
    /** The day is on: nothing is sent and no building is held while it is not. */
    let dayOn = true;
    /** Where your figure is drawn: the predicted position, glided (see `glide`). */
    const drawn = { x: 0, y: 0 };
    let raf = 0;
    let lastAt = 0;
    let mineShown: Mine | null = mineRef.current;
    /** Whether each seat's head was on screen in the last drawn frame (no popup for those off screen). */
    const onScreen: boolean[] = [];
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const pics = picsRef.current;
    const pictures: Pictures = pics;

    // Held movement: keys win over the stick; only changes are sent.
    const keys = new Set<string>();
    const stick = { x: 0, y: 0 };
    let sent = { x: 0, y: 0 };
    /** Shift is held: the keys run instead of walk. */
    let run = false;
    /** The tile you last tapped to work: the renderer lights it while you work (it checks it). */
    let workTarget: { x: number; y: number } | null = null;
    const held = (): boolean => sent.x !== 0 || sent.y !== 0;
    const sendControls = (): void => {
      let m = { x: 0, y: 0 };
      if (enabledOf(propsRef.current) && dayOn) {
        const k = keyMove(keys, run);
        m = k.x !== 0 || k.y !== 0 ? k : stick;
      }
      if (m.x === sent.x && m.y === sent.y) return;
      sent = { x: m.x, y: m.y };
      propsRef.current.handle.setControls({ x: m.x, y: m.y });
    };
    const neutral = (): void => {
      keys.clear();
      run = false;
      stick.x = 0;
      stick.y = 0;
      gestures.reset();
      sendControls();
    };

    /** The point under a client position, in the world view's px. */
    const local = (cx: number, cy: number): { x: number; y: number } => {
      const box = canvas.getBoundingClientRect();
      return { x: cx - box.left, y: cy - box.top };
    };
    const tileUnder = (cx: number, cy: number): { x: number; y: number } => {
      const at = local(cx, cy);
      return diamondAt(lastView, at.x, at.y);
    };
    /** The building a client point is on: a mine's picture, or the tile's belt. */
    const buildingUnder = (cx: number, cy: number): Building | undefined => {
      if (!world) return undefined;
      const at = local(cx, cy);
      const pick = pickAt(renderer.pickables(), lastView, at.x, at.y);
      if (pick.what === "mine") return buildingOrigin(world, pick.tx, pick.ty);
      return buildingAt(world, pick.tx, pick.ty);
    };
    /** The tiles the ghost covers now (its line, or its footprint). */
    const ghostFootprint = (): { x: number; y: number }[] => {
      const bs = buildRef.current;
      if (!bs.kind) return [];
      return bs.path ?? footprint(bs.kind, bs.origin.x, bs.origin.y, bs.rot);
    };

    /** The lowest zoom: lower with the "Zoom out further" cheat on. */
    const minZoom = (): number => (toolsRef.current?.flag("zoom") ? TUNING.cheatZoomMin : ZOOM_MIN);

    const tapWorld = (cx: number, cy: number, mouse: boolean): void => {
      if (!world) return;
      // A tile tool (teleport) waiting for a tap takes it instead of the normal action.
      const tools = toolsRef.current;
      if (tools?.tile) {
        const t = tileUnder(cx, cy);
        tools.tapTile(t.x, t.y);
        return;
      }
      if (!dayOn) return;
      const at = local(cx, cy);
      const pick = pickAt(renderer.pickables(), lastView, at.x, at.y);
      // The pit takes what is held (a stack, or a building thrown away).
      if (pick.what === "pit" || (pick.what === "ground" && isPit(world, pick.tx, pick.ty))) {
        const slot = uiRef.current.open ? null : uiRef.current.held;
        const inv = mineRef.current?.inv ?? [];
        if (slot !== null && inv[slot]) api.current.run({ type: "sell", slot });
        return;
      }
      const bs = buildRef.current;
      if (bs.kind) {
        // A building is held: a tap puts the ghost there; a mouse click places it.
        const t = tileUnder(cx, cy);
        buildRef.current = moveTo(bs, t);
        if (mouse) void api.current.confirmBuild();
        return;
      }
      const action = actionFor(world, pick);
      if (action?.type === "work") workTarget = { x: action.x, y: action.y };
      if (action) api.current.run(action);
    };

    let ghostMoved = false;
    const host: GestureHost = {
      stick(s) {
        const ring = ringRef.current;
        const knob = knobRef.current;
        if (ring && knob) {
          ring.hidden = s === null;
          if (s) {
            ring.style.transform = `translate(${s.ox - STICK_RADIUS}px, ${s.oy - STICK_RADIUS}px)`;
            const k = knobOffset(s);
            knob.style.transform = `translate(${k.x}px, ${k.y}px)`;
          }
        }
        const m = s ? screenToMove(s.x, s.y) : { x: 0, y: 0 };
        stick.x = m.x;
        stick.y = m.y;
        // Walking takes the ghost back to the front of you.
        if (s) buildRef.current = unpin(buildRef.current);
        sendControls();
      },
      tap(x, y, mouse) {
        tapWorld(x, y, mouse === true);
      },
      pinch(factor) {
        cam.zoom = clampZoom(cam.zoom * factor, minZoom());
      },
      ghost(phase, x, y, mouse) {
        const bs = buildRef.current;
        const kind = bs.kind;
        if (!kind) return;
        const t = tileUnder(x, y);
        if (phase === "start") {
          ghostMoved = false;
          buildRef.current = grabGhost(bs, t, mouse);
        } else if (phase === "move") {
          const inv = mineRef.current?.inv ?? [];
          const next = dragGhost(
            bs,
            t,
            Math.max(1, carried(inv, kind)),
            // Belts already on the line are turned, not paid for.
            (tile) => world !== null && overBelt(world, "belt", tile.x, tile.y, 0) !== null,
          );
          if (next.origin !== bs.origin || next.path !== bs.path) ghostMoved = true;
          buildRef.current = next;
        } else {
          buildRef.current = dropGhost(bs);
          // A mouse drag lays what it drew; a click is a tap, which places.
          if (mouse && ghostMoved) void api.current.confirmBuild();
          ghostMoved = false;
        }
      },
      hold(x, y) {
        const b = buildingUnder(x, y);
        if (b) api.current.openOptions(b, x, y);
      },
      hover(x, y) {
        const bs = buildRef.current;
        if (bs.kind && !bs.grab) buildRef.current = moveTo(bs, tileUnder(x, y));
      },
    };
    const gestures = createGestures(host);
    const unbind = bindGestures(root, gestures, canvas, {
      ghost(x, y, mouse) {
        const bs = buildRef.current;
        if (!bs.kind || !dayOn || !enabledOf(propsRef.current)) return false;
        // A mouse always drags or clicks the ghost; a finger must start on it (or just beside it).
        if (mouse) return true;
        const t = tileUnder(x, y);
        return ghostFootprint().some((g) => Math.abs(g.x - t.x) <= 1 && Math.abs(g.y - t.y) <= 1);
      },
      building(x, y) {
        return dayOn && enabledOf(propsRef.current) && buildingUnder(x, y) !== undefined;
      },
    });

    const onWheel = (e: WheelEvent): void => {
      if (e.target instanceof Element && e.target.closest("[data-control]")) return;
      e.preventDefault();
      cam.zoom = clampZoom(cam.zoom * Math.exp(-e.deltaY * 0.0015), minZoom());
    };
    root.addEventListener("wheel", onWheel, { passive: false });

    // Right-click opens the building's options menu (desktop), as a hold does.
    const onContext = (e: MouseEvent): void => {
      if (e.target instanceof Element && e.target.closest("[data-control]")) return;
      const b = buildingUnder(e.clientX, e.clientY);
      if (b) api.current.openOptions(b, e.clientX, e.clientY);
    };
    root.addEventListener("contextmenu", onContext);

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.shiftKey !== run) {
        run = e.shiftKey;
        sendControls();
      }
      if (MOVE_KEYS.has(e.code)) {
        e.preventDefault();
        keys.add(e.code);
        sendControls();
        return;
      }
      if (e.repeat) return;
      if (e.code === "KeyE") api.current.toggle();
      else if (e.code === "KeyR") api.current.turnBuild();
      else if (e.code === "Escape") api.current.pressEscape();
      else if (/^Digit[1-5]$/.test(e.code)) api.current.tapSlot(Number(e.code.slice(5)) - 1);
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      const shift = e.shiftKey !== run;
      run = e.shiftKey;
      if (keys.delete(e.code) || shift) sendControls();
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

    let buildShown: BuildUi = NO_BUILD;
    let armClockNow: ArmClock | null = null;

    const loop = (now: number): void => {
      raf = requestAnimationFrame(loop);
      const p = propsRef.current;
      const simStart = performance.now();
      const frame = p.handle.frame();
      perfStats.simMs = performance.now() - simStart;
      const dt = lastAt === 0 ? 16 : Math.min(100, now - lastAt);
      lastAt = now;
      if (frame.restored) {
        // A new round or a restored game: the camera jumps, and the runtime forgot what we held.
        camReady = false;
        sent = { x: 0, y: 0 };
        pics.belts.reset();
        pics.mines.clear();
        pics.ores.clear();
        pics.chests.clear();
        pics.arms.clear();
        pendingRef.current = [];
        sendControls();
      }
      const game = frame.game;
      if (!game) return;
      world = game.game;
      dayOn = world.phase === "day";
      const seat = p.view.seat;
      const myId = seat === null ? undefined : game.seats[seat];
      for (const fe of frame.events) {
        const ev = fe.event;
        if (ev.t === "note" && ev.p === myId) api.current.showNote(ev.text);
        else if (ev.t === "gain" && !frame.restored) {
          // Every player's gain, yours too, so it is shown once; not for a head that is off screen.
          let at = game.seats.indexOf(ev.p);
          // A bot's gain: its row comes after the seats (cheats).
          if (at < 0) {
            const bot = botsOf(game.game).findIndex(([botId]) => botId === ev.p);
            if (bot >= 0) at = game.seats.length + bot;
          }
          if (at >= 0 && onScreen[at]) api.current.pickup(at, ev.items, now);
        }
      }
      if ((!enabledOf(p) || !dayOn) && (sent.x !== 0 || sent.y !== 0)) sendControls();

      // The HUD: the snapshot's money and clock, only when a number changes.
      const snap = frame.latest?.snapshot;
      const nextHud: HudState = snap
        ? {
            money: snap.money,
            earned: snap.earned,
            quota: snap.quota,
            day: snap.day,
            left: snap.left,
            votes: snap.votes,
            voters: snap.voters,
            voted: myId !== undefined && world.votes.includes(myId),
          }
        : hudOf(world, myId);
      const shownHud = hudRef.current;
      if (!shownHud || !sameHud(shownHud, nextHud)) api.current.setHud(nextHud);

      const scene = readPlayers(frame, seat);
      const me = scene.find((s) => s.seat === seat);
      if (me) me.target = workTarget;
      const centre = pitCentre(game.game.settings.side) + 0.5;
      if (me) {
        // Your figure is drawn at a glided position, and the camera sits on it (see `glide`).
        if (camReady) glide(drawn, me, dt, held() ? GLIDE_MS : GLIDE_STOP_MS);
        else {
          drawn.x = me.x;
          drawn.y = me.y;
        }
        me.x = drawn.x;
        me.y = drawn.y;
      }
      const target = me ?? scene[0] ?? { x: centre, y: centre };
      if (!camReady) {
        cam.x = target.x;
        cam.y = target.y;
        camReady = true;
      } else if (me) {
        cam.x = target.x;
        cam.y = target.y;
      } else {
        follow(cam, target, dt, { reducedMotion: motion?.matches === true });
      }
      cam.zoom = clampZoom(cam.zoom, minZoom()); // the cheat turned off: back inside the normal range
      lastView = { x: cam.x, y: cam.y, zoom: cam.zoom, w: size.w, h: size.h };

      // The ghost of the building in hand, and the belts of a line still waiting for a verdict.
      const inv = mineRef.current?.inv ?? [];
      const heldSlot = uiRef.current.open ? null : uiRef.current.held;
      const kind =
        dayOn && me && enabledOf(p)
          ? buildingKind(heldSlot === null ? undefined : inv[heldSlot]?.item)
          : null;
      let bs = holdKind(buildRef.current, kind);
      if (bs.kind && me) bs = followGhost(bs, me.x, me.y, me.face);
      buildRef.current = bs;
      const ghosts: GhostDraw[] = [];
      let tiles: GhostTile[] = [];
      let ores: BuildUi["ores"] = NO_BUILD.ores;
      let ore: ItemId | null = null;
      if (bs.kind && me) {
        const bodies = scene.map((s) => ({ x: s.x, y: s.y }));
        const problem = (k: BuildingKind, x: number, y: number, rot: Rot) =>
          placeProblem(game.game, k, x, y, me, bodies, rot);
        tiles = ghostTiles(bs, problem, (k, x, y, rot) => overBelt(game.game, k, x, y, rot));
        // A mine ghost wears the ore it will take; with several kinds under it the player picks.
        ore = chosenOre(game.game, bs);
        ores = oreOptions(game.game, bs);
        ghostRef.current = { tiles, problem, ore };
        const wears = ore ? { item: ore, name: ITEM_NAMES[ore] } : undefined;
        for (const t of tiles) ghosts.push({ kind: bs.kind, ...t, ore: wears });
      } else {
        ghostRef.current = null;
      }
      ghosts.push(...pendingRef.current);
      const okTiles = tiles.filter((t) => t.ok).length;
      const counts = buildCount(tiles);
      const nextBuild: BuildUi = {
        kind: bs.kind,
        // A belt line pays only for its empty tiles; the belts it turns are counted apart.
        count: bs.kind === "belt" ? counts.fresh : Math.max(1, okTiles),
        turns: counts.turned,
        canTurn: bs.kind !== null && bs.kind !== "chest" && bs.path === null,
        canConfirm: okTiles > 0,
        ores,
        ore,
      };
      if (
        nextBuild.kind !== buildShown.kind ||
        nextBuild.count !== buildShown.count ||
        nextBuild.turns !== buildShown.turns ||
        nextBuild.canTurn !== buildShown.canTurn ||
        nextBuild.canConfirm !== buildShown.canConfirm ||
        nextBuild.ore !== buildShown.ore ||
        !sameOres(nextBuild.ores, buildShown.ores)
      ) {
        buildShown = nextBuild;
        api.current.setBuildUi(nextBuild);
      }

      // The items glide on between the host's pictures, at the host's cheat time rate (0 stops them).
      pics.belts.advance(now, game.game, frame.latest?.snapshot.rate ?? 1);
      // Carets: on the ghost being placed, and on the building whose options menu is open.
      const opened = optionsRef.current;
      const openedB = opened && dayOn ? buildingAt(game.game, opened.x, opened.y) : undefined;
      const carets = ghostCarets(ghosts);
      if (openedB) carets.push(...caretsOf(openedB));
      // The host tick now, from the newest snapshot, for the arms' swings (a pause never runs ahead).
      const newest = frame.latest;
      if (newest) {
        armClockNow = armClock(
          armClockNow,
          newest.tick + Math.min(10, Math.max(0, (frame.now - newest.at) / STEP_MS)),
          newest.snapshot.rate ?? 1,
        );
      }
      const clock = newest ? (armClockNow ?? undefined) : undefined;
      const extras: Extras = {
        pictures,
        ghosts,
        carets,
        clock,
        colourOf: (id) => {
          const at = game.seats.indexOf(id);
          return at < 0 ? null : playerColour(game.game, at);
        },
        grid: toolsRef.current?.flag("overlay:grid") === true,
      };
      const drawStart = performance.now();
      const out = renderer.draw(game.game, lastView, scene, now, extras);
      perfStats.drawMs = performance.now() - drawStart;
      perfStats.zoom = cam.zoom;
      perfStats.viewW = size.w;
      perfStats.viewH = size.h;
      perfStats.players = scene.length;
      if (newest && newest.tick !== perfStats.tick) perfStats.snapshots++;
      perfStats.tick = newest ? newest.tick : 0;
      const lifts = tagLifts(out.labels);
      for (const l of out.labels) {
        const el = tagRefs.current[l.seat];
        if (!el) continue;
        const y = l.y - (lifts.get(l.seat) ?? 0);
        el.style.display = l.visible ? "" : "none";
        el.style.transform = `translate(${l.x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        // Each player's pick-up popups ride above that player's name.
        onScreen[l.seat] = l.visible;
        const pops = popAnchors.current[l.seat];
        if (pops) {
          pops.style.display = l.visible ? "" : "none";
          pops.style.transform = `translate(${l.x.toFixed(1)}px, ${(y - 16).toFixed(1)}px)`;
        }
      }

      if (mineChanged(frame, seat, mineShown)) {
        const next = readMine(frame, seat);
        mineShown = next;
        api.current.setMine(mineShown);
      }
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      unbind();
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("contextmenu", onContext);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", neutral);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", refit);
      observer?.disconnect();
    };
  }, []);

  const seats = view.game?.seats ?? [];
  const bots = view.game ? botsOf(view.game.game) : [];
  const nameOf = (id: string): string => players.find((p) => p.id === id)?.name ?? id;
  const colours = (id: string): string =>
    view.game ? playerColour(view.game.game, Math.max(0, seats.indexOf(id))) : seatColour(0);
  const me = view.seat === null ? undefined : seats[view.seat];
  const ended = props.phase === "ended";
  const dayOn = phase === "day";

  const buildShown = dayOn && !ui.open && buildUi.kind !== null;

  // The owner's let-in prompt (2B): the pick goes first, the let-in follows its verdict (d140).
  const joinControls: JoinControls | null =
    props.isOwner && props.joinActions
      ? {
          joiners: props.view.joiners ?? [],
          onLetIn: (id) => void propsRef.current.joinActions?.letIn(id),
          onRefuse: (id) => void propsRef.current.joinActions?.refuse(id),
          onPick: (id, character, device) => ask({ type: "pick", player: id, character, device }),
        }
      : null;

  // A mine's options: the ore it takes (the host's page knows it, a guest has the host's picture)
  // and the kinds still under it.
  let optionsOre: { current: ItemId; options: { item: ItemId; n: number }[] } | undefined;
  if (options?.kind === "mine" && state) {
    const at = locate(options.x, options.y);
    const current =
      state.chunks[at.key]?.mine?.[at.index]?.ore ??
      picsRef.current.ores.get(pictureKey(at.key, at.index));
    if (current) optionsOre = { current, options: oresUnder(state, options.x, options.y) };
  }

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
              style={{ color: view.game ? playerColour(view.game.game, seat) : seatColour(seat) }}
            >
              {nameOf(id)}
            </div>
          ))}
          {bots.map(([id], i) => (
            <div
              key={id}
              ref={(el) => {
                tagRefs.current[seats.length + i] = el;
              }}
              className="mod-tag"
              data-seat={seats.length + i}
              style={{ color: seatColour(seats.length + i) }}
            >
              {botName(id)}
            </div>
          ))}
          <Pickups
            popups={popups}
            seats={seats.length + bots.length}
            anchorRefs={popAnchors}
            colours={seats.map((_, seat) => (view.game ? playerColour(view.game.game, seat) : ""))}
          />
        </div>
      </div>
      <div ref={ringRef} className="mod-stick" hidden aria-hidden="true">
        <div ref={knobRef} className="mod-knob" />
      </div>
      {dayOn && hud && <Hud hud={hud} menuOpen={menuOpen} onMenu={toggleMenu} />}
      {dayOn && menuOpen && state && hud && (
        <Menu
          game={state}
          hud={hud}
          kept={props.kept}
          colours={colours}
          me={me}
          isOwner={props.isOwner}
          joins={joinControls ?? undefined}
          onVote={(on) => run({ type: "voteEndDay", on })}
          onWorldSettings={openWorld}
          onPlayers={openPlayers}
          onClose={closeMenu}
        />
      )}
      {/* The let-in prompt under the HUD; the menu has its own section while it is open. */}
      {!ended && !menuOpen && state && joinControls && (
        <JoinBanner game={state} controls={joinControls} />
      )}
      {dayOn && playersOpen && props.isOwner && state && (
        <PlayersSheet
          game={state}
          onAssign={(player, character) => ask({ type: "assign", player, character })}
          onClose={closePlayers}
        />
      )}
      {/* A world resumed mid-day from the entry screen waits for the owner's "Go on" (2B). */}
      {dayOn && state?.waiting === true && !menuOpen && (
        <GoOnSlip
          names={seats.map(nameOf)}
          isOwner={props.isOwner}
          onGoOn={() => void ask({ type: "goOn" })}
        />
      )}
      {dayOn && worldOpen && props.isOwner && state && (
        <WorldSettings
          values={{
            dayMinutes: state.nextDayMinutes,
            ownerWait: state.ownerWait,
          }}
          onSave={(values) => {
            if (values.dayMinutes !== state.nextDayMinutes) {
              run({ type: "setDayLength", minutes: values.dayMinutes });
            }
            if (values.ownerWait !== state.ownerWait) {
              run({ type: "setJoinSettings", ownerWait: values.ownerWait });
            }
            closeWorld();
          }}
          onClose={closeWorld}
        />
      )}
      {dayOn && slip && state && !menuOpen && (
        <PriceSlip prices={state.prices} onClose={closeSlip} />
      )}
      {dayOn && options && (
        <OptionsMenu
          kind={options.kind}
          at={options.at}
          canGrab={CONTENTS[options.kind] !== undefined}
          ore={optionsOre}
          onGrab={() => {
            run({ type: "grab", x: options.x, y: options.y });
            closeOptions();
          }}
          onOre={(ore) => {
            run({ type: "setMineOre", x: options.x, y: options.y, ore });
            closeOptions();
          }}
          onRemove={() => {
            run({ type: "remove", x: options.x, y: options.y });
            closeOptions();
          }}
          onClose={closeOptions}
        />
      )}
      <div ref={dockRef} className="mod-dock">
        <Note text={note} />
        {buildShown && buildUi.kind && (
          <BuildBar
            kind={buildUi.kind}
            count={buildUi.count}
            turns={buildUi.turns}
            canTurn={buildUi.canTurn}
            canConfirm={buildUi.canConfirm}
            pending={laying}
            ores={buildUi.ores}
            ore={buildUi.ore}
            onOre={pickBuildOre}
            onTurn={turnBuild}
            onConfirm={() => void confirmBuild()}
          />
        )}
        <div className="mod-btnrow">
          <InventoryButton open={ui.open} onToggle={toggle} />
        </div>
        {sheetShown && mine && (
          <Sheet
            mine={mine}
            prices={state?.prices ?? NO_PRICES}
            ui={ui}
            onSlot={tapSlot}
            onDrag={drag.start}
            onTab={onTab}
            onCraft={onCraft}
            onCancelGroup={onCancelGroup}
            onCancelAll={onCancelAll}
          />
        )}
      </div>
      <Hotbar inv={mine?.inv ?? []} ui={ui} onTap={tapSlot} onDrag={drag.start} />
      {drag.ghost}
      {tip && mine && (tip.index < HOTBAR || (sheetShown && ui.tab === "items")) && (
        <SlotTip
          index={tip.index}
          slot={mine.inv[tip.index] ?? null}
          stamp={tip.stamp}
          prices={state?.prices ?? NO_PRICES}
        />
      )}
      {!dayOn && !ended && state && me && (
        <DayEnd
          game={state}
          me={me}
          colours={colours}
          isOwner={props.isOwner}
          round={props.view.round}
          act={run}
          chat={props.chat}
        />
      )}
      {ended && state && (
        <div className="mod-over" data-control>
          <GameOver
            headline={`Quota missed on day ${state.day}`}
            players={players}
            isOwner={props.isOwner}
            backToLobby={props.backToLobby}
          >
            <p className="mod-over-detail">Money in total: {formatMoney(state.money)}</p>
            <p className="mod-over-detail">
              Days survived: {groupDigits(Math.max(0, state.day - 1))}
            </p>
          </GameOver>
        </div>
      )}
    </div>
  );
}

/** The screen over a picture of the round (`State`): what the board's tests mount. */
export const PictureBoard = BoardCore;

/** What the shell hands the board: the game keeps a head (2C), the board draws a picture of it. */
export type HeadBoardProps = RealtimeBoardProps<
  Head,
  Controls,
  Action,
  Config,
  Snapshot,
  Event,
  AreaCache
>;

/** The screen: the head turned into the picture `BoardCore` draws (until the area cache is wired in). */
export function Board(props: HeadBoardProps) {
  const handle = useMemo(() => pictureHandle(props.handle), [props.handle]);
  const view = useMemo(() => pictureView(props.view), [props.view]);
  return <BoardCore {...props} handle={handle} view={view} />;
}
