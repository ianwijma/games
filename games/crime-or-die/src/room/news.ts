/** What the phone has news about (feedback 135): now only messages in the chat. */
import type { RealtimeBoardProps } from "@games/realtime";
import { useCallback, useState, useSyncExternalStore } from "react";

// biome-ignore lint/suspicious/noExplicitAny: the chat is the same for every game
type Chat = NonNullable<RealtimeBoardProps<any, any, any, any, any, any>["chat"]>;
type Message = ReturnType<Chat["messages"]["getSnapshot"]>[number];

/**
 * How many messages of others came in after the last one they saw. `since`: when they came in here, so what was said
 * before that is no news.
 */
export function unreadIn(
  messages: readonly Message[],
  seen: string | null,
  me: string | null,
  since: number,
): number {
  const from = seen === null ? 0 : messages.findIndex((m) => m.id === seen) + 1;
  return messages.slice(from).filter((m) => m.from !== me && m.at >= since).length;
}

const nothing = () => () => {};
const NONE: readonly Message[] = [];
/** How many messages they did not read yet, and how to say that they did. */
export function useUnread(
  chat: Chat | undefined,
  me: string | null,
  now: () => number,
): { unread: number; read: () => void } {
  const store = chat?.messages;
  const snapshot = useCallback(() => store?.getSnapshot() ?? NONE, [store]);
  const messages = useSyncExternalStore(store?.subscribe ?? nothing, snapshot, snapshot);
  const [since] = useState(now);
  const [seen, setSeen] = useState<string | null>(null);
  // One of their own that is still on its way gets another name later, so that one is no landmark.
  const last = messages.filter((m) => m.state === undefined).pop()?.id ?? null;
  const read = useCallback(() => setSeen(last), [last]);
  return { unread: unreadIn(messages, seen, me, since), read };
}
