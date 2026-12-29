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
import { copyOf, GameOver, useFeedbackSource, useHideChat, useTestTools } from "@games/react";
import type { RealtimeBoardProps } from "@games/realtime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  cacheView,
  chunkInstalled,
  chunkVersion,
  closeOpenedInventory,
  createAreaCache,
  installedKeys,
  minesOf,
  noteCentre,
  openedInventory,
  openedMachine,
  ownInventory,
  reportsOf,
  wantedInventory,
  wantedMachine,
  wantInventory,
  wantMachine,
} from "./area/guest";
import { sharedSprites } from "./art/shared";
import { botName, botsOf } from "./bots";
import { BeltRuns, STEP_MS } from "./client/beltruns";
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
import { noteChatColours } from "./client/chat-colours";
import {
  type ArmClock,
  factoryRate,
  HOST_AHEAD_TICKS,
  ownerAway,
  SmoothClock,
  stepArmClock,
} from "./client/clock";
import { DayEnd, DayEndMemory } from "./client/dayend";
import { useDesk } from "./client/desk";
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
  toScreen,
  type View,
  ZOOM_DEFAULT,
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
import { MachinePanel } from "./client/MachinePanel";
import { Minimap, Overview } from "./client/Minimap";
import { viewOf } from "./client/machineview";
import { emptyLive, type MinimapLive, viewCorners } from "./client/mapview";
import { type Mine, mineChanged, mineOf, readMine, readPlayers } from "./client/model";
import { OpenedInventory } from "./client/OpenedInventory";
import { PlayersSheet } from "./client/Players";
import { perfStats } from "./client/perfstats";
import { actionFor, pickAt } from "./client/pick";
import { addSeatGains, liveSeatPopups, POPUP_LIFE_MS, type SeatPopups } from "./client/pickup";
import { forgetChunkPictures, readChunkPictures } from "./client/pictures";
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
  tipMs,
  type UiState,
} from "./client/slots";
import { useSounds } from "./client/sound/useSounds";
import { tagLifts } from "./client/tags";
import {
  CraftView,
  Hotbar,
  InventoryButton,
  Note,
  Pickups,
  Sheet,
  SlotTip,
  useBlurOnOpen,
  useSlotDrag,
} from "./client/Ui";
import { viewFields, widestZoom } from "./client/viewspan";
import { WorldSettings } from "./client/WorldSettings";
import { CONTENTS } from "./contents";
import { secondsLeft } from "./day";
import { footprint } from "./factory";
import type { AreaCache } from "./game";
import { pitCentre } from "./gen";
import type { ItemId } from "./items";
import { KINDS } from "./kinds";
import { machineInReach } from "./machine";
import { M } from "./messages";
import { characterColour, playerColour, seatColour } from "./palette";
import { pictureOf } from "./picture";
import type { RecipeId } from "./recipes";
import { opens } from "./storage";
import { TUNING } from "./tuning";
import type {
  Action,
  Building,
  BuildingKind,
  Config,
  Controls,
  Event,
  Head,
  MachineStatus,
  MineStatus,
  Rot,
  Snapshot,
} from "./types";
import { buildingAt, buildingOrigin, isPit, locate, oresUnder, type WorldView } from "./world";
import "./client/mine-or-die.css";

/**
 * What the shell hands the board: the round's head (2C) and the page's area cache. The board draws the
 * world from the cache, the same on the owner's page and on a guest's.
 */
export type BoardProps = RealtimeBoardProps<
  Head,
  Controls,
  Action,
  Config,
  Snapshot,
  Event,
  AreaCache
>;

/** How long a refusal stays on screen. */
const NOTE_MS = 2600;
/** How long the price slip stays at a day's start (Defaults). */
const SLIP_MS = 5000;

/** No key and no stick pushes. */
const NO_PUSH = { x: 0, y: 0 };

/** Stands in for the price list before the round's state is known. */
const NO_PRICES: Head["prices"] = {};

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

/** The machine whose panel is open, and whether its recipe list shows (null: when it has no recipe). */
interface MachineSel {
  id: number;
  x: number;
  y: number;
  kind: BuildingKind;
  list: boolean | null;
}

/** The building whose options menu is open, and where it opened. */
interface Options {
  x: number;
  y: number;
  kind: BuildingKind;
  at: OptionsAnchor;
}

const sameOres = (a: BuildUi["ores"], b: BuildUi["ores"]): boolean =>
  a.length === b.length && a.every((o, i) => o.item === b[i]?.item && o.n === b[i]?.n);

