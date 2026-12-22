"use client";
import { useEffect, useState } from "react";
import { formatCountdown, type OwnerScreen, type OwnerTheme, ownerThemeStyle } from "./owner";
import { Button } from "./ui";

/** Time left to `deadline` (relay-clock ms), re-read four times a second from `serverNow`. */
function Countdown({ deadline, serverNow }: { deadline: number; serverNow(): number }) {
  const [left, setLeft] = useState(() => deadline - serverNow());
  // biome-ignore lint/correctness/useExhaustiveDependencies: `serverNow` is a stable method of the session
  useEffect(() => {
    const read = () => setLeft(deadline - serverNow());
    read();
    const timer = setInterval(read, 250);
    return () => clearInterval(timer);
  }, [deadline]);
  return (
    <p className="slip-count" role="timer" aria-live="off">
      {formatCountdown(left)}
    </p>
  );
}

/**
 * The slips of a fixed-owner game, over the frozen table (docs/design.md, "The room is constant"):
 * "Waiting for (owner)…" with the relay's countdown, "(Owner) is back, loading the world", and
 * the owner's own "The world could not be loaded." with Retry. Every one has Leave. A game skins
 * them with `ownerTheme` (custom properties, like the chat). Nothing here can be text-selected.
 */
export function OwnerSlip({
  screen,
  ownerName,
  deadline,
  serverNow,
  leaveText,
  onLeave,
  onRetry,
  theme,
  message,
  lost,
  own,
}: {
  /** The owner's own page: its world is loading after a reload ("Loading the world"). */
  own?: boolean | undefined;
  /** "load-failed" only: why (the shell's text for a row it could not read). */
  message?: string | undefined;
  /** "load-failed" only: the world's save is missing or damaged (the runtime's `saveLost`). */
  lost?: boolean | undefined;
  screen: OwnerScreen;
  ownerName: string;
  /** Relay-clock ms of the owner state's deadline; null while loading. */
  deadline: number | null;
  serverNow(): number;
  /** "Leave", or "Close for now" while the link is down. */
  leaveText: string;
  onLeave(): void;
  onRetry(): void;
  theme?: OwnerTheme | undefined;
}) {
  if (screen === null) return null;
  return (
    <div className="owner-slip" style={ownerThemeStyle(theme)}>
      <div className="slip-card" role="status" aria-live="polite">
        {screen === "waiting" && (
          <>
            <h1>Waiting for {ownerName}…</h1>
            {deadline !== null && <Countdown deadline={deadline} serverNow={serverNow} />}
            <p className="muted">The game goes on when they are back. Otherwise it ends here.</p>
          </>
        )}
        {screen === "loading" && (
          <>
            <h1>{own ? "Loading the world" : `${ownerName} is back, loading the world`}</h1>
            <p className="muted">It will not be long.</p>
          </>
        )}
        {screen === "load-failed" && (
          <>
            <h1>The world could not be loaded.</h1>
            {message && <p>{message}</p>}
            <p className="muted">
              {lost
                ? "Try again, or leave and use Import file on the start screen to go on from a backup. Everyone else keeps waiting until you leave."
                : "Try again, or leave. Everyone else keeps waiting."}
            </p>
            <Button variant="primary" onClick={onRetry}>
              Retry
            </Button>
          </>
        )}
        <Button variant="danger" onClick={onLeave}>
          {leaveText}
        </Button>
      </div>
    </div>
  );
}
