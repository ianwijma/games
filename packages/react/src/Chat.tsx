"use client";
import {
  CHAT,
  type ChatChannel,
  type ChatMessage,
  type PlayerId,
  type SessionPlayer,
} from "@games/game";
import {
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  CHAT_DOCK_QUERY,
  lastPassedOn,
  sendNote,
  sheetPlacement,
  unreadCount,
  unreadLabel,
} from "./chat-helpers";
import { useChatHidden } from "./hide-chat";
import type { ChatTheme, SeatColours } from "./types";

/** How long a peek stays (ms). The slide in and out are inside it (`.chat-peek` animation). */
export const PEEK_MS = 4000;

const THEME_VARS: readonly [keyof ChatTheme, string][] = [
  ["panel", "--chat-panel"],
  ["text", "--chat-text"],
  ["muted", "--chat-muted"],
  ["border", "--chat-border"],
  ["input", "--chat-input"],
  ["inputText", "--chat-input-text"],
  ["accent", "--chat-accent"],
  ["button", "--chat-button"],
];

/**
 * The colour of a seat in the chat: from the array by seat index (wrapping), or from the game's
 * function of the player and seat; the shell's own colour for the seat when there is none.
 */
export function seatColour(
  colours: SeatColours | undefined,
  player: PlayerId,
  seat: number,
): string {
  const own =
    typeof colours === "function"
      ? colours(player, seat)
      : colours && colours.length > 0
        ? colours[seat % colours.length]
        : undefined;
  return own ?? `var(--p${(seat % 4) + 1})`;
}

/** The theme as inline custom properties; undefined when nothing is set, so no style attribute. */
export function themeStyle(theme: ChatTheme | undefined): CSSProperties | undefined {
  if (!theme) return undefined;
  const style: Record<string, string> = {};
  for (const [key, name] of THEME_VARS) {
    const value = theme[key];
    if (value) style[name] = value;
  }
  return Object.keys(style).length > 0 ? (style as CSSProperties) : undefined;
}

/** What Enter belongs to when it has the focus: a field to type in, or a control it presses. */
const ENTER_TAKERS =
  'input, textarea, select, button, a[href], summary, [contenteditable], [role="button"], [tabindex]:not([tabindex="-1"])';
/** A dialog on screen, the chat's own sheet aside. */
const OPEN_DIALOGS =
  'dialog[open]:not(.chat), [role="dialog"], [role="alertdialog"], [aria-modal="true"]';

/**
 * Tells which button got its focus from a mouse or a finger: such a button was clicked, not
 * walked to, so Enter is not meant for it. `:focus-visible` cannot say this, as it turns on with
 * the next key press. Focus that follows a key (Tab, or Escape giving it back) does not count.
 */
function watchPointerFocus(set: (button: Element | null) => void): () => void {
  let byPointer = false;
  const pointer = () => {
    byPointer = true;
  };
  const key = () => {
    byPointer = false;
  };
  const focus = (event: FocusEvent) => {
    const target = event.target;
    set(byPointer && target instanceof Element && target.matches("button") ? target : null);
  };
  window.addEventListener("pointerdown", pointer, true);
  window.addEventListener("keydown", key, true);
  window.addEventListener("focusin", focus, true);
  return () => {
    window.removeEventListener("pointerdown", pointer, true);
    window.removeEventListener("keydown", key, true);
    window.removeEventListener("focusin", focus, true);
  };
}

/**
 * True for an Enter that nothing else on the page has a use for. `clicked` is the button that has
 * its focus from a pointer, if any.
 */
function freeEnter(event: globalThis.KeyboardEvent, clicked: Element | null): boolean {
  if (event.key !== "Enter" || event.repeat || event.isComposing || event.defaultPrevented) {
    return false;
  }
  if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return false;
  const taker = event.target instanceof Element ? event.target.closest(ENTER_TAKERS) : null;
  if (taker && taker !== clicked) return false;
  return !document.querySelector(OPEN_DIALOGS);
}

const closeKey = (gameId: string | undefined) => `games:chat-close-after-send:${gameId ?? ""}`;

