import type {
  ByeReason,
  ByeWhy,
  Channel,
  Checkpoint,
  ClientMessage,
  ErrorCode,
  JoinOptions,
  Json,
  Outgoing,
  OwnerInfo,
  OwnerMark,
  PeerEvent,
  PeerId,
  PeerInfo,
  RealtimePhase,
  Recipient,
  RoomInfo,
  RoomMode,
  ServerMessage,
} from "@games/protocol";
import { encode, LIMITS, normalizeCode, PROTOCOL_VERSION } from "@games/protocol";
import { type Clock, systemClock } from "@games/relay-core";
import {
  escapeFrame,
  holdPack,
  startPackFrame,
  startUnpackMessage,
  supportsPacking,
  wireBytes,
} from "./pack";
import { memoryStorage, type TokenStorage } from "./storage";
import { type Transport, type TransportLink, utf8Length } from "./transport";

/** What a sender can ask of one frame. */
export interface SendOptions {
  /** `send` only: pack `d` (a `commit` always packs its state and `out`). */
  pack?: boolean;
  /** Drop the frame, after packing, when its UTF-8 JSON is longer than this many bytes. */
  maxBytes?: number;
  /**
   * `commit` with `out` only: also drop the frame when the commit without its `out` (the checkpoint
   * part, as it goes on the wire) is longer than this many bytes. `onWire` still gets the whole size.
   * The limit applies to what is actually sent: the packed head for a queued commit, the raw head
   * for a `now` commit (it goes raw, so a head that fits only packed is dropped there).
   */
  headMaxBytes?: number;
  /**
   * Called once, never inside the call that queued the frame: `sent` true when the frame went to
   * the relay, false when it was dropped for `maxBytes` or `headMaxBytes`. Not called when the link ended first, or
   * a newer commit replaced this one while it waited. `bytes` is the frame's wire size.
   */
  onWire?: (bytes: number, sent: boolean) => void;
}

export interface CommitOptions extends SendOptions {
  /**
   * Send at once and raw (not packed), and drop every commit still waiting to go out (their seqs
   * are older than this one). For a page that may freeze right after.
   */
  now?: boolean;
}

interface OutEntry {
  frame: ClientMessage;
  pack: boolean;
  opts: SendOptions | undefined;
  /** Set when packing has started. A waiting commit that has not started can be replaced. */
  work: ClientMessage | Promise<ClientMessage> | null;
  /** A commit with no `out`: a newer one of the same kind replaces it while it waits. */
  replaceable: boolean;
  release: () => void;
}

/** The frames waiting to go out on one link. */
interface Outbox {
  entries: OutEntry[];
  running: boolean;
  dead: boolean;
  /** The link these frames go to (set with the first entry). */
  link: TransportLink | null;
  /** The client left: the box goes on alone, in the background, until it is empty. */
  detached: boolean;
  /** Called (detached boxes) when the last entry went out. */
  onDrained: (() => void) | null;
}

const newOutbox = (): Outbox => ({
  entries: [],
  running: false,
  dead: false,
  link: null,
  detached: false,
  onDrained: null,
});

/**
 * The wire bytes of a commit without its `out`, from the whole frame's `bytes`: the whole minus the
 * bytes of the `out` array plus the 2 of an empty `[]`. Exact (same encoding, same position), and
 * only `out` is stringified, not the state again.
 */
export function commitHeadBytes(frame: ClientMessage, bytes: number): number {
  return frame.t === "commit" && frame.out.length > 0 ? bytes - wireBytes(frame.out) + 2 : bytes;
}

/** Whether a frame of `bytes` wire bytes is within the limits its sender asked for. */
function fitsLimits(frame: ClientMessage, bytes: number, opts: SendOptions | undefined): boolean {
  if (opts?.maxBytes !== undefined && bytes > opts.maxBytes) return false;
  if (opts?.headMaxBytes !== undefined && commitHeadBytes(frame, bytes) > opts.headMaxBytes)
    return false;
  return true;
}

/** How long `leave()` waits for queued frames to go out before it tells the relay anyway. */
const LEAVE_FLUSH_MS = 1000;

interface InItem {
  /** Null: the link closed. Undefined: not started yet (it needs the host as of the frame before). */
  message: ServerMessage | Promise<ServerMessage> | null | undefined;
  /** The frame as received: handled unchanged when unpacking fails. */
  raw: ServerMessage | null;
  release: () => void;
}

/** The frames received on one link, handled strictly in order. */
interface Inbox {
  items: InItem[];
  running: boolean;
  dead: boolean;
}

/**
 * A refusal or failure from the relay. `closed`: the connection ended first. `no-seat`: nothing
 * stored to resume. `old-browser`: this browser cannot pack state (no deflate-raw streams); nothing was sent.
 */
export class RelayError extends Error {
  code: ErrorCode | "closed" | "no-seat" | "old-browser";
  constructor(code: ErrorCode | "closed" | "no-seat" | "old-browser", message: string) {
    super(message);
    this.name = "RelayError";
    this.code = code;
  }
}

