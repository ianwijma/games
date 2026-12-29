/**
 * The claw machine on the screen: a box full of real things, a stick, and one button. The things move on this page, sixty times a
 * second. The owner's device hears what fell out, and says what that is: see `casino/claw.ts`.
 */
import { canPlay, loadEngine, pushStick } from "@games/claw";
import {
  type PointerEvent,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ClawView } from "../../casino/claw";
import { detailOf } from "../../draw/detail";
import { type CasinoProps, dollars } from "../casinoparts";
import { useComfort } from "../comfort";
import { doesNow, usePad, walkWord } from "../ownkeys";
import { listenPad } from "../pads";
import { PrizeArt, prizeText } from "../prizeart";
import { type Hud, type Play, startPlay } from "./play";

/** Milliseconds that it shows what fell out, after the last one. */
const TELLS = 4500;
/** Radians for a pixel of their finger. Less than so many pixels is a tap. */
const [TURN, STILL] = [0.0045, 8] as const;
type State = "loading" | "plays" | "old" | "failed";
const SAYS: Readonly<Record<Exclude<State, "plays">, string>> = {
  loading: "One moment",
  old: "Out of order: it needs a newer browser",
  failed: "Out of order. Try again later",
};
const MISSED = { nothing: "Nothing there", slipped: "It slipped!" } as const;
const WAYS: Readonly<Record<string, readonly [number, number]>> = {
  ...{ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] },
};
const START: Hud = { ready: false, missed: null };