const hudOf = (state: Head, me: string | undefined): HudState => ({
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

export function Board(props: BoardProps) {
  const { view, players } = props;
  const propsRef = useRef(props);
  propsRef.current = props;
  // The page's area cache: until the first full game there is none, and an empty one stands in
  // (all smog, no inventory, no report).
  const emptyCache = useRef<AreaCache | null>(null);
  emptyCache.current ??= createAreaCache();
  const cache = props.areaCache ?? emptyCache.current;
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  /** Moves whenever the cache changed (an item installed or dropped): the loop reads it each frame. */
  const areaVersion = props.areaVersion ?? 0;
  const versionRef = useRef(areaVersion);
  versionRef.current = areaVersion;
  // The chat colours its names by character: the module's `seatColours` asks the head's colours.
  if (view.game) noteChatColours(view.game.game);
  // Test tools (null in a release): the next world tap may belong to a tile tool, and the page
  // toggles (zoom out, chunk grid) are read each frame. The loop below reads it through a ref.
  const testTools = useTestTools();
  const toolsRef = useRef(testTools);
  toolsRef.current = testTools;
  // Sound: the frame loop and the actions below feed it (`client/sound`); it never throws.
  const sounds = useSounds(props.chat, props.me, props.serverNow, props.phase);
  /** What the frame's sound needs of the screen: how many things are open, and the price slip. */
  const soundRef = useRef({ open: 0, slip: false });

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // For who sends feedback from the menu: the world without the menu over it, and no names.
  useFeedbackSource({
    picture: () => canvasRef.current && copyOf(canvasRef.current),
    state: () => {
      const { day, quota, earned, money, seed } = view.game?.game ?? {};
      return Object.fromEntries(
        Object.entries({ day, quota, earned, money, seed }).filter(([, v]) => v !== undefined),
      ) as { [key: string]: number | string };
    },
  });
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

  const [mine, setMineState] = useState<Mine | null>(() =>
    mineOf(view.game, view.seat, undefined, ownInventory(cache)),
  );
  const mineRef = useRef(mine);
  const setMine = useCallback((m: Mine | null) => {
    mineRef.current = m;
    setMineState(m);
  }, []);

  // Another player's items you opened (read-only): the cache holds them, and an inventory piece does
  // not move the area's version, so the loop compares the cache's copy each frame.
  const [others, setOthersState] = useState(() => openedInventory(cache));
  const othersRef = useRef(others);
  const setOthers = useCallback((o: ReturnType<typeof openedInventory>) => {
    othersRef.current = o;
    setOthersState(o);
  }, []);

  // The machine whose panel is open: the page has asked the host for it (`wantMachine`), and its
  // slots come as the stream's pieces, which the cache keeps for the wanted building only
  // (`openedMachine`; like another player's items, the loop compares the cache's copy each frame).
  // `list` is the recipe list showing; null leaves the choice to the machine (no recipe: the list).
  const [machineSel, setMachineSelState] = useState<MachineSel | null>(null);
  const machineSelRef = useRef(machineSel);
  const setMachineSel = useCallback((m: MachineSel | null) => {
    machineSelRef.current = m;
    setMachineSelState(m);
  }, []);
  const [machinePiece, setMachinePieceState] = useState(() => openedMachine(cache));
  const machinePieceRef = useRef(machinePiece);
  const setMachinePiece = useCallback((p: ReturnType<typeof openedMachine>) => {
    machinePieceRef.current = p;
    setMachinePieceState(p);
  }, []);
  const machineSlots =
    machineSel && machinePiece && machinePiece.id === machineSel.id ? machinePiece.s : null;
  const machineView =
    machineSel && machineSlots
      ? viewOf(machineSel.x, machineSel.y, machineSel.kind, machineSlots)
      : null;
  const machineViewRef = useRef(machineView);
  machineViewRef.current = machineView;
  const listing = machineSel
    ? (machineSel.list ?? (machineSlots !== null && machineSlots.r === null))
    : false;
  const listingRef = useRef(listing);
  listingRef.current = listing;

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
  const showTip = useCallback((index: number, ms: number) => {
    setTip((cur) => ({ index, stamp: (cur?.stamp ?? 0) + 1 }));
    if (tipTimer.current) clearTimeout(tipTimer.current);
    tipTimer.current = setTimeout(() => setTip(null), ms);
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

  /** Sends a one-off action; a refusal comes back as a note. Resolves once the host has answered. */
  const run = useCallback(
    (action: Action): Promise<void> => {
      const p = propsRef.current;
      if (!enabledOf(p)) return Promise.resolve();
      sounds.sent(action);
      return p.handle.act(action).then(
        (ans) => {
          sounds.answered(action, ans.outcome);
          if (ans.outcome === "refused") showNote(ans.message ?? "Not now.");
        },
        () => sounds.answered(action, "cancelled"),
      );
    },
    [showNote, sounds],
  );

  /**
   * An owner action whose verdict the screen waits for (a pick, then the let-in; an assign): the
   * refusal text, or null once the rules accepted it.
   */
  const ask = useCallback(
    async (action: Action): Promise<string | null> => {
      sounds.sent(action);
      try {
        const ans = await propsRef.current.handle.act(action);
        sounds.answered(action, ans.outcome);
        return ans.outcome === "refused" ? (ans.message ?? "Not now.") : null;
      } catch {
        sounds.answered(action, "cancelled");
        return "Not now.";
      }
    },
    [sounds],
  );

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
  // The full-screen overview (2C, d124) and what the minimap draws: written by the render loop.
  const [overviewOpen, setOverviewOpen] = useState(false);
  const liveRef = useRef<MinimapLive>(emptyLive());
  const openOverview = useCallback(() => setOverviewOpen(true), []);
  const closeOverview = useCallback(() => setOverviewOpen(false), []);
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
  // While the slip is touched or scrolled the time stands still; after that it has its full time again.
  const [slipHeld, setSlipHeld] = useState(false);
  useEffect(() => {
    if (!slip || slipHeld) return;
    const timer = setTimeout(() => setSlip(false), SLIP_MS);
    return () => clearTimeout(timer);
  }, [slip, slipHeld]);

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
      sounds.ui("refused");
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
      sounds.ui("refused");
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
    /** The action sent that has no answer yet: the one a closed session leaves hanging. */
    let unanswered: Action | null = null;
    try {
      for (let i = 0; i < todo.length; i++) {
        const t = todo[i] as GhostTile;
        const action: Action = {
          type: "place",
          slot: (plan[i] as { slot: number }).slot,
          item: kind,
          x: t.x,
          y: t.y,
          rot: t.rot,
          // A mine names the ore it was shown with, so the host builds what the ghost said.
          ...(kind === "mine" && g.ore ? { ore: g.ore } : {}),
        };
        sounds.sent(action);
        unanswered = action;
        const ans = await propsRef.current.handle.act(action);
        unanswered = null;
        sounds.answered(action, ans.outcome, t.over === "turn" ? { turned: true } : undefined);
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
      if (unanswered) sounds.answered(unanswered, "cancelled");
    } finally {
      pendingRef.current = [];
      layingRef.current = false;
      buildRef.current = unpin(dropGhost(buildRef.current));
      setLaying(0);
    }
  }, [showNote, sounds]);

  const turnBuild = useCallback(() => {
    const next = turn(buildRef.current);
    if (next === buildRef.current) return;
    buildRef.current = next;
    sounds.ui("turn");
  }, [sounds]);

  /** The player picked an ore for the mine ghost: the ghost wears it and the place names it. */
  const pickBuildOre = useCallback(
    (ore: ItemId) => {
      buildRef.current = pickOre(buildRef.current, ore);
      sounds.ui("select");
    },
    [sounds],
  );

  const picsRef = useRef<{
    belts: BeltRuns;
    mines: Map<string, MineStatus>;
    ores: Map<string, ItemId>;
    chests: Map<string, boolean>;
    arms: Map<string, ArmPicture>;
    machines: Map<string, MachineStatus>;
  }>({
    belts: new BeltRuns(),
    mines: new Map(),
    ores: new Map(),
    chests: new Map(),
    arms: new Map(),
    machines: new Map(),
  });

  // The mines' pictures (status and ore) come from the installed chunks. A chunk is read again only
  // when its version moved on: the area's version moves whenever one was installed or dropped.
  const mineVersions = useRef(new Map<string, number>());
  const minesOfCache = useRef<AreaCache | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the cache changes in place; its version says when
  useEffect(() => {
    const pics = picsRef.current;
    const seen = mineVersions.current;
    if (minesOfCache.current !== cache) {
      // A new round has a new cache: what the old one said is not about this world.
      minesOfCache.current = cache;
      seen.clear();
      pics.mines.clear();
      pics.ores.clear();
      pics.chests.clear();
      pics.arms.clear();
      pics.machines.clear();
    }
    const keys = installedKeys(cache);
    for (const key of keys) {
      const ver = chunkVersion(cache, key);
      if (ver === undefined || seen.get(key) === ver) continue;
      seen.set(key, ver);
      readChunkPictures(cache, key, pics);
    }
    // A chunk the cache let go of is forgotten here too, so a new copy of it is read.
    if (seen.size > keys.length) {
      const have = new Set(keys);
      for (const key of [...seen.keys()]) {
        if (have.has(key)) continue;
        seen.delete(key);
        forgetChunkPictures(pics, key);
      }
    }
  }, [cache, areaVersion]);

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
      at: { x: x - box.left, y: y - box.top },
    });
  }, []);

  const tapSlot = useCallback(
    (i: number) => {
      const inv = mineRef.current?.inv ?? [];
      const r = slotTap(uiRef.current, i, inv, machineViewRef.current);
      const changed = r.ui !== uiRef.current;
      if (changed) setUi(r.ui);
      if (r.send) run(r.send);
      else {
        // The tap does what it did; the label only names what is in the slot (not after a move).
        if (inv[i]) showTip(i, tipMs(inv[i]));
        if (changed || inv[i]) sounds.ui("select");
      }
    },
    [run, setUi, showTip, sounds],
  );
  // A drag from one slot to another: the same `move` as tap-then-tap.
  const dropSlot = useCallback(
    (from: number, to: number | null) => {
      const r = slotDrop(
        uiRef.current,
        from,
        to,
        mineRef.current?.inv ?? [],
        machineViewRef.current,
      );
      if (r.ui !== uiRef.current) setUi(r.ui);
      if (r.send) run(r.send);
    },
    [run, setUi],
  );

  /**
   * Tells the host that nothing is open any more. While input is off (reconnecting) the close is
   * owed (`owedClose`) and goes out once input is back, so the host does not stream to a closed panel.
   */
  const owedClose = useRef(false);
  const tellClose = useCallback(() => {
    if (!enabledOf(propsRef.current)) {
      owedClose.current = true;
      return;
    }
    owedClose.current = false;
    run({ type: "closeInv" });
  }, [run]);
  /** Closes the machine panel: the page stops wanting it, and the host is told unless it closed it itself. */
  const closeMachine = useCallback(
    (tell: boolean) => {
      if (!machineSelRef.current) return;
      setMachineSel(null);
      wantMachine(cacheRef.current, null);
      setMachinePiece(null);
      if (uiRef.current.open) setUi(setOpen(uiRef.current, false));
      if (tell) tellClose();
    },
    [tellClose, setMachinePiece, setMachineSel, setUi],
  );
  /**
   * Asks the host for what the page wants open: the machine's slots, or else another player's items.
   * A refusal (the machine is gone, the host sees the player out of reach) says why and closes it,
   * unless the page has moved on since: something else is wanted, or the same was asked for again.
   * While input is off (reconnecting) the ask waits for it (`owedOpen`) instead of being lost.
   */
  const asked = useRef(0);
  const owedOpen = useRef(false);
  const askOpen = useCallback(() => {
    const machine = wantedMachine(cacheRef.current);
    const who = wantedInventory(cacheRef.current);
    if (!machine && who === null) {
      owedOpen.current = false;
      return;
    }
    // Something is open again: only the open goes out, a close owed before it is moot.
    owedClose.current = false;
    const p = propsRef.current;
    if (!enabledOf(p)) {
      owedOpen.current = true;
      return;
    }
    owedOpen.current = false;
    const ask = ++asked.current;
    const action: Action = machine
      ? { type: "openMachine", x: machine.x, y: machine.y, id: machine.id }
      : { type: "openInv", player: who as string };
    sounds.sent(action);
    p.handle.act(action).then(
      (ans) => {
        sounds.answered(action, ans.outcome);
        if (ans.outcome !== "refused") return;
        showNote(ans.message ?? "Not now.");
        if (ask !== asked.current) return;
        const cache = cacheRef.current;
        if (machine) {
          if (wantedMachine(cache)?.id === machine.id) closeMachine(true);
        } else if (wantedInventory(cache) === who) {
          // The host refused and kept what was open: nothing stays half open, here or there.
          closeOpenedInventory(cache);
          setOthers(null);
          tellClose();
        }
      },
      () => sounds.answered(action, "cancelled"),
    );
  }, [closeMachine, tellClose, setOthers, showNote, sounds]);
  const inputOn = enabledOf(props);
  useEffect(() => {
    if (!inputOn) return;
    if (owedOpen.current) askOpen();
    if (owedClose.current) tellClose();
  }, [inputOn, askOpen, tellClose]);
  // A new cache (an owner restart gives the page a new one) knows nothing of what the page wants
  // open: it is carried over and asked for again.
  const seenCache = useRef(cache);
  useEffect(() => {
    const old = seenCache.current;
    seenCache.current = cache;
    if (old === cache) return;
    const machine = wantedMachine(old);
    const who = wantedInventory(old);
    if (machine) wantMachine(cache, machine);
    else if (who !== null) wantInventory(cache, who);
    else return;
    // The old cache no longer wants it: a closed panel must not be asked for again if the page
    // ever goes back to that cache and the stream restarts.
    wantMachine(old, null);
    wantInventory(old, null);
    askOpen();
  }, [cache, askOpen]);
  /**
   * A tap on a machine opens its panel in the sheet's place, or says "Too far away". Another
   * player's items you had open give way (a seat has one thing open).
   */
  const openMachine = useCallback(
    (b: Building, who: { x: number; y: number } | null) => {
      if (who && !machineInReach(b, who)) {
        showNote(M.tooFar);
        sounds.ui("refused");
        return;
      }
      // Another player's items, shown or still on their way, give way: nothing of them is kept now.
      closeOpenedInventory(cacheRef.current);
      if (othersRef.current) setOthers(null);
      const want = { id: b.id, x: b.x, y: b.y };
      wantMachine(cacheRef.current, want);
      setMachinePiece(openedMachine(cacheRef.current));
      const same = machineSelRef.current?.id === b.id;
      if (!same) setMachineSel({ id: b.id, x: b.x, y: b.y, kind: b.kind, list: null });
      if (!uiRef.current.open) setUi(setOpen(uiRef.current, true));
      askOpen();
    },
    [askOpen, setMachinePiece, setMachineSel, setOthers, setUi, showNote, sounds],
  );
  const showRecipes = useCallback(
    (on: boolean) => {
      const sel = machineSelRef.current;
      if (sel) setMachineSel({ ...sel, list: on });
    },
    [setMachineSel],
  );
  const pickRecipe = useCallback(
    (recipe: RecipeId) => {
      const sel = machineSelRef.current;
      if (!sel) return;
      run({ type: "machineRecipe", x: sel.x, y: sel.y, recipe });
      setMachineSel({ ...sel, list: false });
    },
    [run, setMachineSel],
  );
  const closePanel = useCallback(() => closeMachine(true), [closeMachine]);

  const toggle = useCallback(() => {
    if (machineSelRef.current) closeMachine(true);
    else setUi(setOpen(uiRef.current, !uiRef.current.open));
  }, [closeMachine, setUi]);
  const close = useCallback(() => {
    if (machineSelRef.current) closeMachine(true);
    else if (uiRef.current.open) setUi(setOpen(uiRef.current, false));
  }, [closeMachine, setUi]);
  const drag = useSlotDrag(dropSlot);
  // Escape lets go of one thing per press: a menu, dialog, options menu or the chat first (each
  // closes itself on the same key, so this stays out of the way), then the machine's recipe list
  // (back to the machine), the machine panel or the sheet, then the held item.
  const overlayRef = useRef(false);
  const pressEscape = useCallback(() => {
    if (overlayRef.current || document.querySelector(".chat.sheet")) return;
    if (machineSelRef.current) {
      if (listingRef.current) showRecipes(false);
      else closeMachine(true);
    } else if (uiRef.current.open) setUi(setOpen(uiRef.current, false));
    else setUi(letGo(uiRef.current));
  }, [closeMachine, setUi, showRecipes]);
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
      setOverviewOpen(false);
      setOptions(null);
    }
  }, [phase]);
  // The panel closes with the day's end, and when the host closes the piece (`s: null`: out of reach
  // or the machine is gone). The host already knows in the second case, so nothing is sent.
  useEffect(() => {
    if (phase !== "day") closeMachine(true);
  }, [phase, closeMachine]);
  const hostClosed = machinePiece !== null && machinePiece.s === null;
  useEffect(() => {
    if (hostClosed && machineSelRef.current?.id === machinePiece?.id) closeMachine(false);
  }, [hostClosed, machinePiece, closeMachine]);
  // Another player's items open in the panel's place: it gives way, and the cache keeps only the
  // player asked for (a piece still on its way after a machine was opened instead shows nothing).
  const openOthers = useCallback(
    (who: string, them: { x: number; y: number }, me: { x: number; y: number }) => {
      // Nothing changes before the host could say yes: input off or out of reach leaves an open
      // panel as it is.
      if (!enabledOf(propsRef.current)) return;
      if (Math.hypot(them.x - me.x, them.y - me.y) > TUNING.buildReachTiles) {
        showNote(M.tooFar);
        sounds.ui("refused");
        return;
      }
      closeMachine(false);
      wantInventory(cacheRef.current, who);
      askOpen();
    },
    [askOpen, closeMachine, showNote, sounds],
  );
  const toggleMenu = useCallback(() => setMenuOpen((open) => !open), []);
  const closeOptions = useCallback(() => setOptions(null), []);
  const closeSlip = useCallback(() => setSlip(false), []);
  // Closing another player's items: the cache forgets them and the owner stops sending.
  const closeOthers = useCallback(() => {
    closeOpenedInventory(cacheRef.current);
    setOthers(null);
    tellClose();
  }, [tellClose, setOthers]);
  useEffect(() => {
    // Also while their items are only wanted, not on screen yet: a wish left over would open them
    // again on the next day. The owner is told too, once, so it stops streaming them.
    if (phase !== "day" && (othersRef.current || wantedInventory(cacheRef.current) !== null)) {
      closeOpenedInventory(cacheRef.current);
      setOthers(null);
      tellClose();
    }
  }, [phase, setOthers, tellClose]);
  // The Reports list asks for an earlier day, and says when its screen closed.
  const openReport = useCallback((id: number | null) => run({ type: "openReport", id }), [run]);
  // What this page has seen of the day-end sequences: one look per report id (page memory only).
  const dayEnds = useRef(new DayEndMemory());
  if (state) dayEnds.current.land(view.round, state.reportId, state.phase !== "day");
  const onBegin = useCallback((id: number) => dayEnds.current.begin(id), []);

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
    setOthers,
    setMachinePiece,
    setUi,
    pickup,
    setHud,
    setBuildUi,
    confirmBuild,
    turnBuild,
    openOptions,
    openMachine,
    openOthers,
    askOpen,
    sounds,
  });
  api.current = {
    run,
    tapSlot,
    pressEscape,
    toggle,
    close,
    showNote,
    setMine,
    setOthers,
    setMachinePiece,
    setUi,
    pickup,
    setHud,
    setBuildUi,
    confirmBuild,
    turnBuild,
    openOptions,
    openMachine,
    openOthers,
    askOpen,
    sounds,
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
  // The bag's slots are on screen: the sheet's Items tab, or the machine panel (whatever tab was last).
  // The desktop panel always shows the items.
  const desk = useDesk();
  const bagShown = sheetShown && (desk || machineSel !== null || ui.tab === "items");
  // A pick stays only while its slot is on screen: a resize can take the bag away, and a hotbar tap
  // would then swap with something you cannot see.
  useEffect(() => {
    const u = uiRef.current;
    if (!bagShown && u.open && u.picked !== null && u.picked >= HOTBAR) {
      setUi({ ...u, picked: null });
    }
  }, [bagShown, setUi]);
  overlayRef.current = menuOpen || worldOpen || playersOpen || overviewOpen || options !== null;
  // What is open, for the sound of opening and closing: the sheet or a machine's panel or another's
  // items (one place on the screen), the menu, the overview, an options menu. None between days.
  soundRef.current.open =
    phase !== "day"
      ? 0
      : Number(sheetShown || others !== null) +
        Number(menuOpen) +
        Number(overviewOpen) +
        Number(options !== null);
  soundRef.current.slip = slip;
  // Between days the day-end sequence owns the screen (its report mounts the chat inline): the
  // floating button would sit over the player list. The options menu can open anywhere.
  // The desktop panel leaves the chat its corner, and Enter opens it over the open inventory (d350).
  useHideChat(
    (sheetShown && !desk) ||
      menuOpen ||
      worldOpen ||
      playersOpen ||
      overviewOpen ||
      phase !== "day" ||
      options !== null,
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
    /** The world as the page's area cache has it (the cache's view; the same object while it stands). */
    let world: WorldView | null = null;
    /** The tiles the canvas shows at its widest zoom, which the controls carry (d153, d259). */
    let fields = viewFields(size.w, size.h);
    /** The day is on: nothing is sent and no building is held while it is not. */
    let dayOn = true;
    /** Where your figure is drawn: the predicted position, glided (see `glide`). */
    const drawn = { x: 0, y: 0 };
    let raf = 0;
    let lastAt = 0;
    let mineShown: Mine | null = mineRef.current;
    /** The cache and its stream restarts as of the last frame (`resets`). */
    let resetsSeen = { cache: cacheRef.current, n: cacheRef.current.resets };
    /** Whether each seat's head was on screen in the last drawn frame (no popup for those off screen). */
    const onScreen: boolean[] = [];
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const pics = picsRef.current;
    const pictures: Pictures = pics;

    // Held movement: keys win over the stick; only changes are sent.
    const keys = new Set<string>();
    const stick = { x: 0, y: 0 };
    /** What the host last got: the move, and the view (0: not told yet). */
    let sent = { x: 0, y: 0, vw: 0, vh: 0 };
    /** Shift is held: the keys run instead of walk. */
    let run = false;
    /** The tile you last tapped to work: the renderer lights it while you work (it checks it). */
    let workTarget: { x: number; y: number } | null = null;
    /** The tiles a `plant` is on its way for (`"x,y"`): a second tap on one waits for the answer. */
    const planting = new Set<string>();
    const held = (): boolean => sent.x !== 0 || sent.y !== 0;
    /**
     * Sends the move and the view when either changed. The view (`vw`, `vh`) is what the canvas shows
     * at its widest zoom, so it changes only with the canvas (a resize, a turn of the device), never
     * with the zoom; the host takes the area's radius from it (d153).
     */
    const sendControls = (): void => {
      const p = propsRef.current;
      const on = enabledOf(p);
      let m = { x: 0, y: 0 };
      if (on && dayOn) {
        const k = keyMove(keys, run);
        m = k.x !== 0 || k.y !== 0 ? k : stick;
      }
      const vw = on ? fields.vw : sent.vw;
      const vh = on ? fields.vh : sent.vh;
      if (m.x === sent.x && m.y === sent.y && vw === sent.vw && vh === sent.vh) return;
      sent = { x: m.x, y: m.y, vw, vh };
      p.handle.setControls({ x: m.x, y: m.y, ...(vw > 0 && vh > 0 && { vw, vh }) });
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

    /**
     * The lowest zoom: the canvas's widest zoom (`ZOOM_MIN`, higher on a screen that would show more
     * than 96 tiles, so it never shows more than the area it asked for). The "Zoom out further" cheat
     * goes lower, but the view the controls carry stays the one at the widest zoom: past it is smog.
     */
    const minZoom = (): number =>
      toolsRef.current?.flag("zoom") ? TUNING.cheatZoomMin : widestZoom(size.w, size.h);

    /** The other players of the last frame, to tell a tap on one from a tap on the ground. */
    const others: { id: string; x: number; y: number }[] = [];
    /** The player under a tap (client px), nearest the finger, or null. Never yourself. */
    const playerUnder = (cx: number, cy: number): { id: string; x: number; y: number } | null => {
      const at = local(cx, cy);
      const z = lastView.zoom;
      let found: { id: string; x: number; y: number } | null = null;
      let best = Number.POSITIVE_INFINITY;
      for (const o of others) {
        const s = toScreen(lastView, o.x, o.y);
        const dx = at.x - s.x;
        const dy = at.y - (s.y - 22 * z);
        // The body: a little over a tile and a half tall on the screen, about a third of a tile wide.
        if (Math.abs(dx) > 18 * z || Math.abs(dy) > 30 * z) continue;
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          found = o;
        }
      }
      return found;
    };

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
      // Another player on the screen takes the tap: their items open, read-only (d105). With a
      // building in hand the tap is the ghost's, whoever stands there.
      if (!buildRef.current.kind) {
        const who = playerUnder(cx, cy);
        if (who !== null) {
          api.current.openOthers(who.id, who, drawn);
          return;
        }
      }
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
      // A machine, chest or mine in reach opens its panel. With a building in hand a tap on its own
      // tile does, and one on its picture where the ghost could not go anyway (d327); anywhere else
      // the ghost is placed as before.
      const tapped = bs.kind ? tileUnder(cx, cy) : null;
      let machine = tapped ? buildingAt(world, tapped.x, tapped.y) : buildingUnder(cx, cy);
      if (tapped && !(machine && opens(machine.kind))) {
        const over = buildingUnder(cx, cy);
        const g = ghostRef.current;
        const fits =
          g !== null && ghostTiles(moveTo(bs, tapped), g.problem, () => null).some((t) => t.ok);
        if (over && opens(over.kind) && !fits) machine = over;
      }
      if (machine && opens(machine.kind)) {
        api.current.openMachine(machine, drawn);
        return;
      }
      if (bs.kind) {
        // A building is held: a tap puts the ghost there; a mouse click places it.
        const t = tileUnder(cx, cy);
        buildRef.current = moveTo(bs, t);
        if (mouse) void api.current.confirmBuild();
        return;
      }
      const action = actionFor(world, pick);
      if (action?.type === "work") workTarget = { x: action.x, y: action.y };
      if (action) {
        api.current.run(action);
        return;
      }
      // A sapling in hand and nothing else to do with the tile (not a building, not the pit): plant.
      // The host decides, and its refusal says why (water, rock). One `plant` per tile at a time.
      const slot = uiRef.current.open ? null : uiRef.current.held;
      const inv = mineRef.current?.inv ?? [];
      if (slot === null || inv[slot]?.item !== "sapling") return;
      // A belt, a chest or an arm covers the tile: nothing to ask the host, but say it, with the
      // host's own words for the other places that cannot take a tree.
      if (buildingAt(world, pick.tx, pick.ty)) {
        api.current.showNote(M.cannotPlantThere);
        api.current.sounds.ui("refused");
        return;
      }
      const key = `${pick.tx},${pick.ty}`;
      if (planting.has(key)) return;
      planting.add(key);
      void api.current
        .run({ type: "plant", slot, x: pick.tx, y: pick.ty })
        .then(() => planting.delete(key));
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
        // The tiles of a building with a panel are left out, so one beside the ghost can be tapped.
        const on = world ? buildingAt(world, t.x, t.y) : undefined;
        if (on && opens(on.kind)) return false;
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
    // Focus moving into a field (the chat, on Enter): its key releases never get here, so let go.
    const onFocusIn = (e: FocusEvent): void => {
      if (typing(e.target)) neutral();
    };
    window.addEventListener("focusin", onFocusIn);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", neutral);
    document.addEventListener("visibilitychange", onVisibility);

    // A resize or a turn of the device is the only thing that changes the view the controls carry.
    const refit = (): void => {
      size = renderer.resize();
      fields = viewFields(size.w, size.h);
      sendControls();
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refit);
    observer?.observe(canvas);
    window.addEventListener("resize", refit);

    let buildShown: BuildUi = NO_BUILD;
    let armClockNow: ArmClock | null = null;
    const hostClock = new SmoothClock(HOST_AHEAD_TICKS);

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
        sent = { x: 0, y: 0, vw: 0, vh: 0 };
        pics.belts.reset();
        pendingRef.current = [];
        sendControls();
      }
      const game = frame.game;
      if (!game) return;
      const head = game.game;
      const area = cacheRef.current;
      world = cacheView(area, head.seed, head.settings);
      dayOn = head.phase === "day";
      // The first controls carry the view, so the host knows the radius before any movement.
      if (enabledOf(p) && (sent.vw !== fields.vw || sent.vh !== fields.vh)) sendControls();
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
            const bot = botsOf(head).findIndex(([botId]) => botId === ev.p);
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
            voted: myId !== undefined && head.votes.includes(myId),
          }
        : hudOf(head, myId);
      const shownHud = hudRef.current;
      if (!shownHud || !sameHud(shownHud, nextHud)) api.current.setHud(nextHud);

      const scene = readPlayers(frame, seat);
      const me = scene.find((s) => s.seat === seat);
      if (me) me.target = workTarget;
      // The other players, for a tap on one (a bot has no items to look at).
      others.length = 0;
      for (const s of scene) {
        const id = game.seats[s.seat];
        if (s.seat !== seat && id !== undefined) others.push({ id, x: s.x, y: s.y });
      }
      // Where you stand: a full cache lets go of the chunks farthest from you first.
      if (me) noteCentre(area, me.x, me.y);
      const centre = pitCentre(head.settings.side) + 0.5;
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

      // The minimap and the overview redraw from this (2C, d124): the players and the view's corners.
      const live = liveRef.current;
      live.side = head.settings.side;
      live.players = scene.map((s) => ({
        x: s.x,
        y: s.y,
        colour: s.colour,
        me: s.seat === seat,
      }));
      live.view = viewCorners(lastView);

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
          placeProblem(world as WorldView, k, x, y, me, bodies, rot);
        tiles = ghostTiles(bs, problem, (k, x, y, rot) =>
          overBelt(world as WorldView, k, x, y, rot),
        );
        // A mine ghost wears the ore it will take; with several kinds under it the player picks.
        ore = chosenOre(world, bs);
        ores = oreOptions(world, bs);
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

      // Belt items, arms and machines all move at the rate the factory runs at.
      const rate = factoryRate(
        dayOn,
        head.waiting === true,
        frame.latest?.snapshot.rate,
        ownerAway(p.isOwner, p.view),
        p.view.overlay !== null,
      );
      pics.belts.advance(now, area, world, rate);
      // Carets: on the ghost being placed, and on the building whose options menu is open.
      const opened = optionsRef.current;
      const openedB = opened && dayOn ? buildingAt(world, opened.x, opened.y) : undefined;
      const carets = ghostCarets(ghosts);
      if (openedB) carets.push(...caretsOf(openedB));
      // The host tick now, from the newest snapshot, for the arms and machines (a pause never runs ahead).
      const newest = frame.latest;
      if (newest) {
        // The same smoothing as the belts' clock: towards the newest tick, never still, never back.
        armClockNow = stepArmClock(hostClock, armClockNow, frame.now, newest.tick, rate);
      }
      const clock = newest ? (armClockNow ?? undefined) : undefined;
      const extras: Extras = {
        pictures,
        ghosts,
        carets,
        clock,
        standing: rate <= 0,
        colourOf: (id) => {
          const at = game.seats.indexOf(id);
          return at < 0 ? null : playerColour(head, at);
        },
        grid: toolsRef.current?.flag("overlay:grid") === true,
        // A chunk that has not arrived is dark smog (d81).
        installed: (cx, cy) => chunkInstalled(area, `${cx},${cy}`),
      };
      const drawStart = performance.now();
      const out = renderer.draw(world, lastView, scene, now, extras);
      perfStats.drawMs = performance.now() - drawStart;
      perfStats.zoom = cam.zoom;
      perfStats.viewW = size.w;
      perfStats.viewH = size.h;
      perfStats.players = scene.length;
      if (newest && newest.tick !== perfStats.tick) perfStats.snapshots++;
      perfStats.tick = newest ? newest.tick : 0;
      const lifts = tagLifts(out.labels, out.boxes);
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

      const own = ownInventory(area);
      if (mineChanged(frame, seat, mineShown, own)) {
        const next = readMine(frame, seat, own);
        mineShown = next;
        api.current.setMine(mineShown);
      }
      // Another player's items, when the owner sent or changed them.
      const looked = openedInventory(area);
      if (looked !== othersRef.current) api.current.setOthers(looked);
      // The opened machine's slots, the same way. A new stream (`resets`: a new owner run, a
      // rejoin) forgot what this seat had open: ask for the wanted machine again.
      const slots = openedMachine(area);
      if (slots !== machinePieceRef.current) api.current.setMachinePiece(slots);
      if (resetsSeen.cache !== area) resetsSeen = { cache: area, n: area.resets };
      else if (resetsSeen.n !== area.resets) {
        resetsSeen.n = area.resets;
        api.current.askOpen();
      }
      // Last: what sounds is read from everything this frame has settled.
      const k = keyMove(keys, run);
      api.current.sounds.frame({
        now: frame.now,
        // The swing is drawn on this time: the strike sounds on it too.
        drawAt: now,
        restored: frame.restored,
        head,
        latest: frame.latest,
        events: frame.events,
        scene,
        seat,
        drawn: me ? drawn : null,
        predicted: frame.predicted,
        camera: cam,
        push: !enabledOf(p) || !dayOn ? NO_PUSH : k.x !== 0 || k.y !== 0 ? k : stick,
        cache: area,
        world,
        belts: pics.belts,
        rate,
        open: soundRef.current.open,
        slip: soundRef.current.slip,
      });
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      unbind();
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("contextmenu", onContext);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("focusin", onFocusIn);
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
  // A player's colour is its character's (d165), also in the graphs: a player who left is no longer in
  // `plays`, so it gets a steady colour of its own from its id.
  const colours = (id: string): string => {
    const plays = state && Object.hasOwn(state.plays, id) ? state.plays[id] : undefined;
    return plays ? characterColour(plays.c) : seatColour(hashOf(id));
  };
  // The owner's sheets (players, let-in) still read the legacy full shape of the round: characters
  // with their items. Only the head is known here, so the items count as none.
  const picture = useMemo(() => (state ? pictureOf(state) : null), [state]);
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
      minesOf(cache, at.key).find((m) => m.index === at.index)?.ore ??
      picsRef.current.ores.get(pictureKey(at.key, at.index));
    if (current) {
      const world = cacheView(cache, state.seed, state.settings);
      optionsOre = { current, options: oresUnder(world, options.x, options.y) };
    }
  }

  // The report of the day end on screen, once the area has installed it.
  const newestReport = reportsOf(cache).newest;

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
      {/* Top right, under the HUD row (d124); a tap opens the whole-map overview. A machine panel
          is wider than the room left of it on a short phone (667 px): the map steps aside. */}
      {dayOn && hud && !menuOpen && (desk || !machineSel) && (
        <Minimap cache={cache} live={liveRef} onOpen={openOverview} />
      )}
      {dayOn && overviewOpen && <Overview cache={cache} live={liveRef} onClose={closeOverview} />}
      {dayOn && menuOpen && state && hud && (
        <Menu
          game={picture ?? pictureOf(state)}
          hud={hud}
          reports={state}
          cache={cache}
          onOpenReport={openReport}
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
      {!ended && !menuOpen && picture && joinControls && (
        <JoinBanner game={picture} controls={joinControls} />
      )}
      {dayOn && playersOpen && props.isOwner && picture && (
        <PlayersSheet
          game={picture}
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
        <PriceSlip
          prices={state.prices}
          mode={state.settings.priceMode}
          onClose={closeSlip}
          onHold={setSlipHeld}
        />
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
      <div ref={dockRef} className="mod-dock" inert={!dayOn}>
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
        {dayOn && others && (
          // Another player's items, to look at (d105): in the sheet's place while they are open.
          <OpenedInventory name={nameOf(others.who)} slots={others.slots} onClose={closeOthers} />
        )}
        {sheetShown && mine && dayOn && machineSel && (
          <MachinePanel
            machine={{ x: machineSel.x, y: machineSel.y, kind: machineSel.kind, s: machineSlots }}
            mine={mine}
            ui={ui}
            listing={listing}
            onSlot={tapSlot}
            onDrag={drag.start}
            onList={showRecipes}
            onPick={pickRecipe}
            onClose={closePanel}
            craft={
              desk ? (
                <CraftView
                  mine={mine}
                  prices={state?.prices ?? NO_PRICES}
                  onCraft={onCraft}
                  onCancelGroup={onCancelGroup}
                  onCancelAll={onCancelAll}
                />
              ) : undefined
            }
          />
        )}
        {sheetShown && mine && !machineSel && !(dayOn && others) && (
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
            desk={desk}
          />
        )}
      </div>
      <Hotbar inv={mine?.inv ?? []} ui={ui} onTap={tapSlot} onDrag={drag.start} inert={!dayOn} />
      {drag.ghost}
      {tip && mine && (tip.index < HOTBAR || bagShown) && (
        <SlotTip
          index={tip.index}
          slot={mine.inv[tip.index] ?? null}
          stamp={tip.stamp}
          sheetOpen={ui.open}
          controls={buildShown && !!buildUi.kind}
          note={note}
          prices={state?.prices ?? NO_PRICES}
        />
      )}
      {!dayOn && !ended && state && me && (
        <DayEnd
          game={state}
          report={newestReport}
          me={me}
          colours={colours}
          isOwner={props.isOwner}
          start={dayEnds.current.start(state.reportId)}
          onBegin={onBegin}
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

/** A small number from an id, for a colour that stays the same for a player who is not in the round. */
function hashOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (Math.imul(h, 31) + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}
