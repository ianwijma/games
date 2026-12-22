"use client";
import { createSession, type Session } from "@games/game";
import { browserStorage, localTransport, type TokenStorage, webSocketTransport } from "@games/net";
import { createRealtimeSession, workerPort } from "@games/realtime";
import { Hub } from "@games/relay-core";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { parseCode } from "./code";
import { Entry, OLD_BROWSER_TEXT } from "./Entry";
import { createLeaver, finishLeave, isLeaving } from "./leave";
import { Room } from "./Room";
import { createActiveMark, localMarkStorage, prepareReload, sweepRoomMarks } from "./room-mark";
import { TestToolsGate } from "./tools/Gate";
import type { ToolSession } from "./tools/types";
import { type AnyGameModule, isRealtimeModule } from "./types";
import { UpdateNotice } from "./UpdateNotice";
import { Button, cardClass } from "./ui";
import { useSession } from "./useSession";

/** The bundler replaces `process.env.NEXT_PUBLIC_TEST_TOOLS`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

type Op =
  | { kind: "create" }
  | { kind: "join"; code: string }
  /** Resume if a seat is stored for the code, otherwise show the join form with the code filled in. */
  | { kind: "auto"; code: string }
  | { kind: "local" };

interface Run {
  id: number;
  name: string;
  op: Op;
}

export interface GameShellProps {
  game: AnyGameModule;
  /** WebSocket URL of the relay; null leaves only "Play on this device". */
  relayUrl: string | null;
  initialCode?: string | null | undefined;
  onCodeChange?(code: string | null): void;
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

export function GameShell({ game, relayUrl, initialCode, onCodeChange }: GameShellProps) {
  const gameId = game.definition.id;
  const fromLink = initialCode ? parseCode(initialCode) : null;
  // Only on first render: later renders must not pick up a room entered in the meantime.
  const [remembered] = useState(() => (fromLink ? null : lastRoom.get(gameId)));
  const initial = fromLink ?? remembered;
  const [run, setRun] = useState<Run | null>(() =>
    initial && relayUrl ? { id: 0, name: "", op: { kind: "auto", code: initial } } : null,
  );
  const [prefill, setPrefill] = useState(initialCode ?? "");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** The relay refused because this page is older than it (or it is being replaced): reload. */
  const [outdated, setOutdated] = useState(false);
  const nextId = useRef(1);

  const start = (name: string, op: Op) => {
    setError(null);
    setNotice(null);
    setOutdated(false);
    setRun({ id: nextId.current++, name, op });
  };
  /**
   * Forgets the remembered room first: the next page load decides from that key which site version
   * to use. This tab's "in a room" mark is already gone (see RoomMark); another tab's stays.
   */
  const reload = () => {
    lastRoom.set(gameId, null);
    prepareReload(gameId, localMarkStorage());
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

  if (run) {
    return (
      <Active
        key={run.id}
        game={game}
        relayUrl={relayUrl}
        run={run}
        onExit={exit}
        onReload={reload}
        onPause={pause}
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
      onReload={reload}
      onCreate={(name) => start(name, { kind: "create" })}
      onJoin={(name, code) => start(name, { kind: "join", code })}
      onLocal={(name) => start(name, { kind: "local" })}
    />
  );
}

/** Owns exactly one session, created when it mounts and destroyed when it unmounts. */
function Active({
  game,
  relayUrl,
  run,
  onExit,
  onReload,
  onPause,
  onCodeChange,
}: {
  game: GameShellProps["game"];
  relayUrl: string | null;
  run: Run;
  onExit(message?: string, code?: string, left?: boolean, outdated?: boolean): void;
  onReload(): void;
  onPause(code: string, message: string): void;
  onCodeChange?(code: string | null): void;
}) {
  // biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
  const [session, setSession] = useState<Session<any, any, any> | null>(null);
  const [leaving, setLeaving] = useState<"busy" | "failed" | null>(null);
  const latest = useRef({ onExit, onPause, onCodeChange });
  latest.current = { onExit, onPause, onCodeChange };
  const leaver = useRef<ReturnType<typeof createLeaver> | null>(null);
  const roomCode = useRef<string | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `run` never changes for a mounted Active (it is keyed by run.id); the session must be created once
  useEffect(() => {
    const local = run.op.kind === "local";
    const online = !local && relayUrl !== null;
    const transport = () => (online ? webSocketTransport(relayUrl) : localTransport(new Hub()));
    // One storage object for the seat token and the "leaving" mark.
    const storage: TokenStorage | undefined = local ? undefined : browserStorage();
    const realtime = isRealtimeModule(game);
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
        })
      : createSession(game.definition, {
          transport: transport(),
          ...(testBuild && { testBuild }),
          ...(storage && { storage }),
        });
    setSession(s);
    if (realtime && online && storage) {
      leaver.current = createLeaver({ session: s, storage, transport, gameId: game.definition.id });
    }

    // Deferred so React 19 StrictMode's mount/unmount/mount never reaches the relay twice.
    let cancelled = false;
    const timer = setTimeout(async () => {
      const { op, name } = run;
      try {
        if (op.kind !== "create" && op.kind !== "local") {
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
          await s.resume(op.code);
        } else if (op.kind === "join") {
          // A seat kept by "Close for now" is taken back, not asked for again.
          if (realtime && s.hasSeat(op.code)) await s.resume(op.code);
          else await s.join(op.code, { name });
        } else await s.create({ name });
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
        const code = old || op.kind === "create" || op.kind === "local" ? undefined : op.code;
        const message = old
          ? OLD_BROWSER_TEXT
          : error instanceof Error
            ? error.message
            : "Could not connect";
        latest.current.onExit(message, code, false, isOutdatedError(error));
      }
    }, 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      leaver.current = null;
      s.destroy();
    };
  }, []);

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
  const leave = async () => {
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
        return onPause(current, "Closed for now. Your seat is kept; open the game to rejoin.");
      }
      onExit(undefined, undefined, true);
    } catch (error) {
      setLeaving("failed");
      throw error;
    }
  };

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
  const room = (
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
      <UpdateNoticeFor session={session} />
      {/* Local (single-device) play has no relay and nothing to update under: no mark. */}
      {run.op.kind !== "local" && <RoomMark session={session} gameId={game.definition.id} />}
    </>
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
 * Keeps the "in a live room" mark (see room-mark.ts) while the session has a room that is not
 * closed. Renders nothing. Unmounting (leave, back to the entry screen) removes the mark too.
 */
// biome-ignore lint/suspicious/noExplicitAny: generic over every game
function RoomMark({ session, gameId }: { session: Session<any, any, any>; gameId: string }) {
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
      mark.stop();
    };
  }, [active, gameId, code]);
  return null;
}

/** The shell's "new version is out" notice for one session. */
// biome-ignore lint/suspicious/noExplicitAny: generic over every game
function UpdateNoticeFor({ session }: { session: Session<any, any, any> }) {
  const { drainAt } = useSession(session);
  return <UpdateNotice drainAt={drainAt} serverNow={session.serverNow} />;
}

/** A refusal that only a newer page fixes: the relay is being replaced, or speaks a newer protocol. */
function isOutdatedError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "draining" || code === "unsupported-version";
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
