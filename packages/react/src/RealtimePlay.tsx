"use client";
import type { SessionPlayer, SessionSnapshot } from "@games/game";
import type { RealtimeHandle, RealtimeSession, RealtimeView } from "@games/realtime";
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { Chat } from "./Chat";
import { HideChatScope, useHideChat } from "./hide-chat";
import { JoinBanner, PendingSlip } from "./JoinSlips";
import { roundScreen } from "./lobby";
import type { RealtimeGameModule, SeatColours } from "./types";
import { Button, cardClass } from "./ui";
import { useWorldSave } from "./world-context";

// biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
type AnyRealtimeModule = RealtimeGameModule<any, any, any, any, any, any, any, any, any>;
// biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
type AnyRealtimeSession = RealtimeSession<any, any, any, any, any, any, any>;
// biome-ignore lint/suspicious/noExplicitAny: the shell is generic over every game
type AnyHandle = RealtimeHandle<any, any, any, any, any>;

/** The label of the way out: while the link is down nobody can remove the seat, so it is kept. */
export const leaveLabel = (status: string) =>
  status === "reconnecting" ? "Close for now" : "Leave";

/**
 * A real-time game outside the lobby: the board fills the screen, with no table chrome around it.
 * A seat that is not in this round waits instead.
 */
export function RealtimePlay({
  game,
  session,
  snap,
  leave,
}: {
  game: AnyRealtimeModule;
  session: AnyRealtimeSession;
  snap: SessionSnapshot<RealtimeView<unknown>, unknown>;
  leave(): Promise<void>;
}) {
  const phase = snap.phase === "ended" ? "ended" : "playing";
  const screen = roundScreen(phase, snap.view);
  // Never docked here: a round owns the whole screen, so the chat waits behind its button.
  const chat = (colours?: SeatColours, lift?: string) => (
    <Chat
      chat={session.chat}
      players={snap.players}
      me={snap.me}
      now={session.serverNow}
      colours={colours}
      lift={lift}
      theme={game.chatTheme}
      peek={game.chatPeek}
      autoClose={game.chatAutoClose}
      enterKey={game.chatEnterKey}
      gameId={game.definition.id}
    />
  );
  // The board's own place for the chat (`RealtimeBoardProps.chat`): the same channel, theme and
  // colours, filling the box the board gives it. While it is mounted the floating chat is hidden.
  const inline = () => (
    <InlineChat
      chat={session.chat}
      players={snap.players}
      me={snap.me}
      now={session.serverNow}
      colours={game.seatColours}
      theme={game.chatTheme}
      gameId={game.definition.id}
    />
  );
  // Late join: a device the owner has not let in yet (it is on the roster, not in the round).
  if (snap.view?.pending) {
    return (
      <>
        <PendingSlip
          why={snap.view.pending.why}
          leaveText={leaveLabel(snap.status)}
          onLeave={() => void leave()}
          theme={game.ownerTheme}
        />
        {chat()}
      </>
    );
  }
  if (screen === "waiting") {
    return (
      <>
        <Waiting players={snap.players} status={snap.status} onLeave={() => void leave()} />
        {chat()}
      </>
    );
  }
  if (screen === "loading" || snap.view === null) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <p role="status" className="pill">
          Loading the round...
        </p>
        <Button onClick={() => void leave()}>{leaveLabel(snap.status)}</Button>
      </div>
    );
  }
  return (
    <AttachedBoard
      game={game}
      session={session}
      snap={snap}
      view={snap.view}
      phase={phase}
      leave={leave}
      // In the round a player is the colour the board gives them.
      chat={chat(game.seatColours, game.chatLift)}
      inlineChat={inline}
      banner={
        // The owner's let-in control (a `lateJoin` game): guests never see it.
        snap.isOwner && phase === "playing" && (snap.view.joiners?.length ?? 0) > 0 ? (
          <JoinBanner
            joiners={snap.view.joiners ?? []}
            approve={session.approveJoiners()}
            onLetIn={(id) => session.letIn(id)}
            onRefuse={(id) => session.refuse(id)}
            theme={game.ownerTheme}
          />
        ) : null
      }
    />
  );
}

