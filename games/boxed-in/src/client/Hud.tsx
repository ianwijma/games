"use client";
/**
 * The top of the screen (plan C5, C7): leave button with a confirm step, players left, health and
 * armour, the minimap, the spectate chip, and the touch buttons. It reads a small stats object that
 * the Board refreshes about 10 times a second from the latest snapshot; frames never reach React.
 */
import { useSound } from "@games/react";
import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { type HudId, spriteDataUrl } from "../art/sprites";
import { NameWithBadge } from "./Bet";

export interface HudStats {
  hp: number;
  /** Maximum health in this round (the room's Health setting; 300 in tutorial mode). */
  maxHp: number;
  armour: number;
  /** Rounds in the gun in hand, null when the snapshot does not say. */
  mag: number | null;
  ammo: number | null;
  reloading: boolean;
  /** Applying a bandage. */
  healing: boolean;
  alive: boolean;
  gliding: boolean;
  /** Players still in play. */
  left: number;
  /** Lid countdown text ("Lid closes in 0:25"), null when there is nothing to count down. */
  lid: string | null;
  /** Outside the lid's opening while it is hurting you. */
  outside: boolean;
}

function clock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The lid chip: time until the lid starts to close. The scene's `warnLeftMs` already runs from the
 * grace period through the first warning (the schedule is in its first warning, not started, until
 * `at`), so one countdown covers both and nothing jumps when the grace period ends.
 */
export function lidChipText(lid: { kind: string; warnLeftMs: number } | null): string | null {
  if (!lid) return null;
  if (lid.kind === "warn") return `Lid closes in ${clock(lid.warnLeftMs)}`;
  return null;
}

export const EMPTY_STATS: HudStats = {
  hp: 100,
  maxHp: 100,
  armour: 0,
  mag: null,
  ammo: null,
  reloading: false,
  healing: false,
  alive: true,
  gliding: false,
  left: 0,
  lid: null,
  outside: false,
};

export function sameStats(a: HudStats, b: HudStats): boolean {
  return (
    a.hp === b.hp &&
    a.maxHp === b.maxHp &&
    a.armour === b.armour &&
    a.mag === b.mag &&
    a.ammo === b.ammo &&
    a.reloading === b.reloading &&
    a.healing === b.healing &&
    a.alive === b.alive &&
    a.gliding === b.gliding &&
    a.left === b.left &&
    a.lid === b.lid &&
    a.outside === b.outside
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

/** The shared sound switch, in the round: a speaker that mutes or unmutes this device. */
function MuteButton() {
  const [on, setOn] = useSound();
  return (
    <button
      type="button"
      className="bx-btn"
      aria-label={on ? "Sound on, tap to mute" : "Sound muted, tap to turn on"}
      aria-pressed={on}
      onClick={() => setOn(!on)}
    >
      <Icon id={on ? "hud-sound-on" : "hud-sound-off"} />
    </button>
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
  const maxHp = Math.max(1, stats.maxHp);
  const hp = Math.max(0, Math.min(maxHp, Math.round(stats.hp)));
  const pct = (hp / maxHp) * 100;
  return (
    <div className="bx-top">
      <div className="bx-top-left">
        <div className="bx-row">
          <LeaveButton leave={leave} offline={offline} />
          <MuteButton />
          <div className="bx-chip" role="status" aria-label={`${stats.left} players left`}>
            <Icon id="hud-players-left" />
            <b>{stats.left}</b>
          </div>
        </div>
        {stats.lid && (
          <div className="bx-chip bx-lid-chip" role="status">
            <b>{stats.lid}</b>
          </div>
        )}
        {stats.outside && !spectating && (
          <div className="bx-chip bx-outside-chip" role="alert">
            <b>Outside the box!</b>
          </div>
        )}
        {!spectating && (
          <div className="bx-vitals">
            <div
              className="bx-health"
              role="progressbar"
              aria-label="Health"
              aria-valuemin={0}
              aria-valuemax={maxHp}
              aria-valuenow={hp}
            >
              <Icon id="hud-health" />
              <div className="bx-bar">
                <div className={`bx-fill${pct <= 30 ? " low" : ""}`} style={{ width: `${pct}%` }} />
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

/** The knock-out slip, over the top of the screen. */
export function KoSlip({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="bx-ko-slip" role="status">
      {text}
    </div>
  );
}

/** The one-line key help for a keyboard, from the bindings table. Hidden on touch. */
export function KeyHints({ line }: { line: string }) {
  return (
    <div className="bx-keys-line" aria-hidden="true">
      {line}
    </div>
  );
}

/** The spectate chip with a Next button (tapping anywhere also switches). */
export function SpectateChip({
  name,
  bot = false,
  onNext,
  out = false,
  children,
}: {
  name: string | null;
  /** The followed seat is a bot: its name gets the BOT pill. */
  bot?: boolean;
  onNext(): void;
  /** You were knocked out (as opposed to joining as a spectator). */
  out?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="bx-note bx-spectate" role="status">
      <span className="bx-spectate-text">
        {name ? (
          <>
            {out ? "You're out · watching " : "Spectating "}
            <NameWithBadge name={name} bot={bot} />
          </>
        ) : (
          "Nobody left to follow"
        )}
      </span>
      <button type="button" className="bx-btn" onClick={onNext}>
        Next
      </button>
      {children}
    </div>
  );
}

/** A short line above the slots. `hint` is advice (neutral), not an error (red). */
export function Toast({ text, hint = false }: { text: string | null; hint?: boolean }) {
  return (
    <div className={`bx-toast${hint ? " hint" : ""}`} role="status" aria-live="polite">
      {text}
    </div>
  );
}
