"use client";
/**
 * The top of the screen (plan C5, C7): leave button with a confirm step, players left, health and
 * armour, the minimap, the spectate chip, and the touch buttons. It reads a small stats object that
 * the Board refreshes about 10 times a second from the latest snapshot; frames never reach React.
 */
import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { type HudId, spriteDataUrl } from "../art/sprites";

export interface HudStats {
  hp: number;
  armour: number;
  /** Rounds in the gun in hand, null when the snapshot does not say. */
  mag: number | null;
  ammo: number | null;
  reloading: boolean;
  alive: boolean;
  gliding: boolean;
  /** Players still in play. */
  left: number;
}

export const EMPTY_STATS: HudStats = {
  hp: 100,
  armour: 0,
  mag: null,
  ammo: null,
  reloading: false,
  alive: true,
  gliding: false,
  left: 0,
};

export function sameStats(a: HudStats, b: HudStats): boolean {
  return (
    a.hp === b.hp &&
    a.armour === b.armour &&
    a.mag === b.mag &&
    a.ammo === b.ammo &&
    a.reloading === b.reloading &&
    a.alive === b.alive &&
    a.gliding === b.gliding &&
    a.left === b.left
  );
}

const hudIcons = new Map<HudId, string>();
export function hudIcon(id: HudId): string {
  let url = hudIcons.get(id);
  if (!url) {
    url = spriteDataUrl(id, 2);
    hudIcons.set(id, url);
  }
  return url;
}

function Icon({ id }: { id: HudId }) {
  return <img className="bx-icon" src={hudIcon(id)} alt="" draggable={false} />;
}

/** Leave, with a second tap to confirm so a stray thumb cannot drop you out of the round. */
function LeaveButton({ leave, offline }: { leave(): Promise<void>; offline: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 5000);
    return () => clearTimeout(t);
  }, [confirm]);
  if (offline) {
    // No link: nobody to tell, the seat is kept. One tap closes the page for now; nothing is lost.
    return (
      <button
        type="button"
        className="bx-btn bx-leave"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          leave()
            .catch(() => {})
            .finally(() => setBusy(false));
        }}
      >
        <Icon id="hud-leave" />
        <span>Close for now</span>
      </button>
    );
  }
  if (!confirm) {
    return (
      <button type="button" className="bx-btn bx-leave" onClick={() => setConfirm(true)}>
        <Icon id="hud-leave" />
        <span>Leave</span>
      </button>
    );
  }
  return (
    <div className="bx-confirm">
      <span>Leave?</span>
      <button
        type="button"
        className="bx-btn danger"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          leave()
            .catch(() => {})
            .finally(() => {
              setBusy(false);
              setConfirm(false);
            });
        }}
      >
        Leave
      </button>
      <button type="button" className="bx-btn" onClick={() => setConfirm(false)}>
        Stay
      </button>
    </div>
  );
}

export function TopHud({
  stats,
  leave,
  minimapRef,
  spectating,
  offline = false,
}: {
  stats: HudStats;
  leave(): Promise<void>;
  /** The link is down (`view.overlay === "reconnecting"`): Leave becomes "Close for now". */
  offline?: boolean;
  minimapRef: RefObject<HTMLCanvasElement | null>;
  /** Hides the health bar while following someone else. */
  spectating: boolean;
}) {
  const hp = Math.max(0, Math.min(100, Math.round(stats.hp)));
  return (
    <div className="bx-top">
      <div className="bx-top-left">
        <div className="bx-row">
          <LeaveButton leave={leave} offline={offline} />
          <div className="bx-chip" role="status" aria-label={`${stats.left} players left`}>
            <Icon id="hud-players-left" />
            <b>{stats.left}</b>
          </div>
        </div>
        {!spectating && (
          <div className="bx-vitals">
            <div
              className="bx-health"
              role="progressbar"
              aria-label="Health"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={hp}
            >
              <Icon id="hud-health" />
              <div className="bx-bar">
                <div className={`bx-fill${hp <= 30 ? " low" : ""}`} style={{ width: `${hp}%` }} />
              </div>
              <b>{hp}</b>
            </div>
            <div className="bx-chip" role="img" aria-label={`Armour tier ${stats.armour}`}>
              <Icon id="hud-armour" />
              <b>{stats.armour}</b>
            </div>
          </div>
        )}
      </div>
      <canvas className="bx-minimap" ref={minimapRef} aria-label="Minimap" />
    </div>
  );
}

/** Reload, melee and hop off for touch. Hop off only shows while gliding. */
export function ActionButtons({
  touch,
  gliding,
  reloading,
  alive,
  onReload,
  onMelee,
  onHopOff,
}: {
  touch: boolean;
  gliding: boolean;
  reloading: boolean;
  alive: boolean;
  onReload(): void;
  onMelee(): void;
  onHopOff(): void;
}) {
  if (!alive) return null;
  return (
    <div className="bx-actions">
      {gliding && (
        <button type="button" className="bx-btn bx-round hop" onClick={onHopOff}>
          <Icon id="hud-hop-off" />
          <span>Hop off</span>
        </button>
      )}
      {touch && !gliding && (
        <>
          <button
            type="button"
            className={`bx-btn bx-round${reloading ? " busy" : ""}`}
            onClick={onReload}
          >
            <Icon id="hud-reload" />
            <span>Reload</span>
          </button>
          <button type="button" className="bx-btn bx-round" onClick={onMelee}>
            <Icon id="hud-melee" />
            <span>Melee</span>
          </button>
        </>
      )}
    </div>
  );
}

/** The spectate chip with a Next button (tapping anywhere also switches). */
export function SpectateChip({
  name,
  onNext,
  children,
}: {
  name: string | null;
  onNext(): void;
  children?: ReactNode;
}) {
  return (
    <div className="bx-note bx-spectate" role="status">
      <span>{name ? `Spectating ${name}` : "Nobody left to follow"}</span>
      <button type="button" className="bx-btn" onClick={onNext}>
        Next
      </button>
      {children}
    </div>
  );
}

export function Toast({ text }: { text: string | null }) {
  return (
    <div className="bx-toast" role="status" aria-live="polite">
      {text}
    </div>
  );
}
