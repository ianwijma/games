"use client";
import { GameError, type Session } from "@games/game";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chat } from "./Chat";
import { inviteLink } from "./code";
import { copyText } from "./copy";
import { minPlayersFor, playersNeeded, seatLayout, startLabel } from "./lobby";
import type { LobbySave } from "./lobby-save";
import { OwnerSlip } from "./OwnerSlips";
import { ownerClosed, ownerClosedText, ownerClosedTitle, ownerScreen } from "./owner";
import { leaveLabel, RealtimePlay } from "./RealtimePlay";
import { SoundToggle } from "./SoundToggle";
import { type AnyGameModule, isRealtimeModule } from "./types";
import { Button, cardClass } from "./ui";
import { useSession } from "./useSession";
import { useWorldSave } from "./world-context";
import { formatSize, MOVED_TEXT, MOVED_TITLE } from "./worlds";

// biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
type AnySession = Session<any, any, any>;
type AnyGame = AnyGameModule;

const messageOf = (error: unknown) =>
  error instanceof GameError || error instanceof Error ? error.message : "Something went wrong";

const closedText: Record<string, string> = {
  kicked: "You were removed from the game.",
  replaced: "This game was opened in another tab, so this one was disconnected.",
  "room-closed": "The room was closed.",
  left: "You left the game.",
  "resume-failed": "Could not get your seat back. The room may have expired.",
  error: "The connection failed.",
};

/** A seat kicked while it was still waiting for the owner's let-in was refused, not removed. */
export const refusedText = "The owner didn't let you in this time.";

/** The closed screen's words: `refused` (kicked while pending) changes only the `kicked` text. */
export const closedMessage = (reason: string, message?: string, refused = false) =>
  reason === "kicked" && refused
    ? refusedText
    : (closedText[reason] ?? message ?? "The game has ended.");

/** Closed because a newer version replaced the relay, or refused to reconnect an old page: reloading is the way on. */
export const isUpdateClose = (reason: string, why?: string) =>
  why === "update" || reason === "outdated";

export function Closed({
  reason,
  message,
  why,
  code,
  fixed = false,
  isOwner = false,
  refused = false,
  moved = false,
  onExit,
  onReload,
  onMove,
}: {
  reason: string;
  /** The owner closed the room by moving the world to a new version (2B): guests ask for a new code. */
  moved?: boolean;
  /** The owner of a world: "Continue in new version" after an update close. */
  onMove?: (() => void) | undefined;
  /** The seat was still waiting for the owner's let-in when it was kicked: a refusal. */
  refused?: boolean;
  message?: string | undefined;
  why?: string | undefined;
  /** With `reason: "resume-failed"`: the relay's refusal (`room-not-found` or `bad-token`). */
  code?: string | undefined;
  /** The game has `owner: "fixed"`: the owner's closed worlds get their own words. */
  fixed?: boolean;
  /** This device is the room's owner. */
  isOwner?: boolean;
  onExit(): void;
  /** Forgets the room, then reloads the page. Without it an update close offers "Back to start". */
  onReload?: (() => void) | undefined;
}) {
  const worldClosed = isUpdateClose(reason, why)
    ? null
    : ownerClosed(fixed, isOwner, reason, why, code);
  if (worldClosed === "left" && moved) {
    return (
      <div className={`${cardClass} narrow flex flex-col gap-3`} role="alert">
        <h1 className="text-xl">{MOVED_TITLE}</h1>
        <p>{MOVED_TEXT}</p>
        <Button variant="primary" onClick={() => onExit()}>
          Back to start
        </Button>
      </div>
    );
  }
  if (worldClosed) {
    return (
      <div className={`${cardClass} narrow flex flex-col gap-3`} role="alert">
        <h1 className="text-xl">{ownerClosedTitle[worldClosed]}</h1>
        <p>{ownerClosedText[worldClosed]}</p>
        <Button variant="primary" onClick={() => onExit()}>
          Back to start
        </Button>
      </div>
    );
  }
  if (onReload && isUpdateClose(reason, why)) {
    return (
      <div className={`${cardClass} narrow flex flex-col gap-3`} role="alert">
        <h1 className="text-xl">New version</h1>
        <p>
          {reason === "outdated"
            ? "A new version is out. Reload to keep playing."
            : "A new version is out. This room was closed."}
        </p>
        {onMove && (
          <Button variant="primary" onClick={onMove}>
            Continue in new version
          </Button>
        )}
        <Button variant={onMove ? "secondary" : "primary"} onClick={onReload}>
          Reload
        </Button>
      </div>
    );
  }
  return (
    <div className={`${cardClass} narrow flex flex-col gap-3`} role="alert">
      <h1 className="text-xl">{reason === "kicked" && refused ? "Not let in" : "Disconnected"}</h1>
      <p>{closedMessage(reason, message, refused)}</p>
      <Button variant="primary" onClick={() => onExit()}>
        Back to start
      </Button>
    </div>
  );
}

