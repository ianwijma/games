/**
 * The phone in the game: a screen with apps, as drawn in `mockups/screen-phone.webp`. It is made to grow (row 279): an
 * app is one entry in a list, with a name, a picture and a screen, and the tiles make room for it. What such an entry is, and
 * where the lists are: `apppart.ts`.
 */
import { type ReactElement, type ReactNode, useEffect, useRef, useState } from "react";
import type { Goal } from "../play/goal";
import type { AppPart } from "./apppart";
import { doesNow } from "./ownkeys";

/** An app as the phone shows it at this moment. */
export interface App {
  id: string;
  name: string;
  /** Of its tile, and what is drawn on it in 24 by 24. */
  colour: string;
  icon: ReactElement;
  /** How many new things there are in it. The phone says so before anybody takes it out. */
  news?: number;
  /** It needs room: on a wide screen the phone is on its side for it. */
  wide?: boolean;
  /** What it shows. `close` puts the phone away, `open` goes to another app, and `lead` shows them the way to a spot. */
  screen?: (close: () => void, open: (id: string) => void, lead: (goal: Goal) => void) => ReactNode;
  /** Instead of a screen: what it does at once. */
  act?: () => void;
  /** It is a screen of this other app: it has no tile, and from there they go back to that one. */
  under?: string;
}
/** Those of a list that are there now, in its order. */
export const appsOf = <Now extends object>(parts: readonly AppPart<Now>[], now: Now): App[] =>
  parts
    .filter(({ there }) => there?.(now) !== false)
    .map(({ there: _, news, Screen, ...app }) => ({
      ...app,
      news: news?.(now) ?? 0,
      screen: (close, open, lead) => <Screen {...now} {...{ close, open, lead }} />,
    }));

