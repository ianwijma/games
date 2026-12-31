/**
 * The coin pusher on the screen: a street at dusk full of real coins, and one button. The coins move on this page, sixty times
 * a second. The owner's device hears what fell, and says what that is worth: see `casino/pusher.ts`.
 */
import { canPlay, loadEngine } from "@games/chip-pusher";
import {
  type PointerEvent,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type PrizeId, prizeOf, prizesIn } from "../../casino/prizes";
import { worthOf } from "../../casino/pusher";
import type { PusherView } from "../../casino/pusherview";
import { type CasinoProps, dollars } from "../casinoparts";
import { PrizeArt, prizeText } from "../prizeart";
import { CLAY, type Pictures } from "./look";
import { type Play, startPlay } from "./play";

/** Milliseconds that it says what fell out. */
const TELLS = 4000;
/** How big the pictures of the things are painted. */
const PAINTED = 192;
type State = "loading" | "plays" | "old" | "failed";
const SAYS: Readonly<Record<Exclude<State, "plays">, string>> = {
  loading: "One moment",
  old: "Out of order: it needs a newer browser",
  failed: "Out of order. Try again later",
};

/** Drawings that are on the page, as pictures to paint with. One that fails is only not there. */
async function picturesOf(box: HTMLElement): Promise<Pictures> {
  const all = new Map<number, { id: PrizeId; image: HTMLImageElement }>();
  await Promise.all(
    [...box.querySelectorAll("svg")].map(async (svg) => {
      const what = Number(svg.dataset.prize);
      const image = new Image();
      const text = new XMLSerializer().serializeToString(svg);
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
      await image.decode().then(
        () => all.set(what, { id: prizeOf(what).id as PrizeId, image }),
        () => {},
      );
    }),
  );
  return all;
}

export function Pusher({ table, cash, keys, bet, handle }: CasinoProps & { table: PusherView }) {
  const { machine, price, seed, things, got, paid, big, sold = false } = table;
  const [state, setState] = useState<State>("loading");
  const [box, art] = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
  const play = useRef<Play | null>(null);
  const now = useRef({ table, bet });
  now.current = { table, bet };

  // Another seed is another table. How the old one was left is kept when it closes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: everything else is read when it is needed
  useEffect(() => {
    const [place, drawings] = [box.current, art.current];
    if (!place || !drawings) return;
    if (!canPlay()) return setState("old");
    setState("loading");
    let gone = false;
    let pictures: Pictures = new Map();
    // A canvas of its own every time: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    place.append(canvas);
    const size = () => play.current?.resize(place.clientWidth, place.clientHeight);
    const watch = new ResizeObserver(size);
    void loadEngine()
      .then((engine) => {
        if (gone) return;
        const say = (what: number, much: number) => now.current.bet(what, much);
        play.current = startPlay(canvas, engine, now.current.table, say, () => pictures);
        watch.observe(place);
        size();
        setState("plays");
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setState("failed");
      });
    void picturesOf(drawings).then((all) => {
      pictures = all;
      play.current?.repaint();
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

  /** What fell out is news for a moment. */
  const [news, setNews] = useState(false);
  const heard = useRef(things);
  useEffect(() => {
    if (things === heard.current) return;
    heard.current = things;
    setNews(true);
    const timer = setTimeout(() => setNews(false), TELLS);
    return () => clearTimeout(timer);
  }, [things]);

  const poor = cash < price;
  const off = state !== "plays";
  const [held, setHeld] = useState(false);
  const holds = (on: boolean) => {
    setHeld(on);
    play.current?.stream(on);
  };
  // Somebody can let go anywhere, and a page that goes away hears nothing of it.
  useEffect(() => {
    if (!held) return;
    const lets = () => {
      setHeld(false);
      play.current?.stream(false);
    };
    const all = ["pointerup", "pointercancel", "keyup", "blur"] as const;
    for (const what of all) window.addEventListener(what, lets);
    return () => {
      for (const what of all) window.removeEventListener(what, lets);
    };
  }, [held]);
  const press = () => {
    if (off || poor) return;
    play.current?.drop();
    holds(true);
  };
  const presses = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button === 0) press();
  };
  useImperativeHandle(handle, () => (code: string) => {
    if (code !== "Space" && code !== "Enter" && code !== "NumpadEnter") return false;
    press();
    return true;
  });
  const one = machine === "coins" ? "coin" : "chip";
  const says = () => {
    if (off) return SAYS[state];
    if (news && got !== null) {
      return machine === "coins" ? prizeText(got, sold) : `The jackpot! +${dollars(paid)}`;
    }
    if (poor) return `Not enough cash. A ${one} is ${dollars(price)}`;
    if (machine === "coins") return "What falls in the truck is yours";
    // First what it is about, and from the first chip on what the colours are.
    if (table.round === 0) return "Push a card into the truck for the jackpot";
    return (
      <span className="cod-chipkey">
        {CLAY.map(([clay], value) => (
          <span key={clay}>
            <i style={{ background: clay }} /> {dollars(worthOf(machine, price, value))}
          </span>
        ))}
      </span>
    );
  };
  return (
    <div className="cod-pusher">
      {/* The same as the button below it, for whoever taps on the machine itself. */}
      <div
        className="cod-street"
        ref={box}
        role="img"
        aria-label={`A coin pusher with ${Math.floor(table.round)} of your ${one}s in it`}
        onPointerDown={presses}
      />
      <div ref={art} hidden>
        {[...new Set([...prizesIn("coins"), ...big])].map((what) => (
          <svg
            key={what}
            data-prize={what}
            xmlns="http://www.w3.org/2000/svg"
            width={PAINTED}
            height={PAINTED}
            viewBox="0 0 48 48"
          >
            <title>{prizeOf(what).label}</title>
            <PrizeArt prize={what} />
          </svg>
        ))}
      </div>
      <p className="cod-casino-says" role="status" data-won={news || undefined}>
        {says()}
      </p>
      <button
        type="button"
        className="cod-casino-go"
        data-first
        data-held={held || undefined}
        disabled={off || poor}
        onPointerDown={presses}
        // A controller and a screen reader only click.
        onClick={(e) => e.detail === 0 && play.current?.drop()}
      >
        {`Drop a ${one} of ${dollars(price)}`}
        {keys && !off && !poor && <kbd>Space</kbd>}
      </button>
    </div>
  );
}
