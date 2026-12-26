/**
 * Your own keys (feedback 253): what this browser keeps of them, how a key looks on the screen, and the list in the settings
 * where you pick them. What there is to pick is in `play/keys.ts`.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ALL,
  canBe,
  DOES,
  type Does,
  doesOf,
  fromText,
  give,
  type Keys,
  nameOf,
  toText,
  USUAL,
} from "../play/keys";
import { type Brand, buttonFor, writtenOn } from "./controller";
import { onPadUsed, padUsed } from "./pads";

const KEPT = "crime-or-die:keys";

interface Own {
  keys: Keys;
  /** What is on the keys of the keyboard they have, where the browser tells. */
  layout: ReadonlyMap<string, string> | null;
}
/** On the server, and before anybody asked. */
const START: Own = { keys: USUAL, layout: null };
let now: Own | null = null;
const heard = new Set<() => void>();

function set(next: Partial<Own>) {
  now = { ...own(), ...next };
  for (const tell of heard) tell();
}
/** Not every browser has this, and then a key is called what is on it in English. */
async function askLayout() {
  const { keyboard } = navigator as {
    keyboard?: { getLayoutMap?: () => Promise<ReadonlyMap<string, string>> };
  };
  const layout = await keyboard?.getLayoutMap?.();
  if (layout) set({ layout });
}
function own(): Own {
  if (now) return now;
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(KEPT);
  } catch {
    // A private window. Then the usual ones do.
  }
  now = { keys: fromText(kept), layout: null };
  askLayout().catch(() => {});
  return now;
}
function keep(keys: Keys) {
  set({ keys });
  try {
    if (keys === USUAL) localStorage.removeItem(KEPT);
    else localStorage.setItem(KEPT, toText(keys));
  } catch {
    // Then they count until the page closes.
  }
}

/** What this key does, for whoever listens to the keyboard. */
export const doesNow = (code: string): Does | null => doesOf(own().keys, code);
/** What is on the key for this, or on the button of the controller they use. Null: it has none. */
export const wordFor = (does: Does): string | null => {
  const pad = padUsed();
  if (pad) {
    const button = buttonFor(does);
    return button && writtenOn(button, pad);
  }
  const { keys, layout } = own();
  const [code] = keys[does];
  return code === null ? null : nameOf(code, layout);
};
/** The four with which they walk, as one word where that fits: WASD. */
export function walkWord(): string {
  if (padUsed()) return "The left stick";
  const all = (["up", "left", "down", "right"] as const).map((d) => wordFor(d) ?? "?");
  return all.join(all.every((w) => w.length === 1) ? "" : " ");
}

/** Whether the stick of a controller points where the car should go, or turns it left and right (rows 21 and 52). */
const POINTS = "crime-or-die:stick";
let points: boolean | null = null;
export function pointsNow(): boolean {
  if (points !== null) return points;
  try {
    points = localStorage.getItem(POINTS) === "points";
  } catch {
    points = false;
  }
  return points;
}
export function usePoints(): [on: boolean, set: (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, pointsNow, () => false);
  return [
    on,
    (next) => {
      points = next;
      for (const tell of heard) tell();
      try {
        if (next) localStorage.setItem(POINTS, "points");
        else localStorage.removeItem(POINTS);
      } catch {
        // Then it counts until the page closes.
      }
    },
  ];
}

const subscribe = (tell: () => void) => {
  heard.add(tell);
  return () => {
    heard.delete(tell);
  };
};
const useOwn = (): Own => useSyncExternalStore(subscribe, own, () => START);

/** Which kind of controller they used last, or null: then it was a finger, a mouse or a key. */
export const usePad = (): Brand | null => useSyncExternalStore(onPadUsed, padUsed, () => null);

/** The key or the button for something, as it is drawn on the screen. Nothing when it has none. */
export function Key({ does, title }: { does: Does; title?: string }) {
  useOwn();
  const pad = usePad();
  const word = wordFor(does);
  const button = pad ? buttonFor(does) : null;
  return word === null ? null : (
    <kbd title={title} data-pad={button ?? undefined}>
      {word}
    </kbd>
  );
}

/** The screen with all of them. `has`: whether there is such a thing here, because not every game has every app. */
export function KeyList({ has }: { has: (does: Does) => boolean }) {
  const { keys, layout } = useOwn();
  /** The one that waits for a key. */
  const [waits, setWaits] = useState<{ does: Does; place: 0 | 1 } | null>(null);
  const [says, setSays] = useState("");
  useEffect(() => {
    if (!waits) return;
    const { does, place } = waits;
    const down = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (e.code === "Escape") {
        setWaits(null);
        return;
      }
      if (!canBe(e.code)) {
        setSays("That key has its own use. Pick another one.");
        return;
      }
      const { keys: next, from } = give(keys, does, place, e.code);
      keep(next);
      setWaits(null);
      const [other] = from ? next[from] : [null];
      const has = other === null ? "has no key now" : `has ${nameOf(other, layout)} now`;
      setSays(from ? `${nameOf(e.code, layout)} was for “${DOES[from].name}”. That ${has}.` : "");
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [waits, keys, layout]);

  const all = ALL.filter(has);
  const groups = [...new Set(all.map((d) => DOES[d].group))];
  const row = (does: Does) => (
    <li key={does}>
      <span>{DOES[does].name}</span>
      {([0, 1] as const).map((place) => {
        const code = keys[does][place];
        const on = waits?.does === does && waits.place === place;
        const what = place === 0 ? "key" : "second key";
        const word = code === null ? null : nameOf(code, layout);
        return (
          <button
            key={place}
            type="button"
            className="cod-key"
            data-waits={on || undefined}
            data-none={code === null || undefined}
            aria-label={`${DOES[does].name}, ${what}: ${on ? "press one" : (word ?? "none")}`}
            onClick={() => {
              setSays("");
              setWaits(on ? null : { does, place });
            }}
          >
            {on ? "?" : (word ?? "+")}
          </button>
        );
      })}
    </li>
  );
  const code = waits && keys[waits.does][waits.place];
  return (
    <>
      <p className="cod-app-note">
        Tap a key and press the new one. This device keeps them. Numbers pick a weapon, and Escape
        goes one step back.
      </p>
      {groups.map((group) => (
        <section key={group} className="cod-keys" aria-label={group}>
          <h3>{group}</h3>
          <ul>{all.filter((d) => DOES[d].group === group).map(row)}</ul>
        </section>
      ))}
      <div className="cod-keys-foot">
        <p role="status">
          {waits ? <strong>Press a key for “{DOES[waits.does].name}”</strong> : says}
          {waits && says && <span>{says}</span>}
        </p>
        {waits && code !== null && (
          <button
            type="button"
            onClick={() => {
              keep(give(keys, waits.does, waits.place, null).keys);
              setWaits(null);
            }}
          >
            No key
          </button>
        )}
        {!waits && toText(keys) !== "{}" && (
          <button
            type="button"
            onClick={() => {
              keep(USUAL);
              setSays("All keys are as they were.");
            }}
          >
            The usual keys
          </button>
        )}
      </div>
    </>
  );
}