/** The way out of the game, below all apps. */
export interface Quit {
  name: string;
  act: () => Promise<void>;
}
/** Milliseconds that a first tap on it counts. */
const SURE = 4000;
/** Nobody leaves by accident: it takes two taps. */
function QuitButton({ quit }: { quit: Quit }) {
  const [now, setNow] = useState<"calm" | "sure" | "busy">("calm");
  useEffect(() => {
    if (now !== "sure") return;
    const timer = setTimeout(() => setNow("calm"), SURE);
    return () => clearTimeout(timer);
  }, [now]);
  const text = { calm: quit.name, sure: "Tap again to quit", busy: "One moment" }[now];
  return (
    <button
      type="button"
      className="cod-quit"
      data-sure={now !== "calm" || undefined}
      disabled={now === "busy"}
      onClick={() => {
        if (now === "calm") return setNow("sure");
        setNow("busy");
        // It says itself what went wrong. Then they can try again.
        quit.act().catch(() => setNow("calm"));
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {APP_ICONS.leave}
      </svg>
      <span aria-live="polite">{text}</span>
    </button>
  );
}

/** A red number on an app, and on the phone itself. */
export function News({ n = 0 }: { n?: number | undefined }) {
  if (n <= 0) return null;
  return (
    <b className="cod-news">
      {n > 9 ? "9+" : n}
      <span className="cod-unseen"> new</span>
    </b>
  );
}

const isWriting = (at: EventTarget | null): boolean =>
  at instanceof HTMLElement && (at.isContentEditable || at.matches("input, textarea, select"));

export function Phone({
  apps,
  clock,
  first = null,
  quit = null,
  close,
  lead,
}: {
  apps: readonly App[];
  clock: string;
  /** The app that is open from the start. */
  first?: string | null;
  quit?: Quit | null;
  close: () => void;
  lead: (goal: Goal) => void;
}) {
  // A key can ask for an app that is not in this kind of game. Then they see all of them.
  const [id, setId] = useState(() => (apps.some((a) => a.id === first) ? first : null));
  const box = useRef<HTMLDivElement>(null);
  const app = apps.find((a) => a.id === id) ?? null;
  const back = app?.under ?? null;

  // Whoever uses a keyboard or a screen reader is in the phone now, and back in the game after it.
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      // Somebody picks a key there. Then Escape says that they do not want to, and any other one is what they pick.
      if (box.current?.querySelector(".cod-key[data-waits]")) return;
      if (e.code !== "Escape") {
        // With Shift, Tab still goes from button to button, for who has no mouse.
        if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
        const does = doesNow(e.code);
        const isApp = does !== null && apps.some((a) => a.id === does && a.screen);
        if (does !== "apps" && !isApp) return;
        // A letter is for what they write there.
        if (e.key.length === 1 && isWriting(e.target)) return;
        // The key that took it out puts it away, whatever is open (feedback 353). Not when it is still down from that.
        if (!e.repeat) {
          if (does === "apps" || does === id) close();
          else setId(does);
        }
      } else if (id === null) close();
      // One step back, and from the first screen out of it.
      else setId(back);
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [id, back, close, apps]);

  return (
    <div className="cod-phone-back">
      <button
        type="button"
        className="cod-phone-away"
        aria-label="Put the phone away"
        onClick={close}
      />
      <div
        className="cod-phone"
        data-wide={app?.wide || undefined}
        role="dialog"
        aria-modal="true"
        aria-label={app ? app.name : "Phone"}
        tabIndex={-1}
        ref={box}
      >
        <div className="cod-phone-screen">
          <div className="cod-phone-bar">
            {app ? (
              <button
                type="button"
                onClick={() => setId(back)}
                aria-label={back ? "One screen back" : "Back to all apps"}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m14.5 5-7 7 7 7" />
                </svg>
                {app.name}
              </button>
            ) : (
              <time>{clock}</time>
            )}
            <button type="button" className="cod-phone-x" onClick={close} aria-label="Put it away">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {app ? (
            <div className="cod-app" key={app.id} data-app={app.id}>
              {app.screen?.(close, setId, lead)}
            </div>
          ) : (
            <>
              <ul className="cod-apps">
                {apps.map(
                  (a) =>
                    a.under === undefined && (
                      <li key={a.id}>
                        <button
                          type="button"
                          aria-label={a.news ? `${a.name}, ${a.news} new` : a.name}
                          onClick={() => (a.act ? a.act() : setId(a.id))}
                        >
                          <i style={{ background: a.colour }}>
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              {a.icon}
                            </svg>
                            <News n={a.news} />
                          </i>
                          {a.name}
                        </button>
                      </li>
                    ),
                )}
              </ul>
              {quit && <QuitButton quit={quit} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The pictures on the tiles: flat and black, as in the drawing. */
export const APP_ICONS = {
  map: (
    <path
      fillRule="evenodd"
      d="M8.500 2.500 15.500 5l6-2.500v16.500l-6 2.500-7-2.500-6 2.500V5zm.8 3.200v11.200l5.400 1.900V7.600z"
    />
  ),
  navigate: <path d="M22 2 1.500 10.300l9 3.200 3.200 9z" />,
  // A crosshair, as on the maps.
  hits: (
    <path
      fillRule="evenodd"
      d="M10.700 1h2.600v3.100a8 8 0 0 1 6.600 6.600H23v2.600h-3.100a8 8 0 0 1-6.600 6.600V23h-2.600v-3.100a8 8 0 0 1-6.600-6.600H1v-2.600h3.100a8 8 0 0 1 6.600-6.600zM12 6.600a5.400 5.400 0 1 0 0 10.800 5.400 5.400 0 0 0 0-10.800zm0 3.200a2.200 2.200 0 1 1 0 4.400 2.200 2.200 0 0 1 0-4.400z"
    />
  ),
  // A car in the marks of a camera.
  wanted: (
    <path
      fillRule="evenodd"
      d="M1.500 1.500h6v2.500H4v3.500H1.500zM16.500 1.500h6v6H20V4h-3.500zM1.500 16.500H4V20h3.500v2.500h-6zM20 16.500h2.500v6h-6V20H20zM8 7h8l1.700 4a1.800 1.800 0 0 1 1.300 1.700V17h-2.500v-1.500h-9V17H5v-4.300A1.800 1.800 0 0 1 6.300 11zm1.200 1.800-.9 2.200h7.400l-.9-2.200z"
    />
  ),
  transit: (
    <path
      fillRule="evenodd"
      d="M7 1.500h10a3 3 0 0 1 3 3V16a3 3 0 0 1-3 3l2 3.500h-3L14.300 19H9.700L8 22.500H5L7 19a3 3 0 0 1-3-3V4.500a3 3 0 0 1 3-3zM7 5v5.500h10V5zm1.300 8.200a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800zm7.400 0a1.400 1.400 0 1 0 0 2.800 1.400 1.400 0 0 0 0-2.800z"
    />
  ),
  today: (
    <path
      fillRule="evenodd"
      d="M12 1.500 22.500 7v2.500h-21V7zM3.500 11h3.500v7H3.500zm6.700 0h3.600v7h-3.600zm6.800 0h3.500v7H17zM1.500 19.500h21v3h-21zM12 4.300a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z"
    />
  ),
  jobs: (
    <path
      fillRule="evenodd"
      d="M1 5.500h13.500V17h-2.200a2.800 2.800 0 0 0-5.400 0H1zM16 8.500h3.800L23 13v4h-1.300a2.800 2.800 0 0 0-5.400 0H16zm1.600 1.700V13h3.300l-2-2.800zM9.600 15.800a2 2 0 1 1 0 4 2 2 0 0 1 0-4zm9.400 0a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM4 8.500v5h7.500v-5zm3.750 1a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3z"
    />
  ),
  team: (
    <path d="M7.5 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6zm9 0a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM2 20v-4.5C2 13 4 11.500 7.500 11.500c1.800 0 3.400.500 4.500 1.400 1.100-.900 2.700-1.400 4.500-1.400 3.500 0 5.500 1.500 5.500 4V20z" />
  ),
  // A receipt with a few lines on it.
  stats: (
    <path
      fillRule="evenodd"
      d="M4 1.500h16v21l-2.700-2-2.600 2-2.700-2-2.700 2-2.600-2-2.700 2zM7.500 6v2.200h9V6zm0 4.500v2.200h9v-2.200zm4 4.500v2.200h5V15z"
    />
  ),
  chat: (
    <path
      fillRule="evenodd"
      d="M2.500 3.500h19V17H11l-5 4.500V17H2.500zm4 3.500v2h11V7zm0 4v2h7.500v-2z"
    />
  ),
  settings: (
    <path
      fillRule="evenodd"
      d="M10.300 1.500h3.400l.6 3 1.900.8 2.600-1.700 2.400 2.400-1.700 2.600.8 1.900 3 .6v3.400l-3 .6-.8 1.900 1.700 2.600-2.400 2.400-2.600-1.700-1.900.8-.6 3h-3.400l-.6-3-1.900-.8-2.600 1.700-2.400-2.400 1.700-2.600-.8-1.900-3-.6v-3.400l3-.6.8-1.900-1.700-2.600 2.400-2.400 2.600 1.700 1.900-.8zM12 8.300a3.700 3.700 0 1 0 0 7.400 3.700 3.700 0 0 0 0-7.400z"
    />
  ),
  // An envelope: chat has the bubble.
  feedback: (
    <path d="M1.500 4.500h21v2.300L12 13.700 1.500 6.800zM1.500 9.500 12 16.400l10.500-6.900v10h-21z" />
  ),
  cheats: <path d="M13.500 1.500 4 13.500h6L8.500 22.500 19.500 9.500h-6.500z" />,
  leave: (
    <path d="M3 2.500h10v4h-2.500V5h-5v14h5v-1.500H13v4H3zm12.500 4.500L21.500 12l-6 5v-3.500H9v-3h6.500z" />
  ),
} satisfies Record<string, ReactElement>;