const oldBrowser = () =>
  new RelayError("old-browser", "This browser is too old to play. Update it, then try again.");

export interface RoomClientOptions {
  transport: Transport;
  game: string;
  gameVersion: number;
  /** Default "turn". */
  mode?: RoomMode;
  /** Where the seat token is kept. Default: memory only. */
  storage?: TokenStorage;
  /** Time source for every timer. Default: the system clock. */
  clock?: Clock;
  /** Reconnect backoff, exponential with jitter. Default 500 / 8000. */
  reconnect?: { minMs: number; maxMs: number };
  /** Default 10_000. */
  pingIntervalMs?: number;
}

export type RoomStatus = "idle" | "connecting" | "connected" | "reconnecting" | "closed";

export interface RoomEvents {
  status: RoomStatus;
  /** Fired after ANY change to room info (peers, host, epoch, locked...). */
  room: RoomInfo;
  peer: { ev: PeerEvent; peer: PeerInfo };
  /** `checkpoint` is null unless `isHost`. */
  host: { hostId: PeerId | null; epoch: number; isHost: boolean; checkpoint: Checkpoint | null };
  message: { from: PeerId; ch: Channel; d: Json };
  alarm: string;
  /** The relay stored the host's commit with this `seq` (host only). */
  committed: number;
  /** `seq`: the relay's echo of the commit it refused, when the error is about one. */
  error: { code: ErrorCode; message: string; seq?: number };
  /**
   * `why: "update"`: the relay closed the room because a newer version replaces it (only with
   * `reason: "room-closed"`). `reason: "outdated"`: a reconnect was refused because this page is too
   * old for the relay (`unsupported-version`) or the relay is draining; reloading the page fixes it.
   */
  closed: {
    reason: ByeReason | "resume-failed" | "outdated" | "local";
    message?: string;
    why?: ByeWhy;
    /** With `reason: "resume-failed"`: the relay's refusal (`room-not-found`: the room is gone; `bad-token`: the seat is). */
    code?: ErrorCode;
  };
  /** The relay-clock time at which the relay closes this room for an update; null = called off. */
  drain: number | null;
  /**
   * The owner state of a fixed-owner room changed (`room.fixedOwner` is already updated and a
   * `room` event fired). `deadline`: relay-clock time (see `serverNow`) at which the room closes
   * because the owner is away; null while the owner is present or loading. `loading`: the owner's
   * page is back but has no playable head yet (no countdown). `waitMs`: the next wait's length.
   * Fires only in a fixed-owner room; a message of the wrong type is ignored.
   */
  owner: { deadline: number | null; loading: boolean; waitMs: number };
}

const HANDSHAKE_TIMEOUT_MS = 10_000;

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * The welcome's optional room fields (`fixedOwner`, `lateJoin`) with their types checked: a field
 * of the wrong type is dropped, so a page never reads a value it cannot trust. The same object is
 * returned when nothing needs to change.
 */
function checkedRoom(room: RoomInfo): RoomInfo {
  const { fixedOwner, lateJoin } = room as { fixedOwner?: unknown; lateJoin?: unknown };
  const fixedOk =
    fixedOwner === undefined ||
    (typeof fixedOwner === "object" &&
      fixedOwner !== null &&
      typeof (fixedOwner as OwnerInfo).creator === "string" &&
      isFiniteNumber((fixedOwner as OwnerInfo).waitMs) &&
      ((fixedOwner as OwnerInfo).deadline === null ||
        isFiniteNumber((fixedOwner as OwnerInfo).deadline)) &&
      typeof (fixedOwner as OwnerInfo).loading === "boolean");
  const lateOk = lateJoin === undefined || lateJoin === true;
  if (fixedOk && lateOk) return room;
  const { fixedOwner: _f, lateJoin: _l, ...rest } = room;
  return {
    ...rest,
    ...(fixedOk && fixedOwner !== undefined && { fixedOwner: fixedOwner as OwnerInfo }),
    ...(lateOk && lateJoin === true && { lateJoin: true as const }),
  };
}

type Listener = (payload: never) => void;

/** One connection to a room: create/join/resume, reconnect, clock sync, and typed events. */
export class RoomClient {
  status: RoomStatus = "idle";
  room: RoomInfo | null = null;
  me: PeerId | null = null;
  /** Relay-clock ms at which the relay closes this room for an update (see `serverNow`); null = no drain. */
  drainAt: number | null = null;
  /**
   * Why the connection ended for good: the same payload as the `closed` event, set before `status`
   * becomes `closed` (so a status listener can read it). Null while open and after a new start.
   */
  closeInfo: RoomEvents["closed"] | null = null;
  private readonly options: RoomClientOptions;
  private readonly clock: Clock;
  private readonly storage: TokenStorage;
  private readonly listeners = new Map<keyof RoomEvents, Set<Listener>>();
  private link: TransportLink | null = null;
  /** Bumped whenever the current link is abandoned, so late callbacks from it are ignored. */
  private generation = 0;
  private pending: { resolve(room: RoomInfo): void; reject(error: Error): void } | null = null;
  private code: string | null = null;
  private offset = 0;
  private bestRtt = Number.POSITIVE_INFINITY;
  private latestRtt: number | null = null;
  private pingN = 0;
  /** Only the latest ping is tracked, so a silent relay cannot make this grow. */
  private lastPing: { n: number; sentAt: number } | null = null;
  private pingTimer: unknown;
  private handshakeTimer: unknown;
  private reconnectTimer: unknown;
  private attempts = 0;
  private outbox: Outbox = newOutbox();
  private inbox: Inbox = { items: [], running: false, dead: true };
  /** Set the moment the transport reports the close, before the inbox has worked through what came earlier. */
  private linkClosed = false;
  /** UTF-8 bytes written to any socket of this client, packed frames counted packed. */
  private sent = 0;

