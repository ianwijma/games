import type {
  ByeWhy,
  Checkpoint,
  ClientMessage,
  ErrorCode,
  PeerId,
  PeerInfo,
  RealtimePhase,
  RoomInfo,
  RoomMode,
  ServerMessage,
} from "@games/protocol";
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  LIMITS,
  normalizeCode,
  PROTOCOL_VERSION,
  parseClientMessage,
} from "@games/protocol";
import { type Clock, systemClock } from "./clock";
import {
  type HubSnapshot,
  parseSnapshot,
  type RestoreResult,
  type RoomSnapshot,
  SNAPSHOT_FORMAT,
} from "./snapshot";

/** The seq of a raw message that claims to be a commit, so a refusal can name it. Never throws. */
function rawCommitSeq(raw: unknown): number | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const o = raw as { t?: unknown; seq?: unknown };
  return o.t === "commit" && typeof o.seq === "number" && Number.isFinite(o.seq)
    ? o.seq
    : undefined;
}

export interface Connection {
  send(message: ServerMessage): void;
  /** The hub calls this after sending `bye`, and on pre-join failures. */
  close(): void;
  /** Bytes queued on the socket, if known. */
  readonly bufferedAmount?: number;
}

export interface Session {
  receive(message: unknown): void;
  disconnected(): void;
}

export interface HubOptions {
  clock?: Clock;
  randomBytes?: (n: number) => Uint8Array;
  emptyRoomTtlMs?: number;
  defaultMaxPeers?: number;
  maxRooms?: number;
  allowedGames?: readonly string[];
  volatileDropBytes?: number;
  rateLimit?: { burst: number; perSecond: number };
  /** The bucket of a room's current host. Defaults to `rateLimit` if that is set, else 240 burst, 120/s. */
  hostRate?: { burst: number; perSecond: number };
}

/** One live connection. `seat` stays set after a disconnect so a zombie socket can be recognised. */
interface Ctx {
  conn: Connection;
  seat: Seat | null;
  room: Room | null;
  /** Connection was closed by the hub (pre-join failure, leave, kick); ignore everything after. */
  done: boolean;
  tokens: number;
  lastRefill: number;
}

interface Seat {
  info: PeerInfo;
  token: string;
  /** The currently attached connection, null while disconnected. */
  ctx: Ctx | null;
}

/**
 * The owner of a fixed-owner room. Present: `deadline` null, `loading` false. Waiting: `deadline`
 * set (the owner is gone or hidden, the room closes then). Loading: `deadline` null, `loading`
 * true (the owner's page is back as host and has no playable head yet; nothing closes the room).
 */
interface OwnerState {
  creator: PeerId;
  /** Length of the next wait. A running wait keeps its own length. */
  waitMs: number;
  deadline: number | null;
  loading: boolean;
  /** Closes the room at `deadline`. */
  timer: unknown;
  /** False until the election at create has run: that first host is not a host change. */
  settled: boolean;
}

interface Room {
  code: string;
  game: string;
  gameVersion: number;
  mode: RoomMode;
  hostId: PeerId | null;
  epoch: number;
  locked: boolean;
  /** Only real-time rooms leave "lobby". "playing" turns the host watchdog on. */
  phase: RealtimePhase;
  /** Watchdog timer, tied to the epoch it was armed under. Separate from the game alarms. */
  watchdog: { handle: unknown; epoch: number } | null;
  /** Hosts the watchdog removed; not candidates until they resume or send a game message. */
  removed: Set<PeerId>;
  /**
   * Hosts the watchdog already tried in this run of timeouts. The next host is taken from the
   * candidates not in this set; when every candidate was tried the set restarts. Cleared when the
   * host shows progress (a second accepted commit within one epoch: the first is only the
   * takeover commit that any live page makes, even when its worker is stuck).
   */
  tried: Set<PeerId>;
  /** Accepted commits since the host last changed. */
  epochCommits: number;
  maxPeers: number;
  /** Insertion order is the tie-break for host election. */
  seats: Map<PeerId, Seat>;
  checkpoint: Checkpoint | null;
  /** `at` is absolute relay-clock time, kept so a snapshot can re-arm the alarm in a new process. */
  alarms: Map<string, { at: number; handle: unknown }>;
  /** Alarms that fired while there was no host. */
  dueAlarms: Set<string>;
  emptyTimer: unknown;
  /** Relay-clock time the last peer disconnected; null while anyone is connected. */
  emptySince: number | null;
  /** Set for a fixed-owner room (`create { fixedOwner }`). It has no empty-room expiry. */
  owner: OwnerState | null;
  /** The lock follows the round: locked once the phase is "ended", never by the host. */
  lateJoin: boolean;
}

/**
 * Added to the checkpoint `seq` of every restored room. After a crash the snapshot can be a few
 * commits older than what clients last saw, and a client ignores views with a lower `seq` than
 * its current one. The gap makes the first commit after a restore newer than anything seen before.
 * A room restored with no checkpoint restarts at seq 1, so clients must also accept any view after
 * a reconnect or a host change (the turn-based runtime does).
 */
export const RESTORE_SEQ_GAP = 1_000_000;

/** A host of a "playing" real-time room that commits nothing for this long is replaced. */
export const WATCHDOG_MS = 3000;

const ID_ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

const DRAINING_TEXT = "a new version is out: reload the page";

const hostOnlyTypes = new Set(["commit", "alarm", "room", "kick", "handoff"]);

