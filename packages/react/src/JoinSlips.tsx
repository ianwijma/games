"use client";
import { useState } from "react";
import { type Joiner, joinTitle, type OwnerTheme, ownerThemeStyle } from "./owner";
import { Button } from "./ui";

/**
 * The late-join screens (2A, d125, d140, d227; `lateJoin` games). The joiner sees the pending
 * slip; the owner sees a small banner at the top centre with the let-in control. Both take the
 * game's `ownerTheme` (the `--slip-*` custom properties) and cannot be text-selected.
 */

/** "Waiting for the owner to let you in." over the table, with the game's reason when it refused. */
export function PendingSlip({
  why,
  leaveText,
  onLeave,
  theme,
}: {
  /** What the game's `admit` answered on the owner's last tap, or null. */
  why: string | null;
  /** "Leave", or "Close for now" while the link is down. */
  leaveText: string;
  onLeave(): void;
  theme?: OwnerTheme | undefined;
}) {
  return (
    <div className="owner-slip pending-slip" style={ownerThemeStyle(theme)}>
      <div className="slip-card" role="status" aria-live="polite">
        <h1>Waiting for the owner to let you in.</h1>
        {why !== null && <p className="muted">{why}</p>}
        <Button variant="danger" onClick={onLeave}>
          {leaveText}
        </Button>
      </div>
    </div>
  );
}

interface Actions {
  /** The owner's tap: the worker adds the seat at its next tick boundary. */
  onLetIn(id: string): void;
  /** With approval on: kicks the seat. */
  onRefuse(id: string): void;
  /** `approveJoiners` is true: the control has Refuse. */
  approve: boolean;
}

function Row({ joiner, approve, onLetIn, onRefuse }: Actions & { joiner: Joiner }) {
  return (
    <li className="join-row">
      <span className="join-name">{joiner.name}</span>
      {joiner.why !== null && <span className="join-why">{joiner.why}</span>}
      <span className="join-actions">
        <Button variant="primary" onClick={() => onLetIn(joiner.id)}>
          Let in
        </Button>
        {approve && (
          <Button variant="danger" onClick={() => onRefuse(joiner.id)}>
            Refuse
          </Button>
        )}
      </span>
    </li>
  );
}

/**
 * The "Waiting to join" section for a game's owner menu: the same rows as the banner's list.
 * Nothing when nobody waits.
 */
export function JoinList({
  joiners,
  theme,
  ...actions
}: Actions & { joiners: readonly Joiner[]; theme?: OwnerTheme | undefined }) {
  if (joiners.length === 0) return null;
  return (
    <section className="join-section" style={ownerThemeStyle(theme)}>
      <h2>Waiting to join</h2>
      <ul className="join-list">
        {joiners.map((joiner) => (
          <Row key={joiner.id} joiner={joiner} {...actions} />
        ))}
      </ul>
    </section>
  );
}

/**
 * The owner's let-in control while at least one seat is pending: a small banner at the top
 * centre, under the HUD row (`--join-banner-top`, default 52px, a game sets it), clear of the
 * bottom row (hotbar, chat button). One joiner: "(Name) wants to join" with Let in (and Refuse
 * with approval on). More: "(n) players want to join"; a tap opens the list. Guests see nothing.
 */
export function JoinBanner({
  joiners,
  approve,
  onLetIn,
  onRefuse,
  theme,
  defaultOpen = false,
}: Actions & {
  joiners: readonly Joiner[];
  theme?: OwnerTheme | undefined;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (joiners.length === 0) return null;
  const many = joiners.length > 1;
  const first = joiners[0] as Joiner;
  return (
    <div className="join-banner" style={ownerThemeStyle(theme)} role="status" aria-live="polite">
      {many ? (
        <>
          <button
            type="button"
            className="join-head"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {joinTitle(joiners)}
          </button>
          {open && (
            <ul className="join-list">
              {joiners.map((joiner) => (
                <Row
                  key={joiner.id}
                  joiner={joiner}
                  approve={approve}
                  onLetIn={onLetIn}
                  onRefuse={onRefuse}
                />
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className="join-one">
          <span className="join-name">{joinTitle(joiners)}</span>
          {first.why !== null && <span className="join-why">{first.why}</span>}
          <span className="join-actions">
            <Button variant="primary" onClick={() => onLetIn(first.id)}>
              Let in
            </Button>
            {approve && (
              <Button variant="danger" onClick={() => onRefuse(first.id)}>
                Refuse
              </Button>
            )}
          </span>
        </div>
      )}
    </div>
  );
}