  constructor(options: RoomClientOptions) {
    this.options = options;
    this.clock = options.clock ?? systemClock;
    this.storage = options.storage ?? memoryStorage();
  }

  get isHost(): boolean {
    return this.room !== null && this.me !== null && this.room.hostId === this.me;
  }

  get epoch(): number {
    return this.room?.epoch ?? 0;
  }

  /**
   * UTF-8 bytes of every frame actually written to a socket (after packing; a frame dropped for
   * `maxBytes` is not counted), for the client's whole lifetime: it never goes down.
   */
  sentBytes(): number {
    return this.sent;
  }

  /** Bytes the current socket has accepted but not yet sent; 0 without an open socket. */
  queuedBytes(): number {
    return this.link?.queuedBytes?.() ?? 0;
  }

  /** The one place a frame is written to a link: counts the bytes. */
  private write(link: TransportLink, frame: ClientMessage) {
    const written = link.send(frame);
    this.sent += typeof written === "number" ? written : utf8Length(encode(frame));
  }

  /**
   * `fixedOwner`: this seat is the only host and the relay closes the room when it is away for
   * more than `waitMs` (10,000 to 3,600,000). `lateJoin` (real-time rooms): the room stays open
   * until the round has ended.
   */
  create(
    options: JoinOptions & {
      maxPeers?: number;
      fixedOwner?: { waitMs: number };
      lateJoin?: true;
    },
  ): Promise<RoomInfo> {
    return this.begin({
      t: "create",
      v: PROTOCOL_VERSION,
      game: this.options.game,
      gameVersion: this.options.gameVersion,
      mode: this.options.mode ?? "turn",
      ...options,
    });
  }

  join(code: string, options: JoinOptions): Promise<RoomInfo> {
    return this.begin({
      t: "join",
      v: PROTOCOL_VERSION,
      code: normalizeCode(code) ?? code,
      game: this.options.game,
      gameVersion: this.options.gameVersion,
      ...options,
    });
  }

  /** Reclaims the seat stored for `code`. Rejects with `RelayError("no-seat")` if there is none. */
  resume(code: string): Promise<RoomInfo> {
    if (this.refusesOldBrowser()) return Promise.reject(oldBrowser());
    const normalized = normalizeCode(code) ?? code;
    const token = this.storage.get(this.key(normalized));
    if (token === null) return Promise.reject(new RelayError("no-seat", "no stored seat"));
    return this.begin(this.resumeMessage(normalized, token), normalized);
  }

  hasSeat(code: string): boolean {
    return this.storage.get(this.key(normalizeCode(code) ?? code)) !== null;
  }

  /**
   * Returns false (message dropped) unless connected; true means queued. A big `d` is packed first
   * when `opts.pack` is set, and frames go out in the order they were queued.
   */
  send(to: Recipient, d: Json, ch?: Channel, opts?: SendOptions): boolean {
    return this.transmit({ t: "send", to, d, ...(ch && { ch }) }, opts);
  }

  /**
   * Host only. Stores `state` as the checkpoint and delivers `out`, atomically. `owner` (fixed-owner
   * rooms; the relay ignores it elsewhere): `"away"` starts the owner's wait, `"ready"` ends it.
   * A big `state` or `out[].d` is packed first (see `CommitOptions` for `now`).
   */
  commit(
    seq: number,
    state: Json,
    out: Outgoing[],
    realtimePhase?: RealtimePhase,
    owner?: OwnerMark,
    opts?: CommitOptions,
  ): boolean {
    return this.hostOnly(
      (epoch) => ({
        t: "commit",
        epoch,
        seq,
        state,
        out,
        ...(realtimePhase !== undefined && { realtimePhase }),
        ...(owner !== undefined && { owner }),
      }),
      opts,
    );
  }

  /** Host only. Wake the current host at relay-clock time `at`; null cancels. */
  setAlarm(id: string, at: number | null): boolean {
    return this.hostOnly((epoch) => ({ t: "alarm", epoch, id, at }));
  }

