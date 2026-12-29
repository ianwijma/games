import type { CSSProperties } from "react";

/**
 * The owner screens of a fixed-owner game (2A, d116): the waiting slip, the loading slip, the
 * world-could-not-load slip and the closed-world texts. Pure helpers; the screens are in
 * OwnerSlips.tsx.
 */

/** `mm:ss` for a countdown. Rounds up, so "0:01" is the last second; never negative. */
export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Which slip the page shows over the table, if any. */
export type OwnerScreen = "waiting" | "loading" | "load-failed" | null;

/**
 * What the owner state asks of this device. A guest (not the creator) sees the waiting slip while
 * the relay counts down and the loading slip while the owner loads. The owner itself sees only a
 * failed load; its own waiting is the page being hidden or away. Null: show the table.
 */
export function ownerScreen(
  info: { creator: string; deadline: number | null; loading: boolean } | null,
  me: string | null,
  loadFailed: boolean,
  awaitingFull = false,
): OwnerScreen {
  if (info === null) return null;
  // The owner's own page: its world is being read after a reload (nothing older is shown).
  if (me === info.creator) return loadFailed ? "load-failed" : awaitingFull ? "loading" : null;
  if (info.deadline !== null) return "waiting";
  // The owner is back, but the world's full game has not reached this guest yet.
  if (info.loading || awaitingFull) return "loading";
  return null;
}

/** Someone who waits for the owner's tap (`PendingJoiner` of `@games/realtime`). */
export interface Joiner {
  id: string;
  name: string;
  /** What the game's `admit` answered on the last tap, else null. */
  why: string | null;
}

/** The line of the owner's let-in banner: one name, or a count. Empty when nobody waits. */
export function joinTitle(joiners: readonly Pick<Joiner, "name">[]): string {
  if (joiners.length === 0) return "";
  if (joiners.length === 1) return `${joiners[0]?.name} wants to join`;
  return `${joiners.length} players want to join`;
}

export type OwnerClosed = "gone" | "left" | "away";

export const ownerClosedTitle: Record<OwnerClosed, string> = {
  gone: "The owner did not come back",
  left: "The owner closed the world",
  away: "Everyone left while you were away",
};

export const ownerClosedText: Record<OwnerClosed, string> = {
  gone: "The wait ran out, so the room was closed.",
  left: "The owner left, so the room was closed.",
  away: "The room was closed while you were away.",
};

/** Below `ownerClosedText.away`, once their world was found on this device. */
export const savedWorldText = (name: string): string =>
  `“${name}” is saved on this device. Create a room to go on with it: it is under My worlds.`;

/**
 * The closed screen of a fixed-owner game, or null for the usual one. `owner`: this device is the
 * owner. A guest hears why the relay closed the room (`owner-gone`, `owner-left`), or finds the
 * room gone on `resume` (`room-not-found`): the owner did not come back. The owner, who was away
 * when the wait ran out, finds its room gone on `resume` (`room-not-found`, or `bye` with
 * `owner-gone` if it was still connected): "Everyone left while you were away". `code`: the
 * relay's refusal of a failed resume; `bad-token` (only the seat is gone) keeps the generic screen.
 */
export function ownerClosed(
  fixed: boolean,
  owner: boolean,
  reason: string,
  why?: string,
  code?: string,
): OwnerClosed | null {
  if (!fixed) return null;
  const roomGone = reason === "resume-failed" && code === "room-not-found";
  if (owner) {
    if (why === "owner-gone" || roomGone) return "away";
    return null;
  }
  if (why === "owner-gone" || roomGone) return "gone";
  if (why === "owner-left") return "left";
  return null;
}

/**
 * A game's skin for the owner slips (the same idea as `ChatTheme`): CSS colours; what is left out
 * keeps the cream paper. Mine or Die gives its dark tokens.
 */
export interface OwnerTheme {
  /** The slip's background (a colour or a gradient). */
  panel?: string;
  /** Text. */
  text?: string;
  /** The smaller explanation under the title. */
  muted?: string;
  /** The slip's lower edge. */
  border?: string;
  /** The background of the buttons. */
  button?: string;
  /** The text on the buttons. */
  buttonText?: string;
  /** The countdown's colour. */
  accent?: string;
  /** What dims the frozen table behind the slip. */
  backdrop?: string;
  /**
   * An opaque background for the joiner's "Waiting for the owner to let you in." screen, which
   * covers the table and its header instead of dimming them. Left out, the table shows through.
   */
  screen?: string;
}

const THEME_VARS: [keyof OwnerTheme, string][] = [
  ["panel", "--slip-panel"],
  ["text", "--slip-text"],
  ["muted", "--slip-muted"],
  ["border", "--slip-border"],
  ["button", "--slip-button"],
  ["buttonText", "--slip-button-text"],
  ["accent", "--slip-accent"],
  ["backdrop", "--slip-backdrop"],
  ["screen", "--slip-screen"],
];

/** The theme as inline custom properties; undefined when nothing is set, so no style attribute. */
export function ownerThemeStyle(theme: OwnerTheme | undefined): CSSProperties | undefined {
  if (!theme) return undefined;
  const style: Record<string, string> = {};
  for (const [key, name] of THEME_VARS) {
    const value = theme[key];
    if (value) style[name] = value;
  }
  return Object.keys(style).length > 0 ? (style as CSSProperties) : undefined;
}