export class Hub {
  private readonly rooms = new Map<string, Room>();
  private readonly clock: Clock;
  private readonly random: (n: number) => Uint8Array;
  private readonly emptyRoomTtlMs: number;
  private readonly defaultMaxPeers: number;
  private readonly maxRooms: number;
  private readonly allowedGames: readonly string[] | undefined;
  private readonly volatileDropBytes: number;
  private readonly rate: { burst: number; perSecond: number };
  private readonly hostRate: { burst: number; perSecond: number };
  private changes = 0;
  /** Relay-clock time at which every remaining room is closed; null while not draining. */
  private drainAt: number | null = null;
  private drainTimer: unknown;

  constructor(options: HubOptions = {}) {
    this.clock = options.clock ?? systemClock;
    this.random =
      options.randomBytes ?? ((n) => globalThis.crypto.getRandomValues(new Uint8Array(n)));
    this.emptyRoomTtlMs = options.emptyRoomTtlMs ?? 30 * 60_000;
    this.defaultMaxPeers = options.defaultMaxPeers ?? 16;
    this.maxRooms = options.maxRooms ?? 10_000;
    this.allowedGames = options.allowedGames;
    this.volatileDropBytes = options.volatileDropBytes ?? 64 * 1024;
    this.rate = options.rateLimit ?? { burst: 120, perSecond: 60 };
    this.hostRate = options.hostRate ?? options.rateLimit ?? { burst: 240, perSecond: 120 };
  }

  /** Cancels every timer and forgets all rooms. Call when shutting the relay down. */
  close() {
    this.clearDrainTimer();
    for (const room of [...this.rooms.values()]) this.deleteRoom(room);
  }

  /**
   * Drain: a newer relay version is live and this one is going away. `at` is a time on the hub's
   * clock; `null` calls the drain off. Calling it again with the same value does nothing, so a
   * shell can call it on every poll.
   *
   * While draining no room is created or joined (`resume` still works). Rooms not in progress
   * (turn-based: unlocked; real-time: phase "lobby") are closed at once with `bye { why: "update" }`
   * and so is any room that stops being in progress later. Rooms in progress are told `drain`
   * and live until `at`, when every room left is closed. An `at` in the past closes everything now.
   * The drain state is not part of a snapshot: the shell applies it again after a restart.
   */
  drain(at: number | null): void {
    if (at === this.drainAt) return;
    this.clearDrainTimer();
    this.drainAt = at;
    if (at === null) {
      for (const room of this.rooms.values()) this.broadcast(room, { t: "drain", at: null });
      return;
    }
    const wait = at - this.clock.now();
    if (wait <= 0) {
      this.closeAllForUpdate();
      return;
    }
    this.drainTimer = this.clock.setTimer(() => {
      this.drainTimer = undefined;
      this.closeAllForUpdate();
    }, wait);
    this.applyDrain();
  }

  private clearDrainTimer() {
    if (this.drainTimer === undefined) return;
    this.clock.clearTimer(this.drainTimer);
    this.drainTimer = undefined;
  }

  /** Turn-based: locked. Real-time: past the lobby. */
  private inProgress(room: Room): boolean {
    return room.mode === "turn" ? room.locked : room.phase !== "lobby";
  }

  /** Closes rooms not in progress, tells the others when they end. */
  private applyDrain() {
    if (this.drainAt === null) return;
    for (const room of [...this.rooms.values()]) {
      if (this.inProgress(room)) this.broadcast(room, { t: "drain", at: this.drainAt });
      else this.closeForUpdate(room);
    }
  }

  private closeAllForUpdate() {
    for (const room of [...this.rooms.values()]) this.closeForUpdate(room);
  }

  /** Call after a room's lock or phase may have changed. */
  private checkDrained(room: Room) {
    if (this.drainAt !== null && !this.inProgress(room) && this.rooms.get(room.code) === room) {
      this.closeForUpdate(room);
    }
  }

  private closeForUpdate(room: Room) {
    this.closeRoom(room, "update", "A new version is out. This room was closed.");
  }

  /**
   * Tells every connected seat (pending ones too) that the room is closed and deletes it with its
   * seats, tokens and alarms. `leaving` is the seat that gave the room up itself: it gets `left`.
   */
  private closeRoom(room: Room, why: ByeWhy, message: string, leaving?: Seat) {
    this.changes++;
    for (const seat of this.connectedSeats(room)) {
      const ctx = seat.ctx as Ctx;
      ctx.conn.send(
        seat === leaving
          ? { t: "bye", reason: "left" }
          : { t: "bye", reason: "room-closed", why, message },
      );
      seat.ctx = null;
      seat.info.connected = false;
      this.detach(ctx);
    }
    this.deleteRoom(room);
  }

  /**
   * Increases whenever something a snapshot would contain may have changed. Compare with the value
   * at the last snapshot to skip writing an identical one.
   */
  get revision(): number {
    return this.changes;
  }