type CopyState = "idle" | "done" | "failed";

function useCopy(text: string) {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const copy = () => {
    void copyText(text).then((ok) => {
      setState(ok ? "done" : "failed");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setState("idle"), ok ? 1500 : 3000);
    });
  };
  return [state, copy] as const;
}

function CopyButton({ label, text }: { label: string; text: string }) {
  const [state, copy] = useCopy(text);
  return (
    <Button size="small" onClick={copy} aria-live="polite">
      {state === "done" ? "Copied" : state === "failed" ? "Could not copy" : label}
    </Button>
  );
}

export function Room({
  game,
  session,
  onExit,
  onLeave,
  onReload,
  chat = true,
  lobbySave,
}: {
  /** The save read for a room reloaded in the lobby, and whether a save is still used (2B). */
  lobbySave?: LobbySave;
  game: AnyGame;
  session: AnySession;
  onExit(left?: boolean): void;
  /** Forgets the remembered room and reloads the page (the closed screen after an update). */
  onReload?(): void;
  /** False for play on one device, where there is nobody to talk to. */
  chat?: boolean;
  /**
   * Real-time rooms: leave (or close for now while reconnecting). Resolves when the shell has
   * handled it, rejects when the relay could not be reached; the shell shows what to do then.
   */
  onLeave?(): Promise<void>;
}) {
  const snap = useSession(session);
  // Remembers that this seat waited for the owner's let-in: a kick then is the owner's refusal.
  const wasPending = useRef(false);
  if ((snap.view as { pending?: unknown } | null | undefined)?.pending) wasPending.current = true;
  else if (!snap.closed) wasPending.current = false;
  // The owner's move closes the room with a view that said so; the flag outlives the close.
  const movedRoom = useRef(false);
  const roomMeta = snap.roomMeta as { saveBytes?: number | null; moved?: boolean } | null;
  if (roomMeta?.moved === true) movedRoom.current = true;
  const world = useWorldSave();
  // A Continue room's lobby shows what the game makes of the loaded save (owner's page only).
  const savedData = lobbySave?.spent ? null : (world?.savedData ?? lobbySave?.data ?? null);
  const saved = useMemo(
    () =>
      savedData !== null && isRealtimeModule(game) && game.savedLobby
        ? game.savedLobby(savedData)
        : undefined,
    [game, savedData],
  );
  // The game's Settings reports a draft that cannot start (2C): Start stays disabled meanwhile.
  const [settingsBlock, setSettingsBlock] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [chatSlot, setChatSlot] = useState<HTMLElement | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showError = useCallback((error: unknown) => {
    setToast(messageOf(error));
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const act = useCallback(
    (action: unknown) =>
      session.act(action).catch((error: unknown) => {
        showError(error);
        throw error;
      }),
    [session, showError],
  );
  const backToLobby = useCallback(
    () =>
      session.backToLobby().catch((error: unknown) => {
        showError(error);
        throw error;
      }),
    [session, showError],
  );
  const quiet = (promise: Promise<void>) => promise.catch(showError);

  if (snap.closed) {
    return (
      <Closed
        reason={snap.closed.reason}
        message={snap.closed.message}
        why={snap.closed.why}
        code={snap.closed.code}
        fixed={game.definition.owner === "fixed"}
        isOwner={snap.isOwner}
        refused={wasPending.current}
        moved={movedRoom.current}
        onMove={world ? () => void world.newRoomFromLastSave() : undefined}
        onExit={onExit}
        onReload={onReload}
      />
    );
  }
  if (snap.code === null || snap.phase === null) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <p role="status" className="pill">
          Connecting...
        </p>
        <Button onClick={() => onExit()}>Cancel</Button>
      </div>
    );
  }

  const realtime = isRealtimeModule(game);
  const turnGame = isRealtimeModule(game) ? null : game;
  const leave =
    realtime && onLeave
      ? () => void onLeave().catch(() => {})
      : () => {
          session.leave();
          onExit(true);
        };
  // A fixed-owner game: over the frozen table, "Waiting for (owner)…" with the relay's countdown,
  // "(Owner) is back, loading the world", or (the owner's own) "The world could not be loaded.".
  const failed = realtime && snap.view?.loadFailed === true;
  const screen = ownerScreen(
    snap.fixedOwner,
    snap.me,
    failed,
    realtime && snap.view?.ownerLoading === true,
  );
  const ownerSlip = (
    <OwnerSlip
      screen={screen}
      ownerName={snap.players.find((p) => p.isOwner)?.name ?? "the owner"}
      deadline={snap.fixedOwner?.deadline ?? null}
      serverNow={session.serverNow}
      leaveText={realtime ? leaveLabel(snap.status) : "Leave"}
      onLeave={leave}
      message={realtime ? snap.view?.loadMessage : undefined}
      lost={realtime && snap.view?.saveLost !== undefined}
      own={snap.fixedOwner !== null && snap.fixedOwner.creator === snap.me}
      onRetry={() => (session as { retryLoad?(): void }).retryLoad?.()}
      theme={game.ownerTheme}
    />
  );
  if (realtime && onLeave && (snap.phase === "playing" || snap.phase === "ended")) {
    return (
      <>
        <RealtimePlay
          game={game}
          // biome-ignore lint/suspicious/noExplicitAny: the session is the real-time one for a real-time module
          session={session as any}
          // biome-ignore lint/suspicious/noExplicitAny: the view is the real-time view for a real-time module
          snap={snap as any}
          leave={onLeave}
        />
        {ownerSlip}
      </>
    );
  }

  const away = snap.players.filter((p) => !p.connected && !p.isYou).map((p) => p.name);
  const you = snap.players.find((p) => p.isYou);
  const owner = snap.players.find((p) => p.isOwner);
  const ownerName = owner?.name ?? "the owner";
  const { minPlayers, maxPlayers } = game.definition;
  const reconnecting = snap.status === "reconnecting";
  const guests = snap.players.filter((p) => !p.isOwner);
  const readyCount = guests.filter((p) => p.ready).length;
  const minNeeded = minPlayersFor(
    minPlayers,
    game.lobby,
    snap.config,
    game.definition.defaultConfig,
  );
  const needed = playersNeeded(snap.players, minNeeded, realtime);
  const openSeat = snap.config === null ? null : (game.lobby?.openSeat?.(snap.config) ?? null);

  let lobbyStatus: string;
  if (needed > 0) {
    lobbyStatus =
      needed === 1 ? "Waiting for another player" : `Waiting for ${needed} more players`;
  } else if (snap.isOwner) {
    const waiting = guests.filter((p) => !p.ready);
    lobbyStatus =
      waiting.length === 0
        ? openSeat?.hint && guests.length === 0
          ? openSeat.hint
          : "Everyone's ready"
        : waiting.length === 1 && guests.length === 1
          ? `${waiting[0]?.name} isn't ready yet`
          : `${readyCount} of ${guests.length} ready`;
  } else if (you) {
    lobbyStatus = you.ready ? `Ready · waiting for ${ownerName}` : `Tell ${ownerName} you're ready`;
  } else {
    lobbyStatus = `Waiting for ${ownerName} to start`;
  }
  const { open: openSeats, compact } = seatLayout(maxPlayers, snap.players.length, game.lobby);

  return (
    <div className="with-chat">
      <div className="room-main relative flex flex-1 flex-col gap-3">
        {(reconnecting || away.length > 0) && (
          <div className="notice-slot">
            <p role="status" className="pill warn">
              {reconnecting ? "Reconnecting…" : `${away.join(", ")} disconnected`}
            </p>
          </div>
        )}

        {snap.phase === "lobby" ? (
          <>
            <div className="flex flex-col items-center gap-2 text-center">
              <h1 className="felt-label nowrap">{game.title} · lobby</h1>
              <div className="plaque">
                <small>Invite code</small>
                <strong>{snap.code}</strong>
              </div>
              <div className="row center">
                <CopyButton label="Copy code" text={snap.code} />
                <CopyButton
                  label="Copy link"
                  text={
                    typeof location === "undefined"
                      ? snap.code
                      : inviteLink(location.href, snap.code)
                  }
                />
              </div>
            </div>

            <div className="lobby">
              <section className="printed">
                <div className="felt-label mb-3">Players</div>
                <ul
                  className={`seats${compact ? " compact" : ""}`}
                  // biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics when list-style is none
                  role="list"
                  aria-label="Players"
                >
                  {snap.players.map((p, i) => (
                    <li key={p.id} className="seat">
                      <div
                        className={`token${p.connected ? "" : " away"}`}
                        style={{ "--c": `var(--p${(i % 4) + 1})` } as CSSProperties}
                        aria-hidden="true"
                      >
                        {Array.from(p.name)[0]?.toUpperCase() ?? "?"}
                      </div>
                      <span
                        className="sr-only"
                        role="img"
                        aria-label={p.connected ? "connected" : "disconnected"}
                      />
                      <span className="tag">
                        <span className="name">{p.name}</span>
                        {(p.isYou || !p.connected) && (
                          <span className="suffix">
                            {p.isYou && (
                              <span>
                                <span className="sep"> · </span>you
                              </span>
                            )}
                            {!p.connected && (
                              <span>
                                <span className="sep"> · </span>away
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                      {p.isOwner ? (
                        <span className="state host">Host</span>
                      ) : (
                        <span className={`state${p.ready ? "" : " wait"}`}>
                          {p.ready ? "✓ Ready" : "Not ready"}
                        </span>
                      )}
                    </li>
                  ))}
                  {Array.from({ length: openSeats }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: open seats are interchangeable
                    <li key={`open-${i}`} className="seat" aria-hidden="true">
                      {openSeat ? (
                        <>
                          <div className="token filler">{"\u{1F916}"}</div>
                          <span className="tag">
                            <span className="name">{openSeat.label}</span>
                          </span>
                        </>
                      ) : (
                        <>
                          <div className="token empty">+</div>
                          <span className="tag">Open</span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
                {openSeat?.hint && openSeats > 0 && openSeat.hint !== lobbyStatus && (
                  <p className="muted mt-3">{openSeat.hint}</p>
                )}
              </section>

              {game.Settings && snap.config !== null && (
                <section className="paper slip">
                  <fieldset className="flex flex-col gap-2" disabled={!snap.isOwner}>
                    <legend>Settings</legend>
                    <game.Settings
                      config={snap.config}
                      disabled={!snap.isOwner}
                      onChange={(config: unknown) => quiet(session.configure(config))}
                      roomMeta={roomMeta}
                      onBlock={setSettingsBlock}
                      {...(isRealtimeModule(game) &&
                        game.savedLobby && {
                          seats: snap.players.map((p) => ({
                            id: p.id,
                            name: p.name,
                            ...(p.device !== undefined && { device: p.device }),
                            ...(p.isOwner && { isOwner: true }),
                          })),
                          ...(saved !== undefined && { saved }),
                        })}
                    />
                    {!snap.isOwner && <p className="muted">Only {ownerName} can change these.</p>}
                  </fieldset>
                </section>
              )}

              {(roomMeta !== null && "saveBytes" in roomMeta) || world ? (
                <section className="paper slip">
                  <fieldset className="flex flex-col gap-2">
                    <legend>World</legend>
                    {roomMeta !== null && "saveBytes" in roomMeta && (
                      <p role="status" data-testid="world-save-size">
                        Save size: {formatSize(roomMeta.saveBytes)}
                      </p>
                    )}
                    {world && snap.isOwner && (
                      <div className="row">
                        <Button onClick={() => void world.saveAndLeave().catch(() => {})}>
                          Save and leave
                        </Button>
                        <Button
                          disabled={typeof roomMeta?.saveBytes !== "number"}
                          onClick={() => void world.newRoomFromLastSave().catch(() => {})}
                        >
                          New room from last save
                        </Button>
                      </div>
                    )}
                  </fieldset>
                </section>
              ) : null}

              <section className="paper slip">
                <fieldset className="flex flex-col gap-2">
                  <legend>On this device</legend>
                  <SoundToggle />
                  {game.Preferences && <game.Preferences />}
                </fieldset>
              </section>
            </div>

            <p className="pill self-center" role="status">
              {lobbyStatus}
            </p>

            <div className="row actions sticky-bar mt-auto">
              <Button variant="danger" onClick={leave}>
                {realtime ? leaveLabel(snap.status) : "Leave"}
              </Button>
              <span className="grow" />
              {you && !snap.isOwner && (
                <Button
                  variant={you.ready ? "secondary" : "primary"}
                  aria-pressed={you.ready}
                  onClick={() => quiet(session.setReady(!you.ready))}
                >
                  {you.ready ? "Undo ready" : "I'm ready"}
                </Button>
              )}
              {!you && <p className="pill">The game is full; you are watching.</p>}
              {snap.isOwner && (
                <Button
                  variant="primary"
                  disabled={needed > 0 || settingsBlock !== null}
                  onClick={() => quiet(session.start())}
                >
                  {startLabel(needed, minNeeded)}
                </Button>
              )}
              {/* On a phone the closed chat's button is one of this row (Chat's `fabSlot`). */}
              {chat && <span ref={setChatSlot} className="chat-slot" />}
            </div>
          </>
        ) : (
          <>
            <div
              className={`stage flex flex-1 flex-col justify-center gap-4${reconnecting ? " dimmed" : ""}`}
              inert={reconnecting}
            >
              {turnGame && (
                <turnGame.Board
                  view={snap.view}
                  me={snap.me}
                  players={snap.players}
                  config={snap.config}
                  phase={snap.phase}
                  isOwner={snap.isOwner}
                  act={act}
                  backToLobby={backToLobby}
                  serverNow={session.serverNow}
                />
              )}
            </div>
            <div className="row actions center">
              {confirmLeave && snap.phase === "playing" ? (
                <>
                  <span className="pill">Leave the game?</span>
                  <Button onClick={() => setConfirmLeave(false)}>Stay</Button>
                  <Button variant="danger" onClick={leave}>
                    Leave
                  </Button>
                </>
              ) : (
                <Button
                  variant="danger"
                  onClick={() => (snap.phase === "playing" ? setConfirmLeave(true) : leave())}
                >
                  Leave
                </Button>
              )}
            </div>
          </>
        )}

        {ownerSlip}

        {toast && (
          <div role="alert" className="toast">
            <span className="flex-1">{toast}</span>
            <button type="button" className="btn small" onClick={() => setToast(null)}>
              Dismiss
            </button>
          </div>
        )}
      </div>
      {chat && (
        <Chat
          chat={session.chat}
          players={snap.players}
          me={snap.me}
          now={session.serverNow}
          dock
          fabSlot={chatSlot}
          theme={game.chatTheme}
          peek={game.chatPeek}
          autoClose={game.chatAutoClose}
          enterKey={game.chatEnterKey}
          gameId={game.definition.id}
        />
      )}
    </div>
  );
}
