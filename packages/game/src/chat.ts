import { LIMITS } from "@games/protocol";
import type { PlayerId } from "./types";

/**
 * Room chat. It is not game state: nothing of it is in the checkpoint or in a view. A message goes
 * to whoever is host, who stamps it and passes it on to everyone (the relay lets only the host do
 * that). Every device keeps the last messages, so a new host can still hand them to someone who
 * reloads.
 */
export interface ChatMessage {
  /** Unique in the room: the host's epoch and its own counter. */
  id: string;
  from: PlayerId;
  /** The sender's name when it was sent, so it still reads right after they left. */
  name: string;
  text: string;
  /** Relay clock, ms. */
  at: number;
  /** The sender's own number for it, so a message sent twice (the host changed) shows once. */
  n?: string;
  /**
   * A line the host made itself (such as a test tool announcing what it did): `from` is who it is
   * about, and it has no chat budget. Older pages show it as a normal line.
   */
  note?: true;
  /**
   * Only on the sender's device, never on the wire: "sending" until the host passed it on,
   * "failed" when the host refused it.
   */
  state?: "sending" | "failed";
}

/** A sender's number for a message, or null when `value` is not one. */
export const chatNumber = (value: unknown): string | null =>
  typeof value === "string" && value !== "" && value.length <= 24 ? value : null;

/** Why `send` did nothing: no link to the room, nothing to say, or too many messages at once. */
export type ChatSendResult = "sent" | "offline" | "empty" | "slow";

export interface ChatChannel {
  /**
   * "sent" means it left this device. It is in the snapshot at once, with `state: "sending"`
   * until the host passed it on, and is sent again when the host changes before that.
   */
  send(text: string): ChatSendResult;
  /** Oldest first. Referentially stable between changes (suits React's useSyncExternalStore). */
  getSnapshot(): readonly ChatMessage[];
  subscribe(listener: () => void): () => void;
}

export const CHAT = {
  /** Characters (code points) in one message. */
  maxLength: 200,
  /** Messages a device keeps. */
  keep: 100,
  /** Messages the host hands to a device that joins or comes back. */
  backlog: 50,
  /** Messages of its own a device keeps while the host has not passed them on. */
  waiting: 10,
  /** A sender may send this many at once... */
  burst: 5,
  /** ...and earns one more every so many ms. */
  refillMs: 1500,
} as const;

/** One line, trimmed, at most `CHAT.maxLength` characters. Null when nothing is left. */
export function cleanChatText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Control characters and every kind of line break become one space: a message is one line.
  const line = value.replace(/[\p{Cc}\s]+/gu, " ").trim();
  if (line === "") return null;
  return Array.from(line).slice(0, CHAT.maxLength).join("").trim();
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** A message as the host sent it, or null when it is not one. Never trusts lengths. */
export function parseChatMessage(value: unknown): ChatMessage | null {
  if (!isRecord(value)) return null;
  const { id, from, name, at } = value;
  const text = cleanChatText(value.text);
  if (typeof id !== "string" || id === "" || id.length > 40) return null;
  if (typeof from !== "string" || from === "" || from.length > 64) return null;
  if (typeof name !== "string" || name.length > LIMITS.maxNameLength) return null;
  if (typeof at !== "number" || !Number.isFinite(at)) return null;
  if (text === null) return null;
  const n = chatNumber(value.n);
  return {
    id,
    from,
    name,
    text,
    at,
    ...(n !== null && { n }),
    ...(value.note === true && { note: true as const }),
  };
}

/**
 * `log` with the messages of `incoming` it does not hold yet, oldest first, cut to `CHAT.keep`.
 * Returns `log` itself when nothing was new.
 */
export function mergeChat(
  log: readonly ChatMessage[],
  incoming: readonly ChatMessage[],
): readonly ChatMessage[] {
  const known = new Set(log.map((m) => m.id));
  const fresh: ChatMessage[] = [];
  for (const m of incoming) {
    if (known.has(m.id)) continue;
    known.add(m.id);
    fresh.push(m);
  }
  if (fresh.length === 0) return log;
  const last = log[log.length - 1];
  const next = [...log, ...fresh];
  // A backlog can hold messages older than ours (we were away): put them where they belong.
  // The sort is stable, so messages of the same moment keep the order they arrived in.
  if (last && fresh.some((m) => m.at < last.at)) next.sort((a, b) => a.at - b.at);
  return next.slice(-CHAT.keep);
}

/** Spam guard: `CHAT.burst` messages at once, then one per `CHAT.refillMs`. One bucket per sender. */
export function createChatBudget() {
  const buckets = new Map<string, { tokens: number; at: number }>();
  return {
    /** True (and one message spent) when `id` may send at time `now`. */
    take(id: string, now: number): boolean {
      const bucket = buckets.get(id) ?? { tokens: CHAT.burst, at: now };
      const earned = Math.max(0, now - bucket.at) / CHAT.refillMs;
      bucket.tokens = Math.min(CHAT.burst, bucket.tokens + earned);
      bucket.at = now;
      buckets.set(id, bucket);
      if (bucket.tokens < 1) return false;
      bucket.tokens -= 1;
      return true;
    },
    /** Forgets senders that are no longer in the room. */
    keep(ids: Iterable<string>) {
      const alive = new Set(ids);
      for (const id of buckets.keys()) if (!alive.has(id)) buckets.delete(id);
    },
  };
}