  /**
   * Everything needed to carry on in another process: plain JSON-safe data. Checkpoint states are
   * shared by reference, not copied (the hub never mutates them), so serialise without modifying.
   * Connections are not part of it: after `restore` every seat is disconnected.
   */
  snapshot(): HubSnapshot {
    // A snapshot is an intake for every room: a deadline that passed is closed before it is written.
    for (const room of [...this.rooms.values()]) this.ownerExpired(room);
    const rooms: RoomSnapshot[] = [];
    for (const room of this.rooms.values()) {
      const owner = room.owner;
      rooms.push({
        code: room.code,
        game: room.game,
        gameVersion: room.gameVersion,
        mode: room.mode,
        hostId: room.hostId,
        epoch: room.epoch,
        locked: room.locked,
        realtimePhase: room.phase,
        maxPeers: room.maxPeers,
        seats: [...room.seats.values()].map((s) => ({ info: { ...s.info }, token: s.token })),
        checkpoint: room.checkpoint,
        alarms: [...room.alarms].map(([id, { at }]) => ({ id, at })),
        dueAlarms: [...room.dueAlarms],
        emptySince: room.emptySince,
        ...(owner && {
          fixedOwner: {
            creator: owner.creator,
            waitMs: owner.waitMs,
            deadline: owner.deadline,
            loading: owner.loading,
          },
        }),
        ...(room.lateJoin && { lateJoin: true as const }),
      });
    }
    return {
      format: SNAPSHOT_FORMAT,
      protocol: PROTOCOL_VERSION,
      savedAt: this.clock.now(),
      rooms,
    };
  }

  /**
   * Loads a snapshot into an empty hub. Never throws: anything that is not a snapshot of this
   * format and protocol version is refused with a reason and the hub stays empty.
   *
   * Every seat comes back disconnected and every room without a host, under a new epoch, exactly
   * as if all sockets had dropped. Alarms keep their absolute time; one that fell due while no
   * process was running is delivered once to the first host. A room that was empty counts its
   * expiry from when it became empty; a room with connected peers counts from `savedAt`.
   */
  restore(data: unknown): RestoreResult {
    if (this.rooms.size > 0) return { ok: false, reason: "hub is not empty" };
    const parsed = parseSnapshot(data);
    if (!parsed.ok) return parsed;
    const now = this.clock.now();
    const savedAt = Math.min(parsed.snapshot.savedAt, now);
    let expired = 0;
    const skipped = parsed.skipped;
    for (const snap of parsed.snapshot.rooms) {
      if (this.allowedGames && !this.allowedGames.includes(snap.game)) {
        skipped.push(`${snap.code}: game not allowed on this relay`);
        continue;
      }
      const emptySince = Math.min(snap.emptySince ?? savedAt, now);
      // A fixed-owner room has no empty-room expiry: its deadline alone closes it. One that was
      // Waiting keeps its deadline, or is dropped when that passed while no relay was running. One
      // that was Present or Loading has its owner disconnected now, so it starts a fresh wait.
      const fixed = snap.fixedOwner;
      if (
        fixed
          ? fixed.deadline !== null && fixed.deadline <= now
          : emptySince + this.emptyRoomTtlMs <= now
      ) {
        expired++;
        continue;
      }
      const room: Room = {
        code: snap.code,
        game: snap.game,
        gameVersion: snap.gameVersion,
        mode: snap.mode,
        hostId: null,
        epoch: snap.epoch + 1,
        locked: snap.locked,
        phase: snap.mode === "realtime" ? (snap.realtimePhase ?? "lobby") : "lobby",
        watchdog: null,
        removed: new Set(),
        tried: new Set(),
        epochCommits: 0,
        maxPeers: snap.maxPeers,
        seats: new Map(
          snap.seats.map((s) => [
            s.info.id,
            { info: { ...s.info, connected: false }, token: s.token, ctx: null },
          ]),
        ),
        checkpoint: snap.checkpoint && {
          seq: snap.checkpoint.seq + RESTORE_SEQ_GAP,
          state: snap.checkpoint.state,
        },
        alarms: new Map(),
        dueAlarms: new Set(snap.dueAlarms),
        emptyTimer: undefined,
        emptySince,
        owner: fixed
          ? {
              creator: fixed.creator,
              waitMs: fixed.waitMs,
              deadline: fixed.deadline ?? now + fixed.waitMs,
              loading: false,
              timer: undefined,
              settled: true,
            }
          : null,
        lateJoin: snap.lateJoin === true,
      };
      this.rooms.set(room.code, room);
      for (const { id, at } of snap.alarms) {
        if (at <= now) room.dueAlarms.add(id);
        else this.armAlarm(room, id, at);
      }
      if (room.owner) this.armOwnerTimer(room);
      else {
        room.emptyTimer = this.clock.setTimer(
          () => this.expire(room),
          emptySince + this.emptyRoomTtlMs - now,
        );
      }
    }
    this.changes++;
    // A draining hub keeps only rooms in progress; restored rooms have no peers to warn.
    this.applyDrain();
    return {
      ok: true,
      rooms: this.rooms.size,
      expired,
      skipped,
      savedAt: parsed.snapshot.savedAt,
    };
  }

  stats(): { rooms: number; peers: number; connected: number; draining: number | null } {
    let peers = 0;
    let connected = 0;
    for (const room of this.rooms.values()) {
      peers += room.seats.size;
      connected += this.connectedSeats(room).length;
    }
    return { rooms: this.rooms.size, peers, connected, draining: this.drainAt };
  }

  connect(connection: Connection): Session {
    const ctx: Ctx = {
      conn: connection,
      seat: null,
      room: null,
      done: false,
      tokens: this.rate.burst,
      lastRefill: this.clock.now(),
    };
    return {
      receive: (message) => this.receive(ctx, message),
      disconnected: () => this.disconnected(ctx),
    };
  }

  // -- message intake ------------------------------------------------------