/** The player's saved choice for "Close after sending" on this device; `fallback` if none or unreadable. */
function readCloseAfter(gameId: string | undefined, fallback: boolean): boolean {
  try {
    const saved = localStorage.getItem(closeKey(gameId));
    if (saved === "1") return true;
    if (saved === "0") return false;
  } catch {
    // Storage blocked or unavailable: the game's default stands.
  }
  return fallback;
}

function saveCloseAfter(gameId: string | undefined, value: boolean) {
  try {
    localStorage.setItem(closeKey(gameId), value ? "1" : "0");
  } catch {
    // Not kept; the choice still holds until the page is left.
  }
}

/** What outlives one screen of a room (lobby, round, results): what was read, and since when. */
interface Reading {
  seen: string | null;
  since: number;
}
const readings = new WeakMap<ChatChannel, Reading>();

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

const Bubble = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
    <path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H10l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
  </svg>
);

/**
 * The room's chat as a notepad (docs/design.md). Closed, it is a round button with the number of
 * unread messages. Open, it is a paper slip: beside the table on a wide screen when `dock` is set,
 * otherwise a sheet over the bottom of the screen.
 */
export function Chat({
  chat,
  players,
  me,
  now,
  dock = false,
  fabSlot,
  colours,
  lift,
  theme,
  peek: peekOn = false,
  autoClose,
  gameId,
  inline = false,
  enterKey = false,
}: {
  chat: ChatChannel;
  players: SessionPlayer[];
  me: PlayerId | null;
  /** Relay clock, ms (`session.serverNow`). */
  now(): number;
  /** Sit beside the table, open by default, when the screen is wide enough. */
  dock?: boolean;
  /**
   * A `.chat-slot` in a row of actions (the lobby's bar). On a phone the closed button sits in it,
   * as one of the row, so it never floats over what the page shows.
   */
  fabSlot?: HTMLElement | null;
  /**
   * A colour per seat, when the game on screen has its own; otherwise the lobby's. An array by
   * seat index, or a function of the player and seat (`SeatColours`).
   */
  colours?: SeatColours;
  /**
   * A CSS length (a round's `chatLift`): the closed button goes to the bottom right, this far above
   * the bottom safe-area inset, instead of the top right.
   */
  lift?: string;
  /** The game's colours for the chat (`chatTheme`); absent, the cream notepad. */
  theme?: ChatTheme;
  /**
   * A new message from someone else shows as a small bubble by the closed button for a few seconds
   * (`chatPeek`). Off: nothing extra is rendered.
   */
  peek?: boolean;
  /**
   * The default of "Close after sending" (`chatAutoClose`). Set (true or false), the open chat
   * shows the checkbox; absent, there is none and nothing changes.
   */
  autoClose?: boolean;
  /** Keys the player's saved choice for the checkbox, per game. */
  gameId?: string;
  /**
   * No button, no sheet, no peek: the transcript and the composer fill the box the parent gives
   * it, always open, in the same theme (`theme`). For a board that lays the chat out itself.
   */
  inline?: boolean;
  /**
   * Enter opens the chat with the field focused, and after sending or Escape the keyboard is the
   * page's again (`chatEnterKey`). Off: nothing listens.
   */
  enterKey?: boolean;
}) {
  const skin = themeStyle(theme);
  const [closeAfter, setCloseAfter] = useState(() => readCloseAfter(gameId, autoClose ?? false));
  const messages = useSyncExternalStore(chat.subscribe, chat.getSnapshot, chat.getSnapshot);
  const wide = useMediaQuery(CHAT_DOCK_QUERY);
  const docked = dock && wide;
  /** The player's own choice; null until they open or close it. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = inline || (choice ?? docked);

  let reading = readings.get(chat);
  if (!reading) {
    reading = { seen: null, since: now() };
    readings.set(chat, reading);
  }
  const [seen, setSeen] = useState(reading.seen);
  const last = messages[messages.length - 1]?.id ?? null;
  /** The last message the host passed on: one of my own still being sent has no lasting id. */
  const lastSaid = lastPassedOn(messages);
  // Open means read. Runs after paint, so the count never flashes on an open chat.
  useEffect(() => {
    if (!open || lastSaid === null) return;
    setSeen(lastSaid);
    const kept = readings.get(chat);
    if (kept) kept.seen = lastSaid;
  }, [open, lastSaid, chat]);
  const unread = open ? 0 : unreadCount(messages, seen, me, reading.since);

  // The peek: the newest message from someone else, while the closed button is on screen.
  const hidden = useChatHidden();
  const handled = useRef(last);
  const [peek, setPeek] = useState<ChatMessage | null>(null);
  useEffect(() => {
    if (last === handled.current) return;
    handled.current = last;
    const m = messages[messages.length - 1];
    if (!peekOn || !m || open || hidden || m.from === me || m.at < reading.since) return;
    setPeek(m);
  }, [last, messages, peekOn, open, hidden, me, reading]);
  useEffect(() => {
    if (open || hidden) setPeek(null);
  }, [open, hidden]);
  useEffect(() => {
    if (!peek) return;
    const timer = setTimeout(() => setPeek(null), PEEK_MS);
    return () => clearTimeout(timer);
  }, [peek]);

  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const titleId = useId();
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  /** Follow new messages unless the player scrolled up to read. */
  const stick = useRef(true);
  /** Set by the player's own open or close, so focus follows only their action. */
  const moved = useRef<"opened" | "closed" | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `last` is the trigger: scroll when a message arrives
  useEffect(() => {
    const log = logRef.current;
    if (open && log && stick.current) log.scrollTop = log.scrollHeight;
  }, [open, last]);

  /** The player came in with Enter: the keyboard goes back to the page, not to the chat button. */
  const byKey = useRef(false);

  useEffect(() => {
    if (moved.current === "opened" && open) {
      // A keyboard that pops up over the messages helps nobody: focus the field only with a mouse,
      // or when a keyboard is what opened it.
      if (byKey.current || window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
      else panelRef.current?.focus();
    } else if (moved.current === "closed" && !open && !byKey.current) fabRef.current?.focus();
    moved.current = null;
  }, [open]);

  // Watched also while hidden: a button clicked then still has its focus when the chat is back.
  const clicked = useRef<Element | null>(null);
  useEffect(() => {
    if (!enterKey || inline) return;
    return watchPointerFocus((button) => {
      clicked.current = button;
    });
  }, [enterKey, inline]);

  // Hidden (`useHideChat`): Enter is left alone, there is nothing to show it in.
  useEffect(() => {
    if (!enterKey || inline || hidden) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!freeEnter(event, clicked.current)) return;
      // The same press must not go on to send or to type.
      event.preventDefault();
      byKey.current = true;
      if (open) {
        inputRef.current?.focus();
        return;
      }
      moved.current = "opened";
      stick.current = true;
      setChoice(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enterKey, inline, hidden, open]);

  // A sheet must stay above the on-screen keyboard, which a fixed element does not do by itself.
  const sheet = open && !docked && !inline;
  useEffect(() => {
    const viewport = window.visualViewport;
    const panel = panelRef.current;
    if (!sheet || !viewport || !panel) return;
    // INVARIANT (keyboard up): the panel's bottom edge is 8 px above the visual viewport's bottom
    // edge (offsetTop + height), and its top edge is never above the visual viewport's top (a
    // max-height cap). It is placed by its BOTTOM edge, converted into its own containing block's
    // coordinates with a measured probe (same `position` as the panel, `inset: 0`), never by a
    // `bottom` guessed from the layout viewport (browsers shrink, scroll or keep it) and never from
    // the panel's own height (it changes while it opens and as content settles). Inline
    // `!important`, so no game CSS can fight it. Re-placed when the viewport changes, when the
    // panel resizes and when its animation or transition ends. Keyboard down: no inline placement.
    const probe = document.createElement("div");
    probe.className = "chat-probe";
    probe.setAttribute("aria-hidden", "true");
    panel.parentNode?.insertBefore(probe, panel);
    let debug: HTMLElement | null = null;
    try {
      if (new URLSearchParams(window.location.search).has("chatdebug")) {
        debug = document.createElement("div");
        debug.className = "chat-debug";
        debug.style.cssText =
          "font:10px/12px monospace;white-space:nowrap;overflow:hidden;flex:none;opacity:.8";
        panel.appendChild(debug);
      }
    } catch {
      // No debug readout.
    }
    const place = () => {
      const computed = window.getComputedStyle(panel).position;
      probe.style.cssText = `position:${computed === "absolute" ? "absolute" : "fixed"};left:0;top:0;bottom:0;width:0;visibility:hidden;pointer-events:none`;
      const cb = probe.getBoundingClientRect();
      const vvTop = viewport.offsetTop;
      const vvHeight = viewport.height;
      panel.style.setProperty("--chat-vvh", `${Math.round(vvHeight)}px`);
      const placement = sheetPlacement({
        vvTop,
        vvHeight,
        innerHeight: window.innerHeight,
        cbTop: cb.top,
        cbHeight: cb.height,
      });
      if (placement) {
        panel.style.setProperty("top", "auto", "important");
        panel.style.setProperty("bottom", `${placement.bottom}px`, "important");
        panel.style.setProperty("max-height", `${placement.maxHeight}px`, "important");
      } else {
        for (const name of ["top", "bottom", "max-height"]) panel.style.removeProperty(name);
      }
      if (debug) {
        const r = panel.getBoundingClientRect();
        debug.textContent = `ih ${Math.round(window.innerHeight)} vv ${Math.round(vvHeight)} off ${Math.round(vvTop)} cb ${Math.round(cb.top)}+${Math.round(cb.height)} top ${Math.round(r.top)} bot ${Math.round(r.bottom)}${placement ? "" : " (css)"}`;
      }
    };
    place();
    viewport.addEventListener("resize", place);
    viewport.addEventListener("scroll", place);
    panel.addEventListener("transitionend", place);
    panel.addEventListener("animationend", place);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(panel);
    return () => {
      viewport.removeEventListener("resize", place);
      viewport.removeEventListener("scroll", place);
      panel.removeEventListener("transitionend", place);
      panel.removeEventListener("animationend", place);
      observer?.disconnect();
      probe.remove();
      debug?.remove();
      for (const name of ["--chat-vvh", "top", "bottom", "max-height"]) {
        panel.style.removeProperty(name);
      }
    };
  }, [sheet]);

  const show = (next: boolean) => {
    moved.current = next ? "opened" : "closed";
    if (next) {
      stick.current = true;
      byKey.current = false;
    }
    setChoice(next);
  };

  if (!open) {
    const fab = (
      <button
        ref={fabRef}
        type="button"
        className="chat-fab"
        style={
          lift
            ? {
                ...skin,
                top: "auto",
                bottom: `calc(${lift} + env(safe-area-inset-bottom, 0px))`,
              }
            : skin
        }
        aria-label={unread > 0 ? `Chat, ${unread} unread` : "Chat"}
        aria-expanded="false"
        onClick={() => show(true)}
      >
        <Bubble />
        {unread > 0 && <span className="chat-badge">{unreadLabel(unread)}</span>}
      </button>
    );
    const peekSeat = peek ? players.findIndex((p) => p.id === peek.from) : -1;
    const peeking = peekOn && (
      // Always there while the option is on, so a screen reader hears the bubble when it appears.
      <div
        className="chat-peek-slot"
        style={
          lift
            ? { ...skin, bottom: `calc(${lift} + 48px + 8px + env(safe-area-inset-bottom, 0px))` }
            : skin
        }
        aria-live="polite"
      >
        {peek && (
          <button
            key={peek.id}
            type="button"
            className="chat-peek"
            aria-label={
              peek.note
                ? `Note: ${peek.text}, open chat`
                : peek.from === me
                  ? `Sent, ${peek.name}: ${peek.text}, open chat`
                  : `New message from ${peek.name}: ${peek.text}, open chat`
            }
            onClick={() => {
              setPeek(null);
              show(true);
            }}
          >
            {!peek.note && (
              <b
                style={
                  peekSeat < 0
                    ? undefined
                    : ({
                        "--c": seatColour(colours, peek.from, peekSeat),
                      } as CSSProperties)
                }
              >
                {peek.name}
              </b>
            )}
            <span>{peek.text}</span>
          </button>
        )}
      </div>
    );
    return (
      <>
        {fabSlot ? createPortal(fab, fabSlot) : fab}
        {peeking}
      </>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft;
    const result = chat.send(text);
    if (result === "sent") {
      setDraft("");
      stick.current = true;
      // Came in with Enter: the keyboard is the page's again, also when the chat stays open.
      if (byKey.current) inputRef.current?.blur();
      if (!inline && autoClose !== undefined && closeAfter) {
        // Closed by itself: the keyboard goes, and the sender sees the message in the peek.
        inputRef.current?.blur();
        if (peekOn && !hidden) {
          const name = players.find((p) => p.id === me)?.name ?? "You";
          setPeek({ id: `own-${Date.now()}`, from: me ?? "", name, text: text.trim(), at: now() });
        }
        show(false);
      }
    }
    setNote(sendNote(result));
  };
  // Keys typed here are for the chat alone: a game listening on the window must not move on them.
  const keys = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (!inline && event.type === "keydown" && event.key === "Escape") show(false);
  };

  const body = (
    <>
      <div className="chat-head">
        <h2 id={titleId}>Chat</h2>
        {!inline && autoClose !== undefined && (
          <label className="chat-autoclose">
            <input
              type="checkbox"
              checked={closeAfter}
              onChange={(event) => {
                setCloseAfter(event.target.checked);
                saveCloseAfter(gameId, event.target.checked);
              }}
            />
            <span>Close after sending</span>
          </label>
        )}
        {!inline && (
          <button
            type="button"
            className="chat-x"
            aria-label="Close chat"
            onClick={() => show(false)}
          >
            ✕
          </button>
        )}
      </div>
      <div
        ref={logRef}
        className="chat-log"
        role="log"
        aria-live="polite"
        aria-label="Messages"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region must be reachable by keyboard
        tabIndex={0}
        onScroll={(event) => {
          const el = event.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {messages.length === 0 ? (
          <p className="chat-empty">No messages yet. Say hi!</p>
        ) : (
          <ol>
            {messages.map((m) => {
              if (m.note)
                return (
                  <li key={m.id} className="chat-msg chat-note-line">
                    <p>{m.text}</p>
                  </li>
                );
              const seat = players.findIndex((p) => p.id === m.from);
              return (
                <li key={m.id} className={`chat-msg${m.state ? ` ${m.state}` : ""}`}>
                  <span
                    className={`token${seat < 0 ? " gone" : ""}`}
                    style={
                      seat < 0
                        ? undefined
                        : ({ "--c": seatColour(colours, m.from, seat) } as CSSProperties)
                    }
                    aria-hidden="true"
                  >
                    {Array.from(m.name)[0]?.toUpperCase() ?? "?"}
                  </span>
                  <p>
                    <b>{m.from === me ? "You" : m.name}</b>
                    {m.text}
                    {m.state === "sending" && <span className="sr-only"> (sending)</span>}
                    {m.state === "failed" && <span className="chat-fail"> Not sent</span>}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      {note && (
        <p className="chat-note" role="status">
          {note}
        </p>
      )}
      {/* No Enter handler: the form's own submit already waits for a text being composed (IME). */}
      <form className="chat-send" onSubmit={submit}>
        <input
          ref={inputRef}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setNote(null);
          }}
          maxLength={CHAT.maxLength}
          placeholder="Say something…"
          aria-label="Message"
          autoComplete="off"
          enterKeyHint="send"
        />
        <button type="submit" className="btn small">
          Send
        </button>
      </form>
    </>
  );

  if (inline) {
    return (
      <section
        ref={panelRef}
        className="chat paper inline"
        style={skin}
        aria-labelledby={titleId}
        onKeyDown={keys}
        onKeyUp={keys}
      >
        {body}
      </section>
    );
  }
  if (docked) {
    return (
      <aside
        ref={panelRef}
        className="chat paper docked"
        style={skin}
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={keys}
        onKeyUp={keys}
      >
        {body}
      </aside>
    );
  }
  return (
    // Not modal: the game goes on behind it. Rendered open, so it never enters the top layer.
    <dialog
      ref={(el) => {
        panelRef.current = el;
      }}
      open
      className="chat paper sheet"
      style={skin}
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={keys}
      onKeyUp={keys}
    >
      {body}
    </dialog>
  );
}