  /**
   * Host only. `ownerWaitMs`: the length of the next owner wait (fixed-owner rooms; a running wait
   * keeps its length). `ownerBack`: the owner's visible page is back as host, which ends the
   * countdown and starts Loading. Both are ignored by the relay in a room without `fixedOwner`.
   */
  setRoom(change: {
    locked?: boolean;
    maxPeers?: number;
    ownerWaitMs?: number;
    ownerBack?: true;
  }): boolean {
    return this.hostOnly((epoch) => ({ t: "room", epoch, ...change }));
  }

  /** Host only. Removes the peer's seat for good. */
  kick(peer: PeerId, reason?: string): boolean {
    return this.hostOnly((epoch) => ({
      t: "kick",
      epoch,
      peer,
      ...(reason !== undefined && { reason }),
    }));
  }

  /** Host only. Give up the host role, optionally to a specific peer. */
  handoff(to?: PeerId): boolean {
    return this.hostOnly((epoch) => ({ t: "handoff", epoch, ...(to !== undefined && { to }) }));
  }

  /**
   * Gives up the seat for good: tells the relay, forgets the token, closes.
   * While reconnecting there is no link to tell, so the seat lingers on the relay until the room expires.
   */
  leave(): void {
    if (this.status === "idle") return;
    const { link, outbox } = this;
    if (this.status === "connected" && link && !this.linkClosed && outbox.entries.length > 0) {
      this.leaveAfterFlush(link, outbox);
      return;
    }
    if (this.status === "connected" && link) this.write(link, { t: "leave" });
    this.forgetToken();
    this.shutdown("closed", { reason: "local" });
  }