  private receive(ctx: Ctx, raw: unknown) {
    if (ctx.done) return;
    // Every intake looks at a fixed-owner deadline first, so a late timer cannot let anything in.
    if (ctx.room && this.ownerExpired(ctx.room)) return;
    if (!this.takeToken(ctx))
      return this.fail(ctx, "rate-limited", "too many messages", rawCommitSeq(raw));
    const msg = parseClientMessage(raw);
    if (!msg) return this.fail(ctx, "bad-message", "invalid message", rawCommitSeq(raw));
    if (msg.t !== "ping" && msg.t !== "send") this.changes++;

    const joined = ctx.seat !== null;
    if (!joined) {
      switch (msg.t) {
        case "create":
          return this.create(ctx, msg);
        case "join":
          return this.join(ctx, msg);
        case "resume":
          return this.resume(ctx, msg);
        default:
          return this.fail(ctx, "bad-message", "expected create, join or resume");
      }
    }
    const seat = ctx.seat as Seat;
    const room = ctx.room as Room;
    // A socket that was replaced or already reported as disconnected must not act on its old seat.
    if (seat.ctx !== ctx)
      return this.fail(ctx, "not-host", "connection is no longer attached to its seat");

    if (msg.t === "create" || msg.t === "join" || msg.t === "resume") {
      return this.fail(ctx, "bad-message", "already in a room");
    }
    // A game message shows the page is alive: a host the watchdog removed is a candidate again.
    // Handled before anything can drop the message because the host is missing.
    if (msg.t !== "ping" && msg.t !== "leave" && room.removed.delete(seat.info.id)) {
      this.changes++;
      this.elect(room);
    }
    if (hostOnlyTypes.has(msg.t)) {
      const seq = msg.t === "commit" ? msg.seq : undefined;
      if (room.hostId !== seat.info.id)
        return this.fail(ctx, "not-host", "only the host may do that", seq);
      if ((msg as { epoch: number }).epoch !== room.epoch)
        return this.fail(ctx, "stale-epoch", "stale epoch", seq);
    }
    switch (msg.t) {
      case "send":
        return this.relay(ctx, room, seat, msg);
      case "commit":
        return this.commit(ctx, room, seat, msg);
      case "alarm":
        return this.alarm(ctx, room, msg);
      case "room":
        return this.roomSettings(ctx, room, msg);
      case "kick":
        return this.kick(ctx, room, msg);
      case "handoff":
        return this.handoff(ctx, room, seat, msg);
      case "leave":
        return this.leave(ctx, room, seat);
      case "ping":
        return ctx.conn.send({ t: "pong", n: msg.n, now: this.clock.now() });
    }
  }

  private takeToken(ctx: Ctx): boolean {
    const now = this.clock.now();
    const isHost = ctx.seat !== null && ctx.room !== null && ctx.room.hostId === ctx.seat.info.id;
    const { burst, perSecond } = isHost ? this.hostRate : this.rate;
    ctx.tokens = Math.min(burst, ctx.tokens + ((now - ctx.lastRefill) / 1000) * perSecond);
    ctx.lastRefill = now;
    if (ctx.tokens < 1) return false;
    ctx.tokens -= 1;
    return true;
  }

  /** Reports an error. Before the connection has joined, that is fatal. */
  private fail(ctx: Ctx, code: ErrorCode, message: string, seq?: number): undefined {
    ctx.conn.send(
      seq === undefined ? { t: "error", code, message } : { t: "error", code, message, seq },
    );
    if (!ctx.seat) {
      ctx.done = true;
      ctx.conn.close();
    }
    return undefined;
  }

  // -- lifecycle -----------------------------------------------------------

  private create(ctx: Ctx, msg: Extract<ClientMessage, { t: "create" }>) {
    if (msg.v !== PROTOCOL_VERSION)
      return this.fail(ctx, "unsupported-version", "unsupported protocol version");
    if (this.drainAt !== null) return this.fail(ctx, "draining", DRAINING_TEXT);
    if (this.allowedGames && !this.allowedGames.includes(msg.game)) {
      return this.fail(ctx, "game-mismatch", "game not allowed on this relay");
    }
    if (this.rooms.size >= this.maxRooms) return this.fail(ctx, "server-full", "too many rooms");
    if (msg.lateJoin && msg.mode !== "realtime") {
      return this.fail(ctx, "bad-message", "lateJoin is for real-time rooms");
    }
    const requested = msg.maxPeers ?? this.defaultMaxPeers;
    const room: Room = {
      code: this.newCode(),
      game: msg.game,
      gameVersion: msg.gameVersion,
      mode: msg.mode,
      hostId: null,
      epoch: 0,
      locked: false,
      phase: "lobby",
      watchdog: null,
      removed: new Set(),
      tried: new Set(),
      epochCommits: 0,
      maxPeers: Math.min(Math.max(requested, 1), LIMITS.maxPeersPerRoom),
      seats: new Map(),
      checkpoint: null,
      alarms: new Map(),
      dueAlarms: new Set(),
      emptyTimer: undefined,
      emptySince: null,
      owner: null,
      lateJoin: msg.lateJoin === true,
    };
    this.rooms.set(room.code, room);
    // In a fixed-owner room the creator is the only seat that can ever host.
    const creator = this.addSeat(room, ctx, msg, msg.fixedOwner ? true : undefined);
    if (msg.fixedOwner) {
      room.owner = {
        creator: creator.info.id,
        waitMs: msg.fixedOwner.waitMs,
        deadline: null,
        loading: false,
        timer: undefined,
        settled: false,
      };
    }
    this.sendWelcome(room, creator);
    this.elect(room);
    if (room.owner) room.owner.settled = true;
  }