export function Claw({ table, cash, keys, bet, handle }: CasinoProps & { table: ClawView }) {
  const { kind, price, seed, lies, got, out } = table;
  const [state, setState] = useState<State>("loading");
  const [hud, setHud] = useState(START);
  const box = useRef<HTMLDivElement>(null);
  const play = useRef<Play | null>(null);
  // The slider for the graphics counts here too, also while the claw is on its way.
  const { pixel } = detailOf(useComfort().detail);
  const now = useRef({ table, bet, pixel });
  now.current = { table, bet, pixel };

  // Another seed is another box. How things lay in the old one is kept when it closes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: everything else is read when it is needed
  useEffect(() => {
    const { current: place } = box;
    if (!place) return;
    if (!canPlay()) return setState("old");
    setState("loading");
    let gone = false;
    // A canvas of its own every time: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    place.append(canvas);
    const size = () =>
      play.current?.resize(place.clientWidth, place.clientHeight, now.current.pixel);
    const watch = new ResizeObserver(size);
    void loadEngine()
      .then((engine) => {
        if (gone) return;
        const say = (what: number, much: number) => now.current.bet(what, much);
        const own = startPlay(canvas, engine, now.current.table, say, () => setHud(own.hud));
        play.current = own;
        setHud(own.hud);
        watch.observe(place);
        size();
        setState("plays");
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setState("failed");
      });
    return () => {
      gone = true;
      watch.disconnect();
      play.current?.dispose();
      play.current = null;
      canvas.remove();
    };
  }, [seed]);
  useLayoutEffect(() => play.current?.hears(table), [table]);
  useLayoutEffect(() => {
    const { current: place } = box;
    if (place) play.current?.resize(place.clientWidth, place.clientHeight, pixel);
  }, [pixel]);

  /** What fell out is news for a moment, all of it together. */
  const [news, setNews] = useState(false);
  const heard = useRef(out);
  useEffect(() => {
    if (out === heard.current) return;
    heard.current = out;
    setNews(true);
    const timer = setTimeout(() => setNews(false), TELLS);
    return () => clearTimeout(timer);
  }, [out]);

  const poor = cash < price;
  const empty = lies.length === 0;
  const off = state !== "plays" || poor || empty || !hud.ready;
  const drop = () => {
    if (off) return;
    setNews(false);
    play.current?.drop();
  };
  const steer = useKeys(play);
  useImperativeHandle(handle, () => (code: string) => {
    if (steer(code)) return true;
    if (code !== "Space" && code !== "Enter" && code !== "NumpadEnter") return false;
    drop();
    return true;
  });

  /** A moment later it is known whether somebody bought it. */
  const known = got.flatMap(([prize, sold]) => (sold === null ? [] : [prizeText(prize, sold)]));
  const shown = news && known.length > 0;
  const says = () => {
    if (state !== "plays") return SAYS[state];
    if (shown) return known.length > 1 ? `${known.length} at once!` : "Got it!";
    if (empty) return "Empty. They fill it again tonight";
    if (!hud.ready) return "";
    if (hud.missed) return MISSED[hud.missed];
    if (poor) return `Not enough cash. It is ${dollars(price)}`;
    if (kind === "evidence") return "Nobody knows what is in the bags";
    return keys ? `${walkWord()} steers. Swipe to look around` : "Swipe the box to look around";
  };
  return (
    <div className="cod-claw">
      <div className="cod-clawview">
        <Look play={play} box={box} many={lies.length} />
        {shown && (
          <ul className="cod-clawgot">
            {known.map((text, n) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they only come at the end
              <li key={n}>
                <svg viewBox="0 0 48 48" aria-hidden="true">
                  <PrizeArt prize={got[n]?.[0] ?? 0} />
                </svg>
                {text}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="cod-casino-says" role="status" data-won={shown || undefined}>
        {says()}
      </p>
      <div className="cod-clawhand">
        <Stick play={play} />
        <button
          type="button"
          className="cod-casino-go"
          data-first
          // Not `disabled`: a controller would go on to the next button, and that is the way out.
          aria-disabled={off}
          // At once, and not when the finger goes up: it is about the moment.
          onPointerDown={(e) => (e.pointerType !== "mouse" || e.button === 0) && drop()}
          onClick={(e) => e.detail === 0 && drop()}
        >
          {empty ? "Empty" : `Drop for ${dollars(price)}`}
          {keys && !off && <kbd>Space</kbd>}
        </button>
      </div>
    </div>
  );
}

type Hands = { current: Play | null };
/** The keys with which they walk steer the claw, and so does the left stick of a controller. */
function useKeys(play: Hands): (code: string) => boolean {
  const down = useRef(new Map<string, readonly [number, number]>());
  const steers = () => {
    let [x, y] = [0, 0];
    for (const [dx, dy] of down.current.values()) [x, y] = [x + dx, y + dy];
    const long = Math.max(1, Math.hypot(x, y));
    play.current?.steer(x / long, y / long);
  };
  const go = useRef(steers);
  go.current = steers;
  useEffect(() => {
    const lift = (e: KeyboardEvent) => {
      if (down.current.delete(e.code)) go.current();
    };
    const away = () => {
      down.current.clear();
      go.current();
    };
    window.addEventListener("keyup", lift);
    window.addEventListener("blur", away);
    return () => {
      window.removeEventListener("keyup", lift);
      window.removeEventListener("blur", away);
    };
  }, []);
  const pad = usePad();
  useEffect(() => {
    if (!pad) return;
    // Before the walk over the buttons hears it: that one lets the stick go, see `padmenus.tsx`.
    const stop = listenPad(({ c }) => {
      play.current?.steer(c.left.x, c.left.y);
      return false;
    }, 2);
    return () => {
      stop();
      play.current?.steer(0, 0);
    };
  }, [pad, play]);
  return (code) => {
    const way = WAYS[doesNow(code) ?? ""];
    if (!way) return false;
    down.current.set(code, way);
    steers();
    return true;
  };
}

/** The machine itself. Whoever slides over it leans aside, because from the front nobody sees how far away something lies. */
function Look({
  play,
  box,
  many,
}: {
  play: Hands;
  box: { current: HTMLDivElement | null };
  many: number;
}) {
  const finger = useRef<{ id: number; x: number; far: number } | null>(null);
  const ends = (e: PointerEvent, tap: boolean) => {
    if (e.pointerId !== finger.current?.id) return;
    if (tap && finger.current.far < STILL) play.current?.straight();
    finger.current = null;
  };
  return (
    <div
      className="cod-clawbox"
      ref={box}
      role="img"
      aria-label={`A claw machine with ${many} things in it`}
      onPointerDown={(e) => {
        if (finger.current || (e.pointerType === "mouse" && e.button !== 0)) return;
        finger.current = { id: e.pointerId, x: e.clientX, far: 0 };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const { current: own } = finger;
        if (e.pointerId !== own?.id) return;
        const by = e.clientX - own.x;
        finger.current = { id: own.id, x: e.clientX, far: own.far + Math.abs(by) };
        if (own.far + Math.abs(by) >= STILL) play.current?.lean(-by * TURN);
      }}
      onPointerUp={(e) => ends(e, true)}
      onPointerCancel={(e) => ends(e, false)}
    />
  );
}

/** Follows the thumb that went down on it, also when that goes off it. */
function Stick({ play }: { play: Hands }) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const thumb = useRef<number | null>(null);
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const own = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - own.left - own.width / 2;
    const to = pushStick(x, e.clientY - own.top - own.height / 2, own.width * 0.3);
    setKnob(to.knob);
    play.current?.steer(to.x, to.y);
  };
  const ends = (e: PointerEvent) => {
    if (e.pointerId !== thumb.current) return;
    thumb.current = null;
    setKnob(null);
    play.current?.steer(0, 0);
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of what? It is one stick, and the keys do the same
    <div
      className="cod-clawstick"
      role="group"
      aria-label="Move the claw. The keys with which you walk do the same."
      data-held={knob ? true : undefined}
      onPointerDown={(e) => {
        if (thumb.current !== null || e.button !== 0) return;
        thumb.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        follow(e);
      }}
      onPointerMove={(e) => e.pointerId === thumb.current && follow(e)}
      onPointerUp={ends}
      onPointerCancel={ends}
      onLostPointerCapture={ends}
      onContextMenu={(e) => e.preventDefault()}
    >
      <i style={{ transform: knob ? `translate(${knob.x}px, ${knob.y}px)` : undefined }} />
    </div>
  );
}
