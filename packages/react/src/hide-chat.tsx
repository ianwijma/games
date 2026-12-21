"use client";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";

/** Says "hide the chat" and returns the way to take it back. Only `HideChatScope` provides it. */
type Register = () => () => void;
const HideChatContext = createContext<Register | null>(null);

/**
 * Lets a board hide the shell's chat (its button, and its panel if it was open) while `hidden` is
 * true. The chat stays mounted, so its draft and unread count are kept. The chat is hidden while
 * any mounted caller passes true. Outside a round (lobby, results, tests) it does nothing.
 */
export function useHideChat(hidden: boolean): void {
  const register = useContext(HideChatContext);
  useEffect(() => {
    if (!hidden || !register) return;
    return register();
  }, [hidden, register]);
}

/** The chat in a wrapper that is `hidden` while asked. It is always rendered, so it never remounts. */
export function ChatSlot({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  return <div hidden={hidden}>{children}</div>;
}

/** True while the board asks for the chat to be hidden; the chat reads it to drop its peek. */
const ChatHiddenContext = createContext(false);
export const useChatHidden = (): boolean => useContext(ChatHiddenContext);

/** Gives the board `useHideChat` and puts the chat after it, hidden while any caller asks. */
export function HideChatScope({ board, chat }: { board: ReactNode; chat: ReactNode }) {
  const [count, setCount] = useState(0);
  const register = useCallback<Register>(() => {
    setCount((n) => n + 1);
    return () => setCount((n) => n - 1);
  }, []);
  return (
    <HideChatContext.Provider value={register}>
      {board}
      <ChatHiddenContext.Provider value={count > 0}>
        <ChatSlot hidden={count > 0}>{chat}</ChatSlot>
      </ChatHiddenContext.Provider>
    </HideChatContext.Provider>
  );
}