  private join(ctx: Ctx, msg: Extract<ClientMessage, { t: "join" }>) {
    if (msg.v !== PROTOCOL_VERSION)
      return this.fail(ctx, "unsupported-version", "unsupported protocol version");
    if (this.drainAt !== null) return this.fail(ctx, "draining", DRAINING_TEXT);
    const code = normalizeCode(msg.code);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room || this.ownerExpired(room)) return this.fail(ctx, "room-not-found", "no such room");
    if (room.game !== msg.game || room.gameVersion !== msg.gameVersion) {
      return this.fail(ctx, "game-mismatch", "room runs a different game or version");
    }
    if (room.locked) return this.fail(ctx, "room-locked", "room is locked");
    if (room.seats.size >= room.maxPeers) return this.fail(ctx, "room-full", "room is full");
    this.cancelEmptyTimer(room);
    // Only the creator of a fixed-owner room can host, whatever the guest says it can do.
    const seat = this.addSeat(room, ctx, msg, room.owner ? false : undefined);
    this.sendWelcome(room, seat);
    this.broadcast(room, { t: "peer", ev: "join", peer: { ...seat.info } }, seat.info.id);
    this.elect(room);
  }

  private resume(ctx: Ctx, msg: Extract<ClientMessage, { t: "resume" }>) {
    if (msg.v !== PROTOCOL_VERSION)
      return this.fail(ctx, "unsupported-version", "unsupported protocol version");
    const code = normalizeCode(msg.code);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room || this.ownerExpired(room)) return this.fail(ctx, "room-not-found", "no such room");
    // A tagged resume of another game or version is refused before the seat is touched: the old
    // socket stays. An untagged resume (an older page) cannot be checked.
    if (
      (msg.game !== undefined && msg.game !== room.game) ||
      (msg.gameVersion !== undefined && msg.gameVersion !== room.gameVersion)
    ) {
      return this.fail(ctx, "game-mismatch", "room runs a different game or version");
    }
    let seat: Seat | undefined;
    for (const s of room.seats.values()) if (s.token === msg.token) seat = s;
    if (!seat) return this.fail(ctx, "bad-token", "unknown token");

    const old = seat.ctx;
    if (old) {
      old.conn.send({ t: "bye", reason: "replaced" });
      old.conn.close();
    }
    this.cancelEmptyTimer(room);
    room.removed.delete(seat.info.id);
    seat.ctx = ctx;
    seat.info.connected = true;
    ctx.seat = seat;
    ctx.room = room;
    this.sendWelcome(room, seat);
    this.broadcast(room, { t: "peer", ev: "resume", peer: { ...seat.info } }, seat.info.id);
    // A host that reloads can resume before its old socket is seen to die. The new page has no
    // state, so re-announce it as host under a new epoch, which hands it the checkpoint.
    if (old && room.hostId === seat.info.id) this.setHost(room, seat.info.id);
    else this.elect(room);
  }

  private disconnected(ctx: Ctx) {
    const seat = ctx.seat;
    const room = ctx.room;
    if (!seat || !room || seat.ctx !== ctx) return;
    this.changes++;
    seat.ctx = null;
    seat.info.connected = false;
    this.broadcast(room, { t: "peer", ev: "drop", peer: { ...seat.info } }, seat.info.id);
    if (room.hostId === seat.info.id) this.elect(room);
    this.checkEmpty(room);
  }

  private leave(ctx: Ctx, room: Room, seat: Seat) {
    // The owner giving up its seat ends the room for everyone.
    if (room.owner?.creator === seat.info.id) {
      return this.closeRoom(room, "owner-left", "The owner left. This room was closed.", seat);
    }
    this.removeSeat(room, seat);
    ctx.conn.send({ t: "bye", reason: "left" });
    this.detach(ctx);
    this.broadcast(room, { t: "peer", ev: "leave", peer: { ...seat.info, connected: false } });
    this.afterRemoval(room, seat);
  }

  private kick(ctx: Ctx, room: Room, msg: Extract<ClientMessage, { t: "kick" }>) {
    const target = room.seats.get(msg.peer);
    if (!target || target.ctx === ctx)
      return this.fail(ctx, "bad-message", "cannot kick that peer");
    const targetCtx = target.ctx;
    this.removeSeat(room, target);
    if (targetCtx) {
      targetCtx.conn.send({
        t: "bye",
        reason: "kicked",
        ...(msg.reason !== undefined && { message: msg.reason }),
      });
      this.detach(targetCtx);
    }
    this.broadcast(room, { t: "peer", ev: "kick", peer: { ...target.info, connected: false } });
    this.checkEmpty(room);
  }

  private handoff(ctx: Ctx, room: Room, seat: Seat, msg: Extract<ClientMessage, { t: "handoff" }>) {
    if (room.owner) return this.fail(ctx, "bad-message", "the owner of this room cannot hand over");
    let next: Seat | undefined;
    if (msg.to !== undefined) {
      next = room.seats.get(msg.to);
      if (!next?.ctx || !next.info.canHost || next === seat) {
        return this.fail(ctx, "bad-message", "invalid handoff target");
      }
    } else {
      next = this.candidates(room).find((s) => s !== seat);
      if (!next) return;
    }
    this.setHost(room, next.info.id);
  }

  /** Detaches a connection the hub has closed so later calls on it are no-ops. */
  private detach(ctx: Ctx) {
    ctx.done = true;
    ctx.seat = null;
    ctx.room = null;
    ctx.conn.close();
  }

  private removeSeat(room: Room, seat: Seat) {
    room.seats.delete(seat.info.id);
    seat.info.connected = false;
    seat.ctx = null;
  }

  private afterRemoval(room: Room, seat: Seat) {
    if (room.seats.size === 0) return this.deleteRoom(room);
    if (room.hostId === seat.info.id) this.elect(room);
    this.checkEmpty(room);
  }

  // -- host election -------------------------------------------------------

  private candidates(room: Room): Seat[] {
    // Array.prototype.sort is stable, so equal joinedAt keeps insertion order.
    return this.connectedSeats(room)
      .filter((s) => s.info.canHost && !room.removed.has(s.info.id))
      .sort((a, b) => a.info.joinedAt - b.info.joinedAt);
  }

  /** Runs only when there is no usable host; a connected host is never displaced. */
  private elect(room: Room) {
    const current = room.hostId === null ? undefined : room.seats.get(room.hostId);
    if (current?.ctx && current.info.canHost) return;
    const next = this.candidates(room)[0]?.info.id ?? null;
    if (next === room.hostId) return;
    this.setHost(room, next);
  }

  private setHost(room: Room, hostId: PeerId | null) {
    room.epoch += 1;
    room.hostId = hostId;
    room.epochCommits = 0;
    // Any host change after the first election starts a wait (Present, Loading); a running wait
    // keeps its deadline. The owner message goes out before the host messages of this change.
    if (room.owner?.settled && room.owner.deadline === null) this.startWait(room);
    this.armWatchdog(room);
    for (const seat of this.connectedSeats(room)) {
      if (seat.info.id === hostId) {
        seat.ctx?.conn.send({ t: "host", hostId, epoch: room.epoch, checkpoint: room.checkpoint });
      } else {
        seat.ctx?.conn.send({ t: "host", hostId, epoch: room.epoch });
      }
    }
    const host = hostId === null ? undefined : room.seats.get(hostId);
    if (host?.ctx) {
      for (const id of room.dueAlarms) host.ctx.conn.send({ t: "alarm", id });
      room.dueAlarms.clear();
    }
  }

  // -- host watchdog -------------------------------------------------------

  private cancelWatchdog(room: Room) {
    if (room.watchdog) this.clock.clearTimer(room.watchdog.handle);
    room.watchdog = null;
  }

  /** (Re)starts the watchdog for the current host and epoch, or leaves it off. */
  private armWatchdog(room: Room) {
    this.cancelWatchdog(room);
    if (room.phase !== "playing" || room.hostId === null) return;
    // While the owner's wait runs, the deadline bounds it: the watchdog stays off.
    if (room.owner && room.owner.deadline !== null) return;
    const epoch = room.epoch;
    const handle = this.clock.setTimer(() => this.watchdogFired(room, epoch), WATCHDOG_MS);
    room.watchdog = { handle, epoch };
  }

  private watchdogFired(room: Room, epoch: number) {
    // A timer of an earlier epoch, or of a room that is gone, does nothing.
    if (this.rooms.get(room.code) !== room || room.epoch !== epoch || room.hostId === null) return;
    room.watchdog = null;
    this.changes++;
    room.removed.add(room.hostId);
    room.tried.add(room.hostId);
    const pool = this.candidates(room);
    // Every candidate not tried in this run of timeouts goes first; only when all were tried does
    // the relay go back to one that woke up (and the run starts over).
    let next = pool.find((s) => !room.tried.has(s.info.id));
    if (!next) {
      room.tried.clear();
      next = pool[0];
    }
    this.setHost(room, next?.info.id ?? null);
  }

  // -- in-room traffic -----------------------------------------------------

  private relay(ctx: Ctx, room: Room, seat: Seat, msg: Extract<ClientMessage, { t: "send" }>) {
    const from = seat.info.id;
    const isHost = room.hostId === from;
    let targets: Seat[];
    if (!isHost) {
      if (msg.to !== "host")
        return this.fail(ctx, "not-host", "non-hosts may only send to the host");
      const host = room.hostId === null ? undefined : room.seats.get(room.hostId);
      if (!host) return;
      targets = [host];
    } else if (msg.to === "host") {
      targets = [seat];
    } else if (msg.to === "all") {
      targets = this.connectedSeats(room).filter((s) => s !== seat);
    } else {
      const ids = new Set(typeof msg.to === "string" ? [msg.to] : msg.to);
      targets = [...ids].flatMap((id) => room.seats.get(id) ?? []);
    }
    const ch = msg.ch ?? "reliable";
    for (const target of targets) {
      const conn = target.ctx?.conn;
      if (!conn) continue;
      if (ch === "volatile" && (conn.bufferedAmount ?? 0) > this.volatileDropBytes) continue;
      conn.send({ t: "msg", from, ch, d: msg.d });
    }
  }

  private commit(ctx: Ctx, room: Room, seat: Seat, msg: Extract<ClientMessage, { t: "commit" }>) {
    const min = room.checkpoint ? room.checkpoint.seq + 1 : 0;
    if (msg.seq < min) return this.fail(ctx, "bad-message", "seq must increase", msg.seq);
    room.checkpoint = { seq: msg.seq, state: msg.state };
    ctx.conn.send({ t: "committed", seq: msg.seq });
    if (room.owner && msg.owner !== undefined) this.ownerMark(room, msg.owner);
    if (room.mode === "realtime") {
      if (msg.realtimePhase !== undefined) {
        room.phase = msg.realtimePhase;
        if (room.phase !== "playing") {
          room.removed.clear();
          room.tried.clear();
        }
        // A late-join room stays open while the round runs and locks only when it has ended.
        const locked = room.lateJoin ? room.phase === "ended" : room.phase !== "lobby";
        if (locked !== room.locked) {
          room.locked = locked;
          this.broadcast(room, { t: "room", locked, maxPeers: room.maxPeers });
        }
      }
      this.armWatchdog(room);
      // The host's first commit is the page's takeover commit; a later one means it makes progress.
      room.epochCommits += 1;
      if (room.epochCommits >= 2) room.tried.clear();
    }
    for (const out of msg.out) {
      const targets =
        out.to === "all"
          ? this.connectedSeats(room).filter((s) => s !== seat)
          : [...new Set(typeof out.to === "string" ? [out.to] : out.to)].flatMap(
              (id) => room.seats.get(id) ?? [],
            );
      for (const target of targets) {
        target.ctx?.conn.send({ t: "msg", from: seat.info.id, ch: "reliable", d: out.d });
      }
    }
    this.checkDrained(room);
  }

  private alarm(ctx: Ctx, room: Room, msg: Extract<ClientMessage, { t: "alarm" }>) {
    const existing = room.alarms.get(msg.id);
    if (msg.at === null) {
      if (existing !== undefined) this.clock.clearTimer(existing.handle);
      room.alarms.delete(msg.id);
      room.dueAlarms.delete(msg.id);
      return;
    }
    if (existing === undefined && room.alarms.size >= LIMITS.maxAlarmsPerRoom) {
      return this.fail(ctx, "bad-message", "too many alarms");
    }
    if (existing !== undefined) this.clock.clearTimer(existing.handle);
    room.dueAlarms.delete(msg.id);
    this.armAlarm(room, msg.id, msg.at);
  }

  private armAlarm(room: Room, id: string, at: number) {
    const handle = this.clock.setTimer(
      () => {
        this.changes++;
        room.alarms.delete(id);
        const host = room.hostId === null ? undefined : room.seats.get(room.hostId);
        if (host?.ctx) host.ctx.conn.send({ t: "alarm", id });
        else room.dueAlarms.add(id);
      },
      Math.max(0, at - this.clock.now()),
    );
    room.alarms.set(id, { at, handle });
  }

  private roomSettings(ctx: Ctx, room: Room, msg: Extract<ClientMessage, { t: "room" }>) {
    // One rule in a late-join room: the phase decides the lock, the host cannot change it.
    if (msg.locked !== undefined && room.lateJoin) {
      return this.fail(ctx, "bad-message", "the lock of this room follows the round");
    }
    if (msg.locked !== undefined) room.locked = msg.locked;
    if (msg.maxPeers !== undefined) {
      room.maxPeers = Math.min(Math.max(msg.maxPeers, room.seats.size, 1), LIMITS.maxPeersPerRoom);
    }
    const owner = room.owner;
    if (owner) {
      const waitChanged = msg.ownerWaitMs !== undefined && msg.ownerWaitMs !== owner.waitMs;
      if (msg.ownerWaitMs !== undefined) owner.waitMs = msg.ownerWaitMs;
      // The owner's visible page is back as host: the countdown ends, the load begins.
      if (msg.ownerBack && owner.deadline !== null) {
        this.endWait(room, true);
        this.armWatchdog(room);
      } else if (waitChanged) {
        this.changes++;
        this.broadcastOwner(room);
      }
    }
    const ownerOnly =
      msg.locked === undefined &&
      msg.maxPeers === undefined &&
      (msg.ownerWaitMs !== undefined || msg.ownerBack !== undefined);
    if (ownerOnly) return;
    this.broadcast(room, { t: "room", locked: room.locked, maxPeers: room.maxPeers });
    this.checkDrained(room);
  }

  // -- fixed owner ---------------------------------------------------------

  /** Closes a fixed-owner room whose deadline has passed. True when the room is gone. */
  private ownerExpired(room: Room): boolean {
    const deadline = room.owner?.deadline;
    if (deadline === null || deadline === undefined) return false;
    if (this.rooms.get(room.code) !== room || this.clock.now() < deadline) return false;
    this.closeRoom(room, "owner-gone", "The owner did not come back. This room was closed.");
    return true;
  }

  private armOwnerTimer(room: Room) {
    const owner = room.owner;
    if (!owner) return;
    if (owner.timer !== undefined) this.clock.clearTimer(owner.timer);
    owner.timer = undefined;
    const deadline = owner.deadline;
    if (deadline === null) return;
    owner.timer = this.clock.setTimer(
      () => {
        owner.timer = undefined;
        if (this.rooms.get(room.code) !== room || owner.deadline !== deadline) return;
        // A timer that fires a hair early re-arms itself instead of closing the room too soon.
        if (!this.ownerExpired(room)) this.armOwnerTimer(room);
      },
      Math.max(0, deadline - this.clock.now()),
    );
  }

  private broadcastOwner(room: Room) {
    const owner = room.owner;
    if (!owner) return;
    this.broadcast(room, {
      t: "owner",
      deadline: owner.deadline,
      loading: owner.loading,
      waitMs: owner.waitMs,
    });
  }

  /** Present or Loading to Waiting: a fresh full wait. The watchdog is off until the wait ends. */
  private startWait(room: Room) {
    const owner = room.owner as OwnerState;
    owner.deadline = this.clock.now() + owner.waitMs;
    owner.loading = false;
    this.cancelWatchdog(room);
    this.armOwnerTimer(room);
    this.changes++;
    this.broadcastOwner(room);
  }

  /** Waiting to Loading (`loading`) or Waiting or Loading to Present: no deadline, no timer. */
  private endWait(room: Room, loading: boolean) {
    const owner = room.owner as OwnerState;
    owner.deadline = null;
    owner.loading = loading;
    this.armOwnerTimer(room);
    this.changes++;
    this.broadcastOwner(room);
  }

  /** The `owner` mark of a commit from the current host. */
  private ownerMark(room: Room, mark: "away" | "ready") {
    const owner = room.owner as OwnerState;
    if (mark === "away") {
      if (owner.deadline === null) this.startWait(room);
    } else if (owner.deadline !== null || owner.loading) {
      this.endWait(room, false);
    }
  }

  // -- room bookkeeping ----------------------------------------------------

  private checkEmpty(room: Room) {
    // A socket can report its close after the room is gone (hub shutdown); arm nothing then.
    if (this.rooms.get(room.code) !== room) return;
    // A fixed-owner room is never expired for being empty: an empty one has its owner gone, so its
    // deadline is running and closes it.
    if (room.owner) return;
    if (this.connectedSeats(room).length > 0 || room.emptyTimer !== undefined) return;
    room.emptySince = this.clock.now();
    room.emptyTimer = this.clock.setTimer(() => this.expire(room), this.emptyRoomTtlMs);
  }

  private expire(room: Room) {
    room.emptyTimer = undefined;
    if (this.connectedSeats(room).length > 0) return;
    this.changes++;
    this.deleteRoom(room);
  }

  private cancelEmptyTimer(room: Room) {
    room.emptySince = null;
    if (room.emptyTimer === undefined) return;
    this.clock.clearTimer(room.emptyTimer);
    room.emptyTimer = undefined;
  }

  private deleteRoom(room: Room) {
    this.cancelEmptyTimer(room);
    this.cancelWatchdog(room);
    if (room.owner?.timer !== undefined) this.clock.clearTimer(room.owner.timer);
    for (const { handle } of room.alarms.values()) this.clock.clearTimer(handle);
    room.alarms.clear();
    room.dueAlarms.clear();
    this.rooms.delete(room.code);
  }

  private addSeat(
    room: Room,
    ctx: Ctx,
    opts: { name: string; canHost?: boolean; meta?: PeerInfo["meta"] },
    /** Set in a fixed-owner room: the relay decides who can host, not the device. */
    canHost?: boolean,
  ): Seat {
    const info: PeerInfo = {
      id: this.newPeerId(room),
      name: opts.name,
      connected: true,
      canHost: canHost ?? opts.canHost ?? true,
      joinedAt: this.clock.now(),
    };
    if (opts.meta !== undefined) info.meta = opts.meta;
    const seat: Seat = { info, token: hex(this.random(32)), ctx };
    room.seats.set(info.id, seat);
    ctx.seat = seat;
    ctx.room = room;
    return seat;
  }

  private sendWelcome(room: Room, seat: Seat) {
    const info: RoomInfo = {
      code: room.code,
      game: room.game,
      gameVersion: room.gameVersion,
      mode: room.mode,
      hostId: room.hostId,
      epoch: room.epoch,
      locked: room.locked,
      maxPeers: room.maxPeers,
      peers: [...room.seats.values()].map((s) => ({ ...s.info })),
      ...(room.owner && {
        fixedOwner: {
          creator: room.owner.creator,
          waitMs: room.owner.waitMs,
          deadline: room.owner.deadline,
          loading: room.owner.loading,
        },
      }),
      ...(room.lateJoin && { lateJoin: true as const }),
    };
    seat.ctx?.conn.send({
      t: "welcome",
      you: seat.info.id,
      token: seat.token,
      room: info,
      now: this.clock.now(),
      ...(this.drainAt !== null && { drainAt: this.drainAt }),
    });
  }

  private connectedSeats(room: Room): Seat[] {
    return [...room.seats.values()].filter((s) => s.ctx !== null);
  }

  private broadcast(room: Room, message: ServerMessage, except?: PeerId) {
    for (const seat of this.connectedSeats(room)) {
      if (seat.info.id !== except) seat.ctx?.conn.send(message);
    }
  }

  // -- randomness ----------------------------------------------------------

  /** Rejection sampling keeps every symbol equally likely. */
  private randomSymbols(alphabet: string, length: number): string {
    const limit = 256 - (256 % alphabet.length);
    let out = "";
    while (out.length < length) {
      for (const byte of this.random(length * 2)) {
        if (byte < limit && out.length < length) out += alphabet[byte % alphabet.length];
      }
    }
    return out;
  }

  private newCode(): string {
    for (;;) {
      const code = this.randomSymbols(CODE_ALPHABET, CODE_LENGTH);
      if (!this.rooms.has(code)) return code;
    }
  }

  private newPeerId(room: Room): PeerId {
    for (;;) {
      const id = `p${this.randomSymbols(ID_ALPHABET, 10)}`;
      if (!room.seats.has(id)) return id;
    }
  }
}

function hex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}
