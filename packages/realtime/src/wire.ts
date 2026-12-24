/**
 * Messages between guests and the host during a real-time round (plan R7–R9). They travel as
 * the `d` of a relay `send`. Field names are short because controls go 30 times a second and
 * snapshots 15. Every message has `k`; "act" and "view" belong to the session core.
 *
 * Common fields:
 * - `r` round id (RoundState.round). Anything for another round is ignored.
 * - `e` host epoch the sender believes in. The host drops guest messages for another epoch;
 *   guests drop host messages unless `from` is the host the relay names and `e` is its epoch.
 *
 * The sender is always the relay's `from`, never a payload field.
 */
import type { PlayerId } from "@games/game";
import type { Json } from "@games/protocol";
import type { RoundState, ShotTiming } from "./types";

// -- guest -> host -----------------------------------------------------------

/** Current held controls. Volatile, 30 a second; the host applies its own directly. */
export interface ControlsMessage<Controls> {
  k: "c";
  r: number;
  e: number;
  /**
   * Input generation: the relay-clock ms at which this page's connection last opened. Only grows,
   * also across a reload. A higher one than the host knows resets the seat's sequence.
   */
  g: number;
  /** Sequence within the generation, from 1. The host ignores doubles, older and future ones. */
  n: number;
  /** Relay-clock ms the sample was taken. Hold expiry is measured from this. */
  t: number;
  /** 1 if the tab is in front (visible and focused). Stale after IN_FRONT_STALE_MS. */
  f: 0 | 1;
  c: Controls;
  /** Present on a firing sample (R10). */
  s?: ShotTiming;
  /** 1 when `c` is the neutral stand-in sent while input is off, not what the player holds. */
  z?: 1;
}

/**
 * A one-off action. Reliable, retried with the same `n` until answered; at most one outstanding
 * per player, at most MAX_ACTIONS_PER_SECOND sent including retries. Its id is (`r`, `n`). The
 * host accepts any `n` above the stored one (numbers may be skipped) and answers a repeat with
 * the stored verdict.
 */
export interface ActionMessage<Action> {
  k: "a";
  r: number;
  e: number;
  /** Action number within the round, from 1. */
  n: number;
  a: Action;
  /** Present on a melee swing, also on a resend. */
  s?: ShotTiming;
}

/** Asks for one full-game copy (gap in batch numbers, unknown round). The host merges repeats. */
export interface RequestFullMessage {
  k: "rf";
  /** Round the guest has, or null. */
  r: number | null;
  /** Last batch number it applied (0 = none). */
  b: number;
}

/**
 * "I am here": sent to "host" about once a second (HERE_EVERY_MS) by a device in the foreground
 * that waits for a host or for the full game, also when knocked out. The relay counts it as a sign
 * of life (plan R4); the host ignores it.
 */
export interface HereMessage {
  k: "here";
}

/**
 * Host store request (`RealtimeContext.keep`): one value, or with `key` null the list of keys the
 * host holds. Reliable, from a seat of the round. At most one open per guest; the host answers
 * each guest at most KEPT_ANSWERS_PER_SECOND times a second.
 */
export interface KeptRequestMessage {
  k: "kq";
  r: number;
  key: string | null;
}

/**
 * Area acknowledgement (games with a `world`): reliable, guest to host. It names the stream it
 * answers (`r`, `we`, `s`), the guest's `cid` (random per page load), the last piece number
 * received in order (`q`) and the game's news from its cache (`g`). `reset: 1` asks the host to
 * restart the stream (a gap). Sent at 8,192 bytes of new credit, 250 ms after the first
 * unacknowledged piece, or with news; at most `AREA_ACKS_PER_SECOND` a second.
 */
export interface AreaAckMessage {
  k: "aa";
  r: number;
  we: number;
  s: number;
  cid: string;
  q: number;
  g: Json;
  reset?: 1;
}

export type GuestMessage<Controls, Action> =
  | ControlsMessage<Controls>
  | ActionMessage<Action>
  | RequestFullMessage
  | HereMessage
  | KeptRequestMessage
  | AreaAckMessage;

// -- host -> guests ----------------------------------------------------------

/**
 * One shared snapshot. Volatile, to "all", every SNAPSHOT_EVERY ticks. Guests keep only newer ticks.
 * A seat with a `near` value gets a message of its own instead, the same but for `n`: still one a tick.
 */
