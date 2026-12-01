import type { TokenStorage, Transport, TransportLink } from "@games/net";
import { PROTOCOL_VERSION, type ServerMessage } from "@games/protocol";

/**
 * Leaving a real-time room. The core session's `leave()` sends the message and closes at once, so it
 * cannot say whether the relay removed the seat. This does it step by step with the seat token kept
 * until the relay's answer: reconnect with the token, send `leave`, wait for `bye: left`. A mark in
 * storage ("leaving") stays until then, so a leave whose answer was lost is finished the next time
 * the room is resumed, before play resumes.
 */

/** Mirrors the key `RoomClient` keeps the seat token under. */
export const seatKey = (gameId: string, code: string) =>
  `games:seat:${gameId}:${code.toUpperCase()}`;
export const leavingKey = (gameId: string, code: string) =>
  `games:leaving:${gameId}:${code.toUpperCase()}`;

export const isLeaving = (storage: TokenStorage, gameId: string, code: string) =>
  storage.get(leavingKey(gameId, code)) !== null;

export interface FinishLeaveOptions {
  transport: Transport;
  storage: TokenStorage;
  gameId: string;
  code: string;
  timeoutMs?: number;
}

/**
 * Resolves once the relay no longer has the seat (it said so, or it never had it) and the token and
 * the mark are gone. Rejects when no answer came; the token and the mark then stay for a retry.
 */
export function finishLeave({
  transport,
  storage,
  gameId,
  code,
  timeoutMs = 8000,
}: FinishLeaveOptions): Promise<void> {
  const token = storage.get(seatKey(gameId, code));
  const forget = () => {
    storage.remove(seatKey(gameId, code));
    storage.remove(leavingKey(gameId, code));
  };
  if (token === null) {
    forget();
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    let link: TransportLink | null = null;
    let settled = false;
    const settle = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      link?.close();
      if (error) reject(error);
      else resolve();
    };
    const gone = () => {
      forget();
      settle();
    };
    const timer = setTimeout(() => settle(new Error("The relay did not answer")), timeoutMs);
    const onMessage = (message: ServerMessage) => {
      if (message.t === "welcome") link?.send({ t: "leave" });
      else if (message.t === "bye") {
        if (message.reason === "replaced") settle(new Error("Seat taken by another connection"));
        else gone();
      } else if (message.t === "error") {
        if (message.code === "bad-token" || message.code === "room-not-found") gone();
        else settle(new Error(message.message));
      }
    };
    try {
      link = transport.open({
        onOpen: () => link?.send({ t: "resume", v: PROTOCOL_VERSION, code, token }),
        onMessage,
        onClose: () => settle(new Error("Connection closed before the relay answered")),
      });
    } catch {
      settle(new Error("Could not open a connection"));
    }
  });
}

export interface LeaverSession {
  getSnapshot(): { status: string; code: string | null };
  destroy(): void;
}

/**
 * What "Leave" does. Connected: mark, close, finish the leave with the relay ("left"). Anything
 * else (reconnecting): there is no one to tell, so close for now and keep the seat ("paused").
 * `leave` rejects when the relay could not be reached; the mark then stays for `finishLeave`.
 */
export function createLeaver(options: {
  session: LeaverSession;
  storage: TokenStorage;
  transport: () => Transport;
  gameId: string;
}) {
  const { session, storage, gameId } = options;
  /** Tries the leave (again, after a failure). */
  const retry = async (code: string): Promise<"left"> => {
    await finishLeave({ transport: options.transport(), storage, gameId, code });
    return "left";
  };
  return {
    async leave(): Promise<"left" | "paused"> {
      const { status, code } = session.getSnapshot();
      session.destroy();
      if (code === null) return "left";
      if (status !== "connected") return "paused";
      storage.set(leavingKey(gameId, code), "1");
      return retry(code);
    },
    retry,
  };
}
