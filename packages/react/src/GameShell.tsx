"use client";
import { createSession, type Session } from "@games/game";
import { browserStorage, localTransport, type TokenStorage, webSocketTransport } from "@games/net";
import type { Json } from "@games/protocol";
import { createRealtimeSession, type Visibility, workerPort } from "@games/realtime";
import { Hub } from "@games/relay-core";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { parseCode } from "./code";
import { deviceMeta } from "./device";
import { downloadFile, sharedSaveStore } from "./download";
import { Entry, type EntryWorlds, OLD_BROWSER_TEXT } from "./Entry";
import { FeedbackProvider, useFeedbackRoom } from "./feedback/context";
import { createLeaver, finishLeave, isLeaving, seatKey } from "./leave";
import { type LobbySave, watchLobbySave } from "./lobby-save";
import {
  clearHandoff,
  handoffOnLoad,
  type MoveResult,
  type MoveSite,
  sessionHandoffStorage,
  writeHandoff,
} from "./move";
import { Room } from "./Room";
import {
  activeKey,
  createActiveMark,
  localMarkStorage,
  prepareReload,
  seatGone,
  sweepRoomMarks,
  worldKey,
} from "./room-mark";
import { exportWorld } from "./save-file";
import type { AnySaveGame, SaveStore } from "./save-store";
import { useStayAwake } from "./stay-awake";
import { TestToolsGate } from "./tools/Gate";
import type { ToolSession } from "./tools/types";
import { type AnyGameModule, isRealtimeModule } from "./types";
import { UpdateNotice } from "./UpdateNotice";
import { Button, cardClass } from "./ui";
import { useSession } from "./useSession";
import { WorldSlips } from "./WorldSheets";
import { type LobbyWorlds, WorldSaveProvider } from "./world-context";
import type { WorldController } from "./world-controller";
import {
  startContinue,
  startImport,
  startNewWorld,
  type WorldOutcome,
  type WorldStart,
} from "./world-ops";
import {
  createWorldWiring,
  finalizeBackToLobby,
  finalizeLeave,
  finalizeMove,
  type WiringSession,
  type WorldWiring,
} from "./world-wiring";
import { defaultWorldName, isIos, isIosOutsideStandalone, readPlatform } from "./worlds";

/** The bundler replaces `process.env.NEXT_PUBLIC_TEST_TOOLS`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

type Op =
  | { kind: "create" }
  | { kind: "join"; code: string }
  /** Resume if a seat is stored for the code, otherwise show the join form with the code filled in. */
  | { kind: "auto"; code: string }
  | { kind: "local" }
  /** A room made from a world (a new one, Continue, an import, the move): 2B. */
  | { kind: "world"; world: WorldStart };

interface Run {
  id: number;
  name: string;
  op: Op;
  /** A world the lobby shows on top with "Still the old version". */
  stillOld: string | null;
}

/** The world can only be another one in the lobby, for whoever made the room. */
const NOT_NOW = "Another world can only be picked in the lobby.";
/** What the owner changed in a new world goes to the device when the changing stops for so long, ms. */
const EDITED = 600;

export interface GameShellProps {
  game: AnyGameModule;
  /** WebSocket URL of the relay; null leaves only "Play on this device". */
  relayUrl: string | null;
  initialCode?: string | null | undefined;
  onCodeChange?(code: string | null): void;
  /**
   * 2B: moves the tab to the newest site version when that is safe (apps/web `moveSite`). Without
   * it, "Continue in new version" reloads the page as an update does today.
   */
  moveSite?: MoveSite | undefined;
  /** The version of the site this page was built as; the handoff of a move compares against it. */
  siteVersion?: string | undefined;
  /** Tests: the save store to use (default: the page's own, IndexedDB `games-saves`). */
  saveStore?: SaveStore | undefined;
  /** The address of the feedback server (docs/feedback.md). Without it nothing asks for feedback. */
  feedbackUrl?: string | null | undefined;
}

/** The room this browser was last in, per game, so the game page leads back to it without the link. */
const lastRoom = {
  key: (gameId: string) => `games:last:${gameId}`,
  get(gameId: string): string | null {
    try {
      return parseCode(localStorage.getItem(this.key(gameId)) ?? "");
    } catch {
      return null;
    }
  },
  set(gameId: string, code: string | null) {
    try {
      if (code) localStorage.setItem(this.key(gameId), code);
      else localStorage.removeItem(this.key(gameId));
    } catch {
      // storage unavailable: the invite link still works
    }
  },
};