  /**
   * Closed for the caller at once (same events, token forgotten). The link and its outbox live on,
   * ignoring what comes in, until the queued frames went out or `LEAVE_FLUSH_MS` passed: then
   * `leave` is sent and the link closed.
   */
  private leaveAfterFlush(link: TransportLink, box: Outbox) {
    this.forgetToken();
    this.generation++; // everything the link reports from now on is ignored
    this.stopTimers();
    this.dropInbox();
    this.link = null;
    this.outbox = newOutbox();
    box.detached = true;
    let timer: unknown;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      this.clock.clearTimer(timer);
      box.dead = true;
      for (const entry of box.entries) entry.release();
      box.entries = [];
      this.write(link, { t: "leave" });
      link.close();
    };
    box.onDrained = finish;
    timer = this.clock.setTimer(finish, LEAVE_FLUSH_MS);
    this.shutdown("closed", { reason: "local" });
  }

  /**
   * Gives up the seat on the live connection and resolves only when the relay confirmed it (its
   * `bye: left`, or the seat is gone for another reason: kicked, room closed). The token stays until
   * then. Rejects, with the seat and token untouched, when there is no live connection, the link is
   * lost or nothing answers within `timeoutMs`; a later `resume` plus `leave` can finish it.
   */
  leaveConfirmed(timeoutMs = 8000): Promise<void> {
    if (this.status !== "connected" || !this.link) {
      return Promise.reject(new RelayError("closed", "not connected"));
    }
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const offs: (() => void)[] = [];
      let timer: unknown;
      const settle = (error?: Error) => {
        if (settled) return;
        settled = true;
        this.clock.clearTimer(timer);
        for (const off of offs) off();
        if (error) reject(error);
        else resolve();
      };
      offs.push(
        this.on("closed", ({ reason }) => {
          if (reason === "left" || reason === "kicked" || reason === "room-closed") settle();
          else settle(new RelayError("closed", "connection closed before the relay answered"));
        }),
        this.on("status", (status) => {
          // "closed" is not a loss here: the `closed` event with the reason follows it at once.
          if (status === "reconnecting" || status === "idle") {
            settle(new RelayError("closed", "connection lost before the relay answered"));
          }
        }),
      );
      timer = this.clock.setTimer(
        () => settle(new RelayError("closed", "the relay did not answer")),
        timeoutMs,
      );
      this.transmit({ t: "leave" });
    });
  }

  /** Closes the socket but keeps the seat (the token) so `resume` still works. No reconnect. */
  close(): void {
    if (this.status === "idle" || this.status === "closed") return;
    this.shutdown("closed", { reason: "local" });
  }

  /** Latest relay ping round trip in ms; null until the first pong of this connection. */
  rtt(): number | null {
    return this.latestRtt;
  }

  /** Estimate of the relay's clock, ms. */
  serverNow(): number {
    return this.clock.now() + this.offset;
  }

  on<K extends keyof RoomEvents>(event: K, listener: (payload: RoomEvents[K]) => void): () => void {
    const set = this.listeners.get(event) ?? new Set<Listener>();
    this.listeners.set(event, set);
    set.add(listener);
    return () => void set.delete(listener);
  }

  // -- connecting ----------------------------------------------------------

  /** Only a client that talks to a relay over the network needs the browser to pack; local play does not. */
  private refusesOldBrowser(): boolean {
    return this.options.transport.local !== true && !supportsPacking();
  }

  private begin(first: ClientMessage, code: string | null = null): Promise<RoomInfo> {
    // Nothing may change before this check passes, or a rejected call would corrupt a live client.
    if (this.status !== "idle" && this.status !== "closed") {
      return Promise.reject(new Error("RoomClient is already in use; make a new one"));
    }
    if (this.refusesOldBrowser()) return Promise.reject(oldBrowser());
    this.code = code;
    this.room = null;
    this.me = null;
    this.closeInfo = null;
    this.attempts = 0;
    this.setStatus("connecting");
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
      this.openLink(first);
    });
  }

  private openLink(first: ClientMessage) {
    const generation = ++this.generation;
    const live = () => generation === this.generation;
    this.handshakeTimer = this.clock.setTimer(() => {
      this.handshakeTimer = undefined;
      if (!live()) return;
      this.abandonLink();
      this.linkLost("handshake timed out");
    }, HANDSHAKE_TIMEOUT_MS);
    this.dropInbox();
    const inbox: Inbox = { items: [], running: false, dead: false };
    this.inbox = inbox;
    this.linkClosed = false;
    try {
      this.link = this.transport.open({
        onOpen: () => {
          if (live() && this.link) this.write(this.link, first);
        },
        onMessage: (message) => live() && this.receive(inbox, message),
        onClose: () => {
          if (!live()) return;
          // At once: the close itself may wait behind unpacks, but nothing may be sent meanwhile.
          this.linkClosed = true;
          this.receive(inbox, null);
        },
      });
    } catch {
      this.abandonLink();
      this.linkLost("could not open a connection");
    }
  }

  private get transport(): Transport {
    return this.options.transport;
  }

  private abandonLink() {
    this.generation++;
    this.stopTimers();
    this.dropOutbox();
    this.dropInbox();
    const link = this.link;
    this.link = null;
    link?.close();
  }

  private stopTimers() {
    if (this.pingTimer !== undefined) this.clock.clearTimer(this.pingTimer);
    if (this.handshakeTimer !== undefined) this.clock.clearTimer(this.handshakeTimer);
    this.handshakeTimer = undefined;
    if (this.reconnectTimer !== undefined) this.clock.clearTimer(this.reconnectTimer);
    this.pingTimer = undefined;
    this.reconnectTimer = undefined;
  }

  private shutdown(status: RoomStatus, closed: RoomEvents["closed"]) {
    this.abandonLink();
    const pending = this.pending;
    this.pending = null;
    pending?.reject(new RelayError("closed", closed.message ?? "connection closed"));
    // Set before the status changes, so a status listener can already read why.
    this.closeInfo = closed;
    this.setStatus(status);
    this.emit("closed", closed);
  }

  /** The link ended or never worked: fail the first call, or retry when we already have a seat. */
  private linkLost(message: string) {
    this.link = null;
    this.stopTimers();
    this.dropOutbox();
    this.dropInbox();
    if (this.pending) {
      this.pending.reject(new RelayError("closed", message));
      this.pending = null;
      this.setStatus("idle");
      return;
    }
    if (this.status === "closed" || this.status === "idle") return;
    // The relay's drain time is over: it (or the room) is gone, retrying cannot help. This is the
    // old relay removed after its hour; only a newer page can go on.
    if (this.pastDrain()) {
      this.shutdown("closed", { reason: "outdated", message: message });
      return;
    }
    this.setStatus("reconnecting");
    this.scheduleReconnect();
  }

  /** True when a drain time is known and the relay's clock has passed it. */
  private pastDrain(): boolean {
    return this.drainAt !== null && this.serverNow() >= this.drainAt;
  }

  private scheduleReconnect() {
    const { minMs, maxMs } = this.options.reconnect ?? { minMs: 500, maxMs: 8000 };
    const base = Math.min(maxMs, minMs * 2 ** Math.min(this.attempts, 20));
    const delay = base * (0.5 + Math.random() * 0.5);
    this.attempts++;
    this.reconnectTimer = this.clock.setTimer(() => {
      this.reconnectTimer = undefined;
      const token = this.code ? this.storage.get(this.key(this.code)) : null;
      if (this.code === null || token === null) return this.resumeFailed("seat token missing");
      this.openLink(this.resumeMessage(this.code, token));
    }, delay);
  }

  private resumeFailed(message: string, code?: ErrorCode) {
    this.forgetToken();
    this.shutdown("closed", {
      reason: "resume-failed",
      message,
      ...(code !== undefined && { code }),
    });
  }

  // -- incoming ------------------------------------------------------------

  private handle(message: ServerMessage) {
    switch (message.t) {
      case "welcome":
        return this.onWelcome(message);
      case "pong":
        return this.onPong(message);
      case "committed":
        return this.emit("committed", message.seq);
      case "error":
        return this.onError(message);
      case "bye":
        if (
          message.reason === "kicked" ||
          message.reason === "left" ||
          message.reason === "room-closed"
        ) {
          this.forgetToken();
        }
        return this.shutdown("closed", {
          reason: message.reason,
          ...(message.message !== undefined && { message: message.message }),
          ...(message.why !== undefined && { why: message.why }),
        });
    }
    const room = this.room;
    if (!room || this.status !== "connected") return;
    switch (message.t) {
      case "peer": {
        const { peer } = message;
        let peers: PeerInfo[];
        if (message.ev === "leave" || message.ev === "kick") {
          peers = room.peers.filter((p) => p.id !== peer.id);
        } else if (room.peers.some((p) => p.id === peer.id)) {
          peers = room.peers.map((p) => (p.id === peer.id ? peer : p));
        } else {
          peers = [...room.peers, peer];
        }
        this.updateRoom({ ...room, peers });
        this.emit("peer", { ev: message.ev, peer });
        return;
      }
      case "host": {
        this.updateRoom({ ...room, hostId: message.hostId, epoch: message.epoch });
        const isHost = message.hostId !== null && message.hostId === this.me;
        this.emit("host", {
          hostId: message.hostId,
          epoch: message.epoch,
          isHost,
          checkpoint: isHost ? (message.checkpoint ?? null) : null,
        });
        return;
      }
      case "room":
        this.updateRoom({ ...room, locked: message.locked, maxPeers: message.maxPeers });
        return;
      case "drain":
        this.setDrain(typeof message.at === "number" ? message.at : null);
        return;
      case "owner":
        return this.onOwner(room, message);
      case "msg":
        this.emit("message", { from: message.from, ch: message.ch, d: message.d });
        return;
      case "alarm":
        this.emit("alarm", message.id);
    }
  }

  /** Keeps `room.fixedOwner` current and tells listeners. A message of the wrong type is ignored. */
  private onOwner(room: RoomInfo, message: Extract<ServerMessage, { t: "owner" }>) {
    const { deadline, loading, waitMs } = message as {
      deadline: unknown;
      loading: unknown;
      waitMs: unknown;
    };
    if (!room.fixedOwner) return;
    if (deadline !== null && !isFiniteNumber(deadline)) return;
    if (typeof loading !== "boolean" || !isFiniteNumber(waitMs)) return;
    if (deadline !== null && loading) return;
    this.updateRoom({ ...room, fixedOwner: { ...room.fixedOwner, deadline, loading, waitMs } });
    this.emit("owner", { deadline, loading, waitMs });
  }

  private onWelcome(message: Extract<ServerMessage, { t: "welcome" }>) {
    const previous = this.room;
    this.me = message.you;
    this.code = message.room.code;
    this.storage.set(this.key(message.room.code), message.token);
    this.room = checkedRoom(message.room);
    this.offset = message.now - this.clock.now();
    this.bestRtt = Number.POSITIVE_INFINITY;
    this.latestRtt = null;
    this.lastPing = null;
    this.attempts = 0;
    if (this.handshakeTimer !== undefined) this.clock.clearTimer(this.handshakeTimer);
    this.handshakeTimer = undefined;
    this.setStatus("connected");
    this.setDrain(typeof message.drainAt === "number" ? message.drainAt : null);
    this.emit("room", this.room);
    const { hostId, epoch } = this.room;
    // Host changes that happened while we were away. If we are host, the relay follows up with `host` + checkpoint.
    if (
      hostId !== null &&
      hostId !== message.you &&
      (previous?.hostId !== hostId || previous.epoch !== epoch)
    ) {
      this.emit("host", { hostId, epoch, isHost: false, checkpoint: null });
    }
    this.ping();
    const pending = this.pending;
    this.pending = null;
    pending?.resolve(this.room);
  }

  private ping() {
    const n = ++this.pingN;
    this.lastPing = { n, sentAt: this.clock.now() };
    if (this.link) this.write(this.link, { t: "ping", n });
    this.pingTimer = this.clock.setTimer(() => this.ping(), this.options.pingIntervalMs ?? 10_000);
  }

  private onPong(message: Extract<ServerMessage, { t: "pong" }>) {
    if (this.lastPing?.n !== message.n) return;
    const { sentAt } = this.lastPing;
    this.lastPing = null;
    const rtt = this.clock.now() - sentAt;
    this.latestRtt = rtt;
    if (rtt < this.bestRtt) {
      this.bestRtt = rtt;
      this.offset = message.now - (sentAt + rtt / 2);
    }
  }

  private onError(message: Extract<ServerMessage, { t: "error" }>) {
    if (this.handshakeTimer !== undefined) this.clock.clearTimer(this.handshakeTimer);
    this.handshakeTimer = undefined;
    if (this.pending) {
      // A first resume (`code` is only set for one) that the relay refuses for good: the stored
      // seat is stale, so forget it instead of offering it again on every reload.
      if (
        this.code !== null &&
        (message.code === "bad-token" || message.code === "room-not-found")
      ) {
        this.forgetToken();
      }
      this.pending.reject(new RelayError(message.code, message.message));
      this.pending = null;
      this.abandonLink();
      this.setStatus("idle");
      return;
    }
    this.emit("error", {
      code: message.code,
      message: message.message,
      ...(message.seq !== undefined && { seq: message.seq }),
    });
    // An error while reconnecting means the resume was refused (the relay closes the socket after it).
    if (this.status === "reconnecting") {
      if (message.code === "bad-token" || message.code === "room-not-found") {
        if (this.pastDrain()) {
          // The room was closed for the update while this peer was away, so it never got the bye.
          this.forgetToken();
          this.shutdown("closed", { reason: "outdated", message: message.message });
        } else this.resumeFailed(message.message, message.code);
      } else if (message.code === "game-mismatch") {
        // This page is another version than the room. The token stays: it is shared (localStorage)
        // with the tab of the right version. The page shows its "new version" screen.
        this.shutdown("closed", {
          reason: "outdated",
          message: message.message,
          code: "game-mismatch",
        });
      } else if (message.code === "unsupported-version" || message.code === "draining") {
        // Retrying cannot help: only a newer page can. The seat is kept for that page.
        this.shutdown("closed", { reason: "outdated", message: message.message });
      } else {
        this.abandonLink();
        this.scheduleReconnect();
      }
    }
  }

  // -- helpers -------------------------------------------------------------

  private key(code: string): string {
    return `games:seat:${this.options.game}:${code.toUpperCase()}`;
  }

  /** A resume carries the page's game and version, so the relay can refuse a mismatch first. */
  private resumeMessage(code: string, token: string): ClientMessage {
    return {
      t: "resume",
      v: PROTOCOL_VERSION,
      code,
      token,
      game: this.options.game,
      gameVersion: this.options.gameVersion,
    };
  }

  private forgetToken() {
    if (this.code !== null) this.storage.remove(this.key(this.code));
  }

  /** Queues the frame behind any that wait. Returns false (dropped) unless connected. */
  private transmit(message: ClientMessage, opts?: CommitOptions): boolean {
    if (this.status !== "connected" || !this.link || this.linkClosed) return false;
    // A `now` commit goes out raw: one the relay would refuse for its size takes the packed path.
    if (message.t === "commit" && opts?.now && wireBytes(message) <= LIMITS.maxMessageBytes) {
      this.sendNow(message, opts);
      return true;
    }
    const box = this.outbox;
    const waiting = box.entries.length > 0;
    const entry: OutEntry = {
      frame: message,
      pack: opts?.pack === true,
      opts,
      work: null,
      replaceable: message.t === "commit" && message.out.length === 0,
      release: () => undefined,
    };
    if (!waiting) {
      const work = startPackFrame(message, entry.pack);
      // Nothing to wait for and nothing in front: out it goes, in this very call.
      if (!(work instanceof Promise)) {
        this.deliver(this.link, work, opts);
        return true;
      }
      entry.work = work;
    }
    this.queue(box, entry);
    return true;
  }

  /** Adds an entry to the outbox, or lets a waiting save be replaced by this newer one. */
  private queue(box: Outbox, entry: OutEntry) {
    const last = box.entries[box.entries.length - 1];
    if (last && entry.replaceable && last.replaceable && last.work === null) {
      const before = last.frame as Extract<ClientMessage, { t: "commit" }>;
      const now = entry.frame as Extract<ClientMessage, { t: "commit" }>;
      entry.frame = {
        ...now,
        ...(now.realtimePhase === undefined &&
          before.realtimePhase !== undefined && { realtimePhase: before.realtimePhase }),
        ...(now.owner === undefined && before.owner !== undefined && { owner: before.owner }),
      };
      last.release();
      box.entries[box.entries.length - 1] = entry;
    } else {
      box.entries.push(entry);
    }
    entry.release = holdPack();
    box.link ??= this.link;
    if (!box.running) void this.drainOutbox(box);
  }

  private async drainOutbox(box: Outbox) {
    box.running = true;
    try {
      while (!box.dead && box.entries.length > 0) {
        const entry = box.entries[0] as OutEntry;
        try {
          entry.work ??= startPackFrame(entry.frame, entry.pack);
          const frame = await entry.work;
          if (box.dead) return;
          // Dropped (by a `now` commit) or replaced while it was packing: look again.
          if (box.entries[0] !== entry) continue;
          box.entries.shift();
          const { link } = box;
          const live = this.link === link && this.status === "connected" && !this.linkClosed;
          if (link && (box.detached || live)) this.deliver(link, frame, entry.opts);
          entry.release();
        } catch (error) {
          // A frame that cannot be packed or sent is lost like one on a dropped socket; the rest go on.
          if (box.dead) return;
          if (box.entries[0] === entry) box.entries.shift();
          entry.release();
          const onWire = entry.opts?.onWire;
          if (onWire) queueMicrotask(() => onWire(0, false));
          console.error(error);
        }
      }
      if (!box.dead) box.onDrained?.();
    } finally {
      box.running = false;
    }
  }

  /** The frame goes to the relay unless it is over `maxBytes`. Reports to `onWire` later, never inside the caller. */
  private deliver(link: TransportLink, frame: ClientMessage, opts?: SendOptions) {
    const measured =
      opts?.maxBytes !== undefined || opts?.headMaxBytes !== undefined || opts?.onWire;
    const bytes = measured ? wireBytes(frame) : 0;
    const sent = fitsLimits(frame, bytes, opts);
    if (sent) this.write(link, frame);
    const onWire = opts?.onWire;
    if (onWire) queueMicrotask(() => onWire(bytes, sent));
  }

  /**
   * A `now` commit goes out at once, raw (never packed). Waiting saves (commits without `out`) are
   * dropped, their seqs are older. Every other waiting entry (a commit with a view, a send) goes out
   * first, raw, in queue order, so the relay sees the seqs in order. One packing right now is not
   * sent again: the drain loop sees it is no longer at the front. Raw frames are measured raw:
   * `maxBytes` and `headMaxBytes` apply to the bytes that really go on the wire here.
   */
  private sendNow(message: ClientMessage, opts: CommitOptions) {
    const box = this.outbox;
    const link = this.link;
    const waiting = box.entries;
    box.entries = [];
    for (const entry of waiting) {
      entry.release();
      const save = entry.frame.t === "commit" && entry.frame.out.length === 0;
      if (!save && link) this.deliverRaw(link, escapeFrame(entry.frame), entry.opts);
    }
    if (link) this.deliver(link, escapeFrame(message), opts);
  }

  /** Sends an unpacked frame unless it is over `maxBytes` (or the relay's message limit). */
  private deliverRaw(link: TransportLink, frame: ClientMessage, opts?: SendOptions) {
    const bytes = wireBytes(frame);
    const sent =
      (opts?.maxBytes !== undefined || bytes <= LIMITS.maxMessageBytes) &&
      fitsLimits(frame, bytes, opts);
    if (sent) this.write(link, frame);
    const onWire = opts?.onWire;
    if (onWire) queueMicrotask(() => onWire(bytes, sent));
  }

  private dropOutbox() {
    const box = this.outbox;
    if (box.dead) return;
    box.dead = true;
    for (const entry of box.entries) entry.release();
    box.entries = [];
    this.outbox = newOutbox();
  }

  // -- inbox ---------------------------------------------------------------

  /** `null`: the link closed. Handled at once when nothing waits in front of it. */
  private receive(inbox: Inbox, message: ServerMessage | null) {
    // A pong only measures time: it must not wait behind an unpack.
    if (message?.t === "pong") return this.handle(message);
    // A packed `msg` is inflated only when the host sent it. The host is the one as of the frame
    // before this one, so with frames waiting in front the unpack starts later, in `drainInbox`.
    const idle = inbox.items.length === 0 && !inbox.running;
    const host = this.room?.hostId ?? null;
    let work: InItem["message"];
    if (message === null) work = null;
    else if (idle) work = startUnpackMessage(message, host);
    if (idle && !(work instanceof Promise)) {
      if (work === null) this.linkLost("connection closed before welcome");
      else if (work) this.handle(work);
      return;
    }
    inbox.items.push({ message: work, raw: message, release: holdPack() });
    if (!inbox.running) void this.drainInbox(inbox);
  }

  private async drainInbox(inbox: Inbox) {
    inbox.running = true;
    try {
      while (!inbox.dead && inbox.items.length > 0) {
        const item = inbox.items[0] as InItem;
        let message: ServerMessage | null;
        try {
          if (item.message === undefined && item.raw) {
            item.message = startUnpackMessage(item.raw, this.room?.hostId ?? null);
          }
          message = (await item.message) ?? null;
        } catch {
          message = item.raw; // could not be unpacked: handled as received
        }
        if (inbox.dead) return;
        inbox.items.shift();
        try {
          if (message === null) this.linkLost("connection closed before welcome");
          else this.handle(message);
        } catch (error) {
          console.error(error);
        } finally {
          item.release();
        }
      }
    } finally {
      inbox.running = false;
    }
  }

  private dropInbox() {
    const inbox = this.inbox;
    if (inbox.dead) return;
    inbox.dead = true;
    for (const item of inbox.items) item.release();
    inbox.items = [];
  }

  private hostOnly(build: (epoch: number) => ClientMessage, opts?: CommitOptions): boolean {
    if (!this.isHost) return false;
    return this.transmit(build(this.epoch), opts);
  }

  private setStatus(status: RoomStatus) {
    if (this.status === status) return;
    this.status = status;
    this.emit("status", status);
  }

  private setDrain(at: number | null) {
    if (this.drainAt === at) return;
    this.drainAt = at;
    this.emit("drain", at);
  }

  private updateRoom(room: RoomInfo) {
    this.room = room;
    this.emit("room", room);
  }

  private emit<K extends keyof RoomEvents>(event: K, payload: RoomEvents[K]) {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of [...set]) {
      try {
        (listener as (payload: RoomEvents[K]) => void)(payload);
      } catch (error) {
        // Surface it without breaking the other listeners or message handling.
        queueMicrotask(() => {
          throw error;
        });
      }
    }
  }
}