export interface SnapshotMessage<Snapshot> {
  k: "s";
  r: number;
  e: number;
  /** Tick the snapshot shows. */
  t: number;
  /**
   * Last handled control sequence per seat (index = seat), 0 if none in the current generation.
   * A guest drops its own predicted samples up to this number.
   */
  a: number[];
  /**
   * `lateJoin` rounds only: the seat generation the snapshot was built under (its `a` and the game's
   * seat indices belong to it). A guest applies it only when it equals the generation it holds.
   */
  sg?: number;
  /** The game's snapshot, shots fired since the previous one included. */
  d: Snapshot;
  /** `world` games with a `near`: what is for this one seat only (`WorldDef.near`). Any JSON. */
  n?: Json;
}

/** One change of the seat list (`lateJoin` rounds): the whole list and its new generation. */
export interface SeatsEvent {
  g: number;
  seats: PlayerId[];
}

/** The answer to one action. */
export interface Verdict {
  /** Player who sent it. */
  p: PlayerId;
  /** Action number. */
  n: number;
  ok: boolean;
  /** Refusal message. */
  m?: string;
}

/**
 * Events and action answers since the previous batch. Reliable, to "all", at most one per
 * snapshot interval, numbered from 1 per round. A guest applies each number once, in order; a gap
 * makes it send `rf`.
 */
export interface BatchMessage<Event> {
  k: "b";
  r: number;
  e: number;
  /** Batch number. */
  b: number;
  /** Events in order, each with the tick it happened on. */
  ev: [tick: number, event: Event][];
  v: Verdict[];
  /** `lateJoin` rounds only: the seat changes of this batch, in order. */
  sv?: SeatsEvent[];
}

/**
 * The whole round: "this is the game now". Reliable. One shared copy to "all" at every Start and
 * after a host change; one copy to a single device on join, rejoin, a batch gap or `rf`. A device
 * installs it whole, also when round or tick go backwards, clears prediction, smoothing and
 * effects, then applies batches from `s.batch + 1`. Controls from a device are accepted only
 * after it was sent one.
 */
export interface FullGameMessage<State> {
  k: "f";
  e: number;
  /** 1 = a restore (no effects replay). 0 only for the copy sent at Start. */
  x: 0 | 1;
  /** Includes round, tick, seats, the last batch number and every seat's last action and verdict. */
  s: RoundState<State>;
}

/**
 * The answer to a `kq`, reliable, to the one id that asked. `d` is the value, or null when the key
 * is not held; for `key` null it is the array of keys held.
 */
export interface KeptAnswerMessage {
  k: "ka";
  e: number;
  r: number;
  key: string | null;
  d: Json;
}

/**
 * `lateJoin` rooms: the host tells a pending joiner why its let-in was refused (the game's `admit`
 * answered with a reason). Reliable, to the one pending id, shown on its pending screen.
 */
export interface PendingWhyMessage {
  k: "pj";
  e: number;
  why: string | null;
  /**
   * Additive (2B): the owner's restore left this device's seat out of the round (its character did
   * not fit the saved world). The device drops its copy of the round and waits like any joiner.
   */
  drop?: 1;
}

/**
 * One area piece (games with a `world`): an `out` entry of the host's live commit, to one seat,
 * reliable and in order on that seat's socket. `s` is the seat's stream number, `q` the piece
 * number in the stream (1, 2, ...), `d` the game's piece. The whole relay message that carries it
 * is at most `AREA_PIECE_BYTES` in UTF-8.
 */
export interface AreaPieceMessage {
  k: "ar";
  r: number;
  we: number;
  s: number;
  q: number;
  d: Json;
}

export type HostMessage<State, Snapshot, Event> =
  | SnapshotMessage<Snapshot>
  | BatchMessage<Event>
  | FullGameMessage<State>
  | KeptAnswerMessage
  | PendingWhyMessage
  | AreaPieceMessage;

export type RealtimeMessage<State, Controls, Action, Snapshot, Event> =
  | GuestMessage<Controls, Action>
  | HostMessage<State, Snapshot, Event>;

/** Every `k` used here; the session core forwards these to the real-time driver. */
export const REALTIME_KINDS = [
  "c",
  "a",
  "rf",
  "here",
  "s",
  "b",
  "f",
  "kq",
  "ka",
  "pj",
  "ar",
  "aa",
] as const;
export type RealtimeKind = (typeof REALTIME_KINDS)[number];