const NAME_KEY = "games:name";
const storedName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};

export function GameShell({ feedbackUrl = null, ...props }: GameShellProps) {
  const { title, definition } = props.game;
  return (
    <FeedbackProvider
      url={feedbackUrl}
      game={{ id: definition.id, title }}
      version={props.siteVersion ?? "dev"}
    >
      <Shell {...props} />
    </FeedbackProvider>
  );
}

function Shell({
  game,
  relayUrl,
  initialCode,
  onCodeChange,
  moveSite,
  siteVersion,
  saveStore,
}: GameShellProps) {
  const gameId = game.definition.id;
  // Saves are for real-time games on the relay (the capture and the fence live in that runtime).
  const saves =
    isRealtimeModule(game) && relayUrl !== null && game.definition.saves !== undefined
      ? (game.definition as unknown as AnySaveGame)
      : null;
  const store = () => saveStore ?? sharedSaveStore();
  const fromLink = initialCode ? parseCode(initialCode) : null;
  // The move's handoff (spec "The move", step 7): read once, on the first render.
  const [handoff] = useState(() =>
    saves
      ? handoffOnLoad(sessionHandoffStorage(), gameId, siteVersion, Date.now())
      : ({ action: "none" } as const),
  );
  // Only on first render: later renders must not pick up a room entered in the meantime.
  const [remembered] = useState(() =>
    fromLink || handoff.action !== "none" ? null : lastRoom.get(gameId),
  );
  const initial = handoff.action !== "none" ? null : (fromLink ?? remembered);
  const [run, setRun] = useState<Run | null>(() =>
    initial && relayUrl
      ? { id: 0, name: "", op: { kind: "auto", code: initial }, stillOld: null }
      : null,
  );
  const [prefill, setPrefill] = useState(initialCode ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** The relay refused because this page is older than it (or it is being replaced): reload. */
  const [outdated, setOutdated] = useState(false);
  /** A world to show on top of the list in the lobby with "Still the old version". */
  const [stillOld, setStillOld] = useState<string | null>(
    handoff.action === "stillOld" ? handoff.worldId : null,
  );
  const [opening, setOpening] = useState(handoff.action === "open");
  const nextId = useRef(1);
  const [platform] = useState(readPlatform);

  const start = (name: string, op: Op) => {
    setError(null);
    setNotice(null);
    setOutdated(false);
    setStillOld(null);
    setRun({ id: nextId.current++, name, op, stillOld });
  };
  const startWorld = (name: string, world: WorldStart) => start(name, { kind: "world", world });

  // The move found this build as the newest site: open the new room from the world, no reload.
  // A newer site: the handoff opens it after the reload.
  const opened = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, from the handoff of this load
  useEffect(() => {
    if (handoff.action !== "open" || !saves || opened.current) return;
    opened.current = true;
    void (async () => {
      const outcome = await startContinue(store(), saves, handoff.worldId, {
        handoff: true,
        steal: true,
      });
      setOpening(false);
      if (!outcome.ok) {
        clearHandoff(sessionHandoffStorage(), gameId);
        setError(outcome.message);
        return;
      }
      startWorld(storedName().trim() || "Owner", outcome.start);
    })();
  }, []);

  /**
   * Forgets the remembered room first: the next page load decides from that key which site version
   * to use. This tab's "in a room" mark is already gone (see RoomMark); another tab's stays.
   */
  const reload = () => {
    lastRoom.set(gameId, null);
    prepareReload(gameId, localMarkStorage());
    // The "new version" screen of a move keeps its handoff and asks the site again.
    if (saves && moveSite && sessionHandoffStorage().get(`games:move:${gameId}`) !== null) {
      void moveSite().then(
        (result) => {
          if (result !== "switch") window.location.reload();
        },
        () => window.location.reload(),
      );
      return;
    }
    window.location.reload();
  };
  const exit = (message?: string, code?: string, left?: boolean, stale?: boolean) => {
    setRun(null);
    if (stale) {
      lastRoom.set(gameId, null);
      setOutdated(true);
      setError(null);
      setNotice(null);
      return;
    }
    if (left) {
      // A room you left on purpose is gone: do not offer its code again.
      setPrefill("");
      setError(null);
      setNotice("You left the game.");
      lastRoom.set(gameId, null);
      return;
    }
    lastRoom.set(gameId, null);
    // A remembered room that is gone (left, or expired) is forgotten quietly: nobody asked for it.
    if (code && code === remembered) return;
    setError(message ?? null);
    if (code) setPrefill(code);
  };

  /** Closes the room's screen but keeps the seat; the code is remembered so the entry leads back. */
  const pause = (code: string, message: string) => {
    setRun(null);
    setError(null);
    setNotice(message);
    setPrefill(code);
    lastRoom.set(gameId, code);
  };

  /** The move ended on this page: `current` opens a new room of the world here, `blocked` stays. */
  const moved = (worldId: string, result: Exclude<MoveResult, "switch">, name: string) => {
    if (result === "blocked") {
      clearHandoff(sessionHandoffStorage(), gameId);
      setRun(null);
      setError(null);
      setNotice(null);
      setPrefill("");
      setStillOld(worldId);
      return;
    }
    if (!saves) return;
    void (async () => {
      const outcome = await startContinue(store(), saves, worldId, { handoff: true, steal: true });
      if (!outcome.ok) {
        clearHandoff(sessionHandoffStorage(), gameId);
        setRun(null);
        setError(outcome.message);
        return;
      }
      startWorld(name, outcome.start);
    })();
  };

  // A room of a game with saves begins with a new world. In its lobby the owner picks another one.
  const worlds: EntryWorlds | undefined = saves
    ? {
        homeScreenHint: platform !== null && isIosOutsideStandalone(platform),
        stillOld: stillOld !== null,
        create: async (owner) => {
          const outcome = await startNewWorld(
            store(),
            saves,
            defaultWorldName(owner),
            generatorOf(game),
          );
          if (!outcome.ok) return outcome.message;
          startWorld(owner, outcome.start);
          return null;
        },
      }
    : undefined;

  if (run) {
    return (
      <Active
        key={run.id}
        game={game}
        relayUrl={relayUrl}
        run={run}
        store={saves ? store() : null}
        siteVersion={siteVersion}
        moveSite={moveSite}
        onExit={exit}
        onReload={reload}
        onPause={pause}
        onMoved={moved}
        {...(onCodeChange && { onCodeChange })}
      />
    );
  }
  return (
    <Entry
      title={game.title}
      description={game.description}
      online={relayUrl !== null}
      solo={game.definition.minPlayers === 1 && !game.lobby?.minPlayers}
      prefillCode={prefill}
      error={error}
      notice={notice}
      outdated={outdated}
      worlds={worlds}
      opening={opening}
      onReload={reload}
      onCreate={(name) => start(name, { kind: "create" })}
      onJoin={(name, code) => start(name, { kind: "join", code })}
      onLocal={(name) => start(name, { kind: "local" })}
    />
  );
}

/** The version of its generator, for the saves of a new world. */
const generatorOf = (game: AnyGameModule) =>
  isRealtimeModule(game) && game.generatorVersion !== undefined
    ? { generatorVersion: game.generatorVersion }
    : {};

/** Owns exactly one session, created when it mounts and destroyed when it unmounts. */
function Active({
  game,
  relayUrl,
  run,
  store,
  siteVersion,
  moveSite,
  onExit,
  onReload,
  onPause,
  onMoved,
  onCodeChange,
}: {
  game: GameShellProps["game"];
  relayUrl: string | null;
  run: Run;
  /** Set for a game with saves. */
  store: SaveStore | null;
  siteVersion: string | undefined;
  moveSite: MoveSite | undefined;
  onExit(message?: string, code?: string, left?: boolean, outdated?: boolean): void;
  onReload(): void;
  onPause(code: string, message: string): void;
  onMoved(worldId: string, result: Exclude<MoveResult, "switch">, name: string): void;
  onCodeChange?(code: string | null): void;
}) {
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
  const [session, setSession] = useState<Session<any, any, any> | null>(null);
  const [leaving, setLeaving] = useState<"busy" | "failed" | null>(null);
  const latest = useRef({ onExit, onPause, onCodeChange, onMoved });
  latest.current = { onExit, onPause, onCodeChange, onMoved };
  const leaver = useRef<ReturnType<typeof createLeaver> | null>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const roomCode = useRef<string | null>(null);
  /** The owner's world of this room (2B), once there is one. */
  const [world, setWorld] = useState<WorldController | null>(null);
  // Read on every render: a Start that makes a new world changes the bound world in place, and the
  // controller tells its listeners, so RoomMark writes the new world key. Null (a run with no
  // world) removes the key; undefined (no world on this page) leaves it alone.
  const worldId = useSyncExternalStore(
    (listener) => world?.subscribe(listener) ?? (() => {}),
    () => (world ? world.boundWorldId : undefined),
    () => undefined,
  );
  const worldRef = useRef<WorldController | null>(null);
  const wiringRef = useRef<WorldWiring | null>(null);
  /**
   * The save a Start goes on with, as the lobby shows it: `data` is null for a new world. Null when
   * nothing was picked on this page: then it is what a page reloaded in the lobby read.
   */
  const [picked, setPicked] = useState<{ data: Json | null } | null>(() =>
    run.op.kind === "world" ? { data: run.op.world.savedData } : null,
  );
  /** What the lobby may show of a save (2B, `watchLobbySave`). */
  const [lobbySave, setLobbySave] = useState<LobbySave>({ data: null, spent: false });
  /** The leave or the move finished: the world's lock goes back at once. */
  const finished = useRef(false);
  /** The move closed the old room: its mark and seat are gone, the page waits for the new one. */
  const [forgotten, setForgotten] = useState(false);
  const [ios] = useState(() => {
    const info = readPlatform();
    return info !== null && isIos(info);
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: `run` never changes for a mounted Active (it is keyed by run.id); the session must be created once
  useEffect(() => {
    const local = run.op.kind === "local";
    const online = !local && relayUrl !== null;
    const transport = () => (online ? webSocketTransport(relayUrl) : localTransport(new Hub()));
    // One storage object for the seat token and the "leaving" mark.
    const storage: TokenStorage | undefined = local ? undefined : browserStorage();
    const realtime = isRealtimeModule(game);
    // Saves: real-time games on the relay whose definition has them (2B).
    const saveGame =
      realtime && online && game.definition.saves !== undefined && store !== null
        ? (game.definition as unknown as AnySaveGame)
        : null;
    const worldOp = run.op.kind === "world" ? run.op.world : null;
    let cancelled = false;
    // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
    let current: Session<any, any, any> | null = null;
    // The world of this session (2B): the same wiring the real-session lifecycle test runs.
    const wiring =
      saveGame && store
        ? createWorldWiring({
            saveGame,
            store,
            session: () => current as unknown as WiringSession | null,
            runName: run.name,
            worldOp,
            marks: localMarkStorage(),
            // A `world` game keeps a recovery copy and autosaves (2C, decision 281).
            ...((game.definition as { world?: unknown }).world !== undefined && { recovery: {} }),
            leave: () => actionRef.current.plainLeave(),
            download: downloadFile,
            onController(controller) {
              worldRef.current = controller;
              setWorld(controller);
            },
          })
        : null;
    wiringRef.current = wiring;

    // The owner page's visibility: the background save asks the worker before the run stops.
    const ownerVisibility: Visibility = {
      visible: () => typeof document === "undefined" || document.visibilityState !== "hidden",
      subscribe(listener) {
        const on = () => {
          if (document.visibilityState === "hidden") worldRef.current?.onHidden();
          listener();
          // After the session posted `hidden: false`: the capture pause ends with it.
          if (document.visibilityState !== "hidden") worldRef.current?.onVisible();
        };
        document.addEventListener("visibilitychange", on);
        return () => document.removeEventListener("visibilitychange", on);
      },
    };

    // A test build joins with its own game version, so it never shares a room with a release page.
    // From the env check alone (the literal, so a release build folds it to false), not from what
    // the game registers: every page of a test build joins test-build rooms.
    const testBuild = process.env.NEXT_PUBLIC_TEST_TOOLS === "1";
    // Local play simulates in the page, so its host tool code is given here; online, the worker loads it.
    const localTools =
      process.env.NEXT_PUBLIC_TEST_TOOLS === "1" && !online && realtime
        ? game.hostTools
        : undefined;
    const s = realtime
      ? createRealtimeSession(game.definition, {
          transport: transport(),
          ...(testBuild && { testBuild }),
          ...(localTools && { tools: localTools }),
          ...(storage && { storage }),
          // The worker belongs to the session: it starts with the host role and ends with destroy/leave.
          // Local play leaves this out and simulates in the page.
          ...(online && { createSimulation: () => workerPort(game.createWorker()) }),
          ...(wiring && { ...wiring.sessionOptions, visibility: ownerVisibility }),
        })
      : createSession(game.definition, {
          transport: transport(),
          ...(testBuild && { testBuild }),
          ...(storage && { storage }),
        });
    current = s;
    setSession(s);
    if (realtime && online && storage) {
      leaver.current = createLeaver({ session: s, storage, transport, gameId: game.definition.id });
    }
    wiring?.start();
    const unwatchLobby = wiring && watchLobbySave(s, () => wiring.lobbySave(), setLobbySave);
    // Every page of a game with saves tells the room which device it is (2B d123).
    const meta = realtime && online && game.definition.saves !== undefined ? deviceMeta() : null;

    // Deferred so React 19 StrictMode's mount/unmount/mount never reaches the relay twice.
    const timer = setTimeout(async () => {
      const { op, name } = run;
      let resumed = false;
      try {
        if (op.kind !== "create" && op.kind !== "local" && op.kind !== "world") {
          // A leave whose answer was lost is finished before play resumes.
          if (realtime && online && storage && isLeaving(storage, game.definition.id, op.code)) {
            await finishLeave({
              transport: transport(),
              storage,
              gameId: game.definition.id,
              code: op.code,
            }).catch(() => {
              throw new LeavePending(op.code);
            });
            if (cancelled) return;
            if (op.kind === "auto") return latest.current.onExit(undefined, undefined, true);
          }
        }
        if (op.kind === "auto") {
          if (!s.hasSeat(op.code)) return latest.current.onExit(undefined, op.code);
          resumed = true;
          await s.resume(op.code);
        } else if (op.kind === "join") {
          // A seat kept by "Close for now" is taken back, not asked for again.
          if (realtime && s.hasSeat(op.code)) {
            resumed = true;
            await s.resume(op.code);
          } else await s.join(op.code, { name, ...(meta && { meta }) });
        } else if (op.kind === "world") {
          await s.create({ name, ...(meta && { meta }) });
          if (cancelled) return;
          // The same task: a reload before this repeats the move instead of losing the world.
          if (op.world.handoff) clearHandoff(sessionHandoffStorage(), game.definition.id);
          worldRef.current?.roomCreated(op.world.sizeBytes);
        } else await s.create({ name, ...(meta && { meta }) });
      } catch (error: unknown) {
        if (cancelled) return;
        if (error instanceof LeavePending) {
          return latest.current.onPause(
            error.code,
            "Could not finish leaving. Open the game again to try once more.",
          );
        }
        // A browser that cannot play is told so, even for a remembered room (which is otherwise
        // forgotten quietly): the message is OLD_BROWSER_TEXT, from the client.
        const old = (error as { code?: unknown } | null)?.code === "old-browser";
        const code =
          old || op.kind === "create" || op.kind === "local" || op.kind === "world"
            ? undefined
            : op.code;
        const message = old
          ? OLD_BROWSER_TEXT
          : error instanceof Error
            ? error.message
            : "Could not connect";
        latest.current.onExit(message, code, false, isOutdatedError(error, resumed));
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      unwatchLobby?.();
      leaver.current = null;
      s.destroy();
      // The teardown capture of `destroy` answers within a second; the world's lock waits for it.
      wiring?.dispose({ immediate: finished.current });
      worldRef.current = null;
      wiringRef.current = null;
    };
  }, []);

  /** The World part of the lobby: every way to another world, in the same room (decision 293). */
  const lobbyWorlds = useMemo((): LobbyWorlds | null => {
    const gameId = game.definition.id;
    if (!isRealtimeModule(game) || game.definition.saves === undefined || !store) return null;
    const saveGame = game.definition as unknown as AnySaveGame;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const swap = async (outcome: WorldOutcome): Promise<string | null> => {
      if (!outcome.ok) return outcome.message;
      const { start } = outcome;
      if (!wiringRef.current?.pickWorld(start)) return NOT_NOW;
      clearTimeout(timer);
      setPicked({ data: start.savedData });
      // The room shows what that world was made with. A new one begins with the settings of the game.
      const setup = start.info.setup ?? (start.envelope ? null : game.definition.defaultConfig);
      if (setup !== null) await sessionRef.current?.configure(setup).catch(() => {});
      return null;
    };
    return {
      pickedId: null,
      stillOld: run.stillOld,
      list: () => store.list(gameId),
      pick: async ({ worldId, sizeBytes }) =>
        swap(await startContinue(store, saveGame, worldId, { sizeBytes })),
      create: async () => {
        // A reloaded page came back by itself, without a name on the entry screen: the room knows it.
        const me = sessionRef.current?.getSnapshot().players.find((p) => p.isYou);
        const name = defaultWorldName(me?.name ?? run.name);
        return swap(await startNewWorld(store, saveGame, name, generatorOf(game)));
      },
      importFile: async (file) => swap(await startImport(store, saveGame, file)),
      rename(name) {
        const world = worldRef.current;
        if (world) world.setInfo({ ...world.info, name });
      },
      edited() {
        clearTimeout(timer);
        timer = setTimeout(() => void worldRef.current?.saveUnplayed().catch(() => {}), EDITED);
      },
      remove: ({ worldId }) => store.delete(gameId, worldId),
      async exportFile({ worldId }) {
        const file = await exportWorld(store, gameId, worldId, { game: saveGame });
        if (file.ok) downloadFile(file);
        return file.ok;
      },
    };
  }, [game, store, run]);
  /** Back in the lobby after a round: it goes on with the world that was played, or with a new one. */
  const onLobby = useCallback(async () => {
    const data = (await wiringRef.current?.keepWorld()) ?? null;
    if (data !== null) setPicked({ data });
    else await lobbyWorlds?.create();
  }, [lobbyWorlds]);
  const onRound = useCallback(() => setPicked({ data: null }), []);

  const code = useSyncCode(session);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `run` is constant for a mounted Active
  useEffect(() => {
    if (!code || run.op.kind === "local") return;
    lastRoom.set(game.definition.id, code);
    latest.current.onCodeChange?.(code);
    return () => latest.current.onCodeChange?.(null);
  }, [code]);

  roomCode.current = code;

  /** Real-time leave: done only when the relay removed the seat; "Close for now" while reconnecting. */
  const plainLeave = async () => {
    const active = leaver.current;
    const current = roomCode.current;
    if (!active) {
      session?.leave();
      return onExit(undefined, undefined, true);
    }
    setLeaving("busy");
    try {
      const result = await active.leave();
      if (result === "paused" && current) {
        return onPause(
          current,
          "Closed for now. Your seat is kept; open the game again to rejoin.",
        );
      }
      onExit(undefined, undefined, true);
    } catch (error) {
      setLeaving("failed");
      throw error;
    }
  };
  /** The owner of a world saves first (2B "Final capture"): the same leave, after the write. */
  const leave = async () => {
    const owner = worldRef.current;
    if (!owner) return plainLeave();
    const result = await finalizeLeave(owner, plainLeave);
    if (result === "done") finished.current = true;
  };
  const backToLobby = async () => {
    const owner = worldRef.current;
    if (!owner || !session) return;
    await finalizeBackToLobby(owner, () => session.backToLobby());
  };
  /**
   * The move (spec "The move"): stop play, wait for the write, close the old room, write the
   * handoff, forget the old room, then ask the site. `current` opens the new room here.
   */
  const move = async () => {
    const owner = worldRef.current;
    if (!owner || !session) return;
    const { result, worldId } = await finalizeMove(owner, async (worldId) => {
      await owner.announceMove();
      const snap = session.getSnapshot();
      if (snap.status === "connected") await session.leaveConfirmed().catch(() => {});
      writeHandoff(sessionHandoffStorage(), game.definition.id, {
        worldId,
        from: siteVersion ?? "",
        at: Date.now(),
      });
      lastRoom.set(game.definition.id, null);
      if (snap.code) {
        browserStorage().remove(seatKey(game.definition.id, snap.code));
        // Now, not when React gets to unmount the mark: the site asks about other rooms next.
        const marks = localMarkStorage();
        marks.remove(activeKey(game.definition.id, snap.code));
        marks.remove(worldKey(game.definition.id, snap.code));
      }
      latest.current.onCodeChange?.(null);
      setForgotten(true);
    });
    if (result !== "done" || worldId === null) return;
    finished.current = true;
    if (!moveSite) return onReload();
    const plan = await moveSite().catch((): MoveResult => "current");
    if (plan === "switch") return;
    latest.current.onMoved(worldId, plan, run.name);
  };
  // The page's world api: stable functions that read the latest closures.
  const actionRef = useRef({ leave, backToLobby, move, plainLeave });
  actionRef.current = { leave, backToLobby, move, plainLeave };
  const actions = useMemo(
    () => ({
      saveAndLeave: () => actionRef.current.leave(),
      newRoomFromLastSave: () => actionRef.current.move(),
      backToLobby: () => actionRef.current.backToLobby(),
    }),
    [],
  );
  const onMoveOffer = useCallback(() => void actionRef.current.move().catch(() => {}), []);
  useFeedbackRoom({
    room: () => {
      const snap = session?.getSnapshot();
      if (!snap?.phase) return null;
      const { isOwner, players, phase } = snap;
      return { owner: isOwner, players: players.length, phase, online: run.op.kind !== "local" };
    },
    save: async () => {
      const file = await worldRef.current?.backupNow();
      return file ? new Blob([new Uint8Array(file.bytes)], { type: file.mime }) : null;
    },
  });

  if (leaving && leaver.current) {
    const retry = () => {
      const current = roomCode.current;
      if (!current) return;
      setLeaving("busy");
      leaver.current
        ?.retry(current)
        .then(() => onExit(undefined, undefined, true))
        .catch(() => setLeaving("failed"));
    };
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <section className={`${cardClass} narrow flex flex-col gap-3`}>
          {leaving === "busy" ? (
            <p role="status">Leaving...</p>
          ) : (
            <>
              <p role="alert">Could not reach the game to leave. Your seat is still kept.</p>
              <Button variant="primary" onClick={retry}>
                Try again
              </Button>
              <Button
                onClick={() =>
                  roomCode.current &&
                  onPause(
                    roomCode.current,
                    "Closed for now. Opening the game again finishes leaving.",
                  )
                }
              >
                Close for now
              </Button>
            </>
          )}
        </section>
      </div>
    );
  }
  if (!session) return null;
  const inner = (
    <>
      <Room
        game={game}
        session={session}
        onExit={(left) => onExit(undefined, undefined, left)}
        onReload={onReload}
        chat={run.op.kind !== "local"}
        {...(leaver.current && { onLeave: leave })}
      />
      {/* One notice for every game, turn-based or real-time, over whatever the room shows. */}
      <UpdateNoticeFor session={session} {...(world && { onMove: onMoveOffer })} />
      <Awake session={session} />
      {/* Local (single-device) play has no relay and nothing to update under: no mark. */}
      {run.op.kind !== "local" && !forgotten && (
        <RoomMark session={session} gameId={game.definition.id} worldId={worldId} />
      )}
      {world && (
        <>
          <WorldSlips controller={world} theme={game.ownerTheme} />
          <WorldWatchers session={session} controller={world} onRound={onRound} onLobby={onLobby} />
        </>
      )}
    </>
  );
  const room =
    world && lobbyWorlds ? (
      <WorldSaveProvider
        controller={world}
        worlds={lobbyWorlds}
        ios={ios}
        savedData={picked ? picked.data : lobbySave.spent ? null : lobbySave.data}
        actions={actions}
      >
        {inner}
      </WorldSaveProvider>
    ) : (
      inner
    );
  // Test tools (cheats): the literal check keeps the gate, and the panel it loads, out of a release.
  if (process.env.NEXT_PUBLIC_TEST_TOOLS === "1" && game.testTools) {
    return (
      <ToolsAround game={game} session={session}>
        {room}
      </ToolsAround>
    );
  }
  return room;
}

/** Feeds the test tools gate what it reads from the session: seat, the page's copy of the game, tick. */
function ToolsAround({
  game,
  session,
  children,
}: {
  game: GameShellProps["game"];
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
  session: Session<any, any, any> & ToolSession;
  children: ReactNode;
}) {
  const snap = useSession(session);
  const round = isRealtimeModule(game)
    ? (snap.view as { game: { game: unknown; tick: number } | null } | null)?.game
    : null;
  return (
    <TestToolsGate
      game={game}
      session={session}
      me={snap.me}
      world={round ? round.game : snap.view}
      tick={round?.tick ?? null}
    >
      {children}
    </TestToolsGate>
  );
}

/**
 * What the owner's page watches while it has a world: the relay's drain (one `release` capture per
 * drain, play goes on) and, while the world runs, the browser's unsaved-changes warning (best
 * effort; the background save is the real protection). Renders nothing.
 */
function WorldWatchers({
  session,
  controller,
  onRound,
  onLobby,
}: {
  // biome-ignore lint/suspicious/noExplicitAny: generic over every game
  session: Session<any, any, any>;
  controller: WorldController;
  /** A round began. */
  onRound(): void;
  /** It is over, and the room is back in the lobby. */
  onLobby(): Promise<void>;
}) {
  const snap = useSession(session);
  useEffect(() => {
    controller.onDrain(snap.drainAt);
  }, [controller, snap.drainAt]);
  const lobby = snap.phase === "lobby" && snap.isOwner && snap.closed === null;
  // Only a round this page saw: a page that is reloaded in the lobby finds its world by itself.
  const played = useRef(false);
  useEffect(() => {
    if (snap.phase === "playing" || snap.phase === "ended") {
      if (!played.current) onRound();
      played.current = true;
    } else if (lobby && played.current) {
      played.current = false;
      void onLobby();
    }
  }, [snap.phase, lobby, onRound, onLobby]);
  // A world nobody played in is made with what the lobby says now. After that it keeps what it has.
  const fresh = (snap.roomMeta as { saveBytes?: unknown } | null)?.saveBytes === null;
  const { config } = snap;
  useEffect(() => {
    if (!lobby || !fresh || config === null) return;
    const { info } = controller;
    if (JSON.stringify(info.setup) === JSON.stringify(config)) return;
    controller.setInfo({ ...info, setup: config });
  }, [controller, lobby, fresh, config]);
  const running = snap.isOwner && snap.phase === "playing" && snap.closed === null;
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);
  return null;
}

/**
 * A phone does not lock its screen while somebody is in a room, in the lobby and in the round: that would
 * end their connection, and for the owner of a real-time game the whole room stops. Renders nothing.
 */
// biome-ignore lint/suspicious/noExplicitAny: generic over every game
function Awake({ session }: { session: Session<any, any, any> }) {
  const { closed } = useSession(session);
  useStayAwake(closed === null);
  return null;
}

/**
 * Keeps the "in a live room" mark (see room-mark.ts) while the session has a room that is not
 * closed. Renders nothing. Unmounting (leave, back to the entry screen) removes the mark too.
 * The owner of a world also writes the world key, so a reload of the page finds its world.
 */
function RoomMark({
  session,
  gameId,
  worldId,
}: {
  // biome-ignore lint/suspicious/noExplicitAny: generic over every game
  session: Session<any, any, any>;
  gameId: string;
  worldId?: string | null | undefined;
}) {
  const snap = useSession(session);
  const code = snap.code;
  const active = code !== null && !snap.closed;
  useEffect(() => {
    if (!active || code === null) return;
    const storage = localMarkStorage();
    sweepRoomMarks(storage, gameId, { now: Date.now(), keep: code });
    const mark = createActiveMark(
      storage,
      {
        now: () => Date.now(),
        setTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
      },
      gameId,
      code,
      worldId === undefined ? {} : { worldId },
    );
    mark.start();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") mark.touch();
    };
    const onHide = () => mark.touch();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
      // The world key goes only when this page's seat is really gone (`seatGone`: left, kicked,
      // room closed, or the token forgotten). A close that keeps the seat (`replaced` by another
      // tab, `outdated`, `game-mismatch`) or "Close for now" keeps it for the tab that resumes.
      mark.stop({
        roomOver: seatGone(
          session.getSnapshot().closed,
          storage.get(seatKey(gameId, code)) !== null,
        ),
      });
    };
  }, [active, gameId, code, worldId, session]);
  return null;
}

/** The shell's "new version is out" notice for one session. */
function UpdateNoticeFor({
  session,
  onMove,
}: {
  // biome-ignore lint/suspicious/noExplicitAny: generic over every game
  session: Session<any, any, any>;
  onMove?: () => void;
}) {
  const { drainAt } = useSession(session);
  return <UpdateNotice drainAt={drainAt} serverNow={session.serverNow} onMove={onMove} />;
}

/**
 * A refusal that only a newer page fixes: the relay is being replaced, speaks a newer protocol, or
 * runs another game version than this page (a tagged resume, R3-M7: the seat token is kept).
 */
function isOutdatedError(error: unknown, resumed: boolean): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "draining" || code === "unsupported-version") return true;
  // Only a resume (this page's own seat) says the page is the old one. A join or a create that is
  // refused for the game's version may be a newer page meeting an older room: reloading loops.
  return code === "game-mismatch" && resumed;
}

/** A leave that did not finish; its mark stays in storage for the next open. */
class LeavePending extends Error {
  constructor(readonly code: string) {
    super("Leave not finished");
  }
}

/** The room code of a session, as state, without calling useSession on a null session. */
// biome-ignore lint/suspicious/noExplicitAny: generic over every game
function useSyncCode(session: Session<any, any, any> | null): string | null {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    if (!session) return;
    const update = () => setCode(session.getSnapshot().code);
    update();
    return session.subscribe(update);
  }, [session]);
  return code;
}