/**
 * The chat inside the board. Mounting it hides the floating one, so there is one transcript and
 * one composer on screen; both read the same channel, so no message is lost or doubled.
 */
function InlineChat(props: Omit<ComponentProps<typeof Chat>, "inline">) {
  useHideChat(true);
  return <Chat {...props} inline />;
}

/** Mounts the board with a handle: attached when it appears, detached when it goes. */
function AttachedBoard({
  game,
  session,
  snap,
  view,
  phase,
  leave,
  chat,
  inlineChat,
  banner,
}: {
  game: AnyRealtimeModule;
  session: AnyRealtimeSession;
  snap: SessionSnapshot<RealtimeView<unknown>, unknown>;
  view: RealtimeView<unknown>;
  phase: "playing" | "ended";
  leave(): Promise<void>;
  /** The shell's chat, laid over the board. */
  chat: ReactNode;
  /** The chat for the board's own layout (`RealtimeBoardProps.chat.inline`). */
  inlineChat(): ReactNode;
  /** The owner's let-in banner, or null. */
  banner: ReactNode;
}) {
  const [handle, setHandle] = useState<AnyHandle | null>(null);
  // The owner of a world: "Back to lobby" captures and writes first (2B "Final capture").
  const world = useWorldSave();
  // A `world` game: the board re-renders when the area cache changed (`areaVersion`).
  const area = session.area;
  const subscribeArea = useCallback(
    (listener: () => void) => area?.subscribe(listener) ?? (() => {}),
    [area],
  );
  const areaVersion = useSyncExternalStore(
    subscribeArea,
    () => area?.version() ?? 0,
    () => 0,
  );
  useEffect(() => {
    // StrictMode mounts, unmounts and mounts again: each attach is paired with its own detach.
    const attached = session.attach();
    setHandle(attached);
    return () => {
      attached.detach();
      setHandle(null);
    };
  }, [session]);
  if (!handle || snap.config === null) return null;
  // The owner's page of a `lateJoin` game only (its view then carries `joiners`): a board may list
  // the joiners itself, in its menu.
  const joinActions =
    snap.isOwner && phase === "playing" && view.joiners !== undefined
      ? {
          approve: session.approveJoiners(),
          letIn: (id: string) => session.letIn(id),
          refuse: (id: string) => session.refuse(id),
        }
      : undefined;
  return (
    <>
      <div className="rt-board">
        <HideChatScope
          board={
            <game.Board
              handle={handle}
              view={view}
              me={snap.me}
              players={snap.players}
              config={snap.config}
              phase={phase}
              isOwner={snap.isOwner}
              backToLobby={() => (world ? world.backToLobby() : session.backToLobby())}
              leave={leave}
              serverNow={session.serverNow}
              chat={{ inline: inlineChat, messages: session.chat }}
              kept={session.kept}
              {...(joinActions && { joinActions })}
              {...(area && { areaCache: area.get(), areaVersion })}
            />
          }
          chat={chat}
        />
      </div>
      {banner}
    </>
  );
}

function Waiting({
  players,
  status,
  onLeave,
}: {
  players: SessionPlayer[];
  status: string;
  onLeave(): void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4">
      <section className={`${cardClass} narrow flex flex-col gap-3`}>
        <h1 className="text-xl" role="status">
          Round in progress: you are in for the next one
        </h1>
        {/* biome-ignore lint/a11y/noRedundantRoles: Safari drops list semantics when list-style is none */}
        <ul className="seats" role="list" aria-label="Players">
          {players.map((p, i) => (
            <li key={p.id} className="seat">
              <div
                className={`token${p.connected ? "" : " away"}`}
                style={{ "--c": `var(--p${(i % 4) + 1})` } as CSSProperties}
                aria-hidden="true"
              >
                {Array.from(p.name)[0]?.toUpperCase() ?? "?"}
              </div>
              <span className="tag">
                <span className="name">{p.name}</span>
                {(p.isYou || !p.connected) && (
                  <span className="suffix">
                    {p.isYou ? " · you" : ""}
                    {p.connected ? "" : " · away"}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <Button variant="danger" onClick={onLeave}>
          {leaveLabel(status)}
        </Button>
      </section>
    </div>
  );
}
