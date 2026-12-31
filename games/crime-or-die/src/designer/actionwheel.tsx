/**
 * The button of the action wheel, for who plays with their thumbs (rows 339 to 341). It shows what a short tap does. Hold it
 * or slide away from it for everything else. What a thumb on it means is in `flick.ts`, and what there is to do in
 * `play/actions.ts`.
 */
import { type ReactElement, useEffect, useRef, useState } from "react";
import { armOf } from "../people/arms";
import { PLACES } from "../play/actionpart";
import { type Action, type Sign, wanted } from "../play/actions";
import { GROUPS } from "../play/groups";
import { Flick, TAP } from "./flick";
import { armIn, GunWheel, STAYS, type Weapons } from "./gunwheel";
import { ArmIcon } from "./hit";
import { Dots, type Place, Ring } from "./wheel";

/** A duffel bag from the side: two handles, and a strap on each end. */
const BAG =
  "M8 11V8a3 3 0 0 1 3-3h2a3 3 0 0 1 3 3v3h-2V8a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3zM3 10h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 10v10M17 10v10";
const SIGNS: Record<Sign, ReactElement> = {
  tram: (
    <>
      <path d="M8 2h8v2h-3v2h-2V4H8zM7 6h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2l2 3h-3l-2-3h-4l-2 3H5l2-3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
      <path d="M8 9h8v4H8zM8 16h1M15 16h1" />
    </>
  ),
  car: (
    <>
      <path d="M2 16v-4l3-1 3-4h8l3 4 3 1v4zM9 7v4M5 11h14" />
      <circle cx="7" cy="16" r="2" />
      <circle cx="17" cy="16" r="2" />
    </>
  ),
  seat: <path d="M6 3h4l2 9h6a2 2 0 0 1 2 2v5h-1v2h-2v-2h-6v2H9v-2a3 3 0 0 1-3-3z" />,
  out: <path d="M3 3h10v18H3zM10 12h1M15 10V7l7 5-7 5v-3h-4v-4z" />,
  sell: (
    <path d="M3 11l8-8h9a1 1 0 0 1 1 1v9l-8 8a1 1 0 0 1-2 0l-8-8a1 1 0 0 1 0-2zM17 7h1M14 11l-4 4" />
  ),
  bank: <path d="M2 9l10-6 10 6zM4 9h3v8H4zM11 9h2v8h-2zM17 9h3v8h-3zM2 17h20v4H2z" />,
  bag: <path d={BAG} />,
  put: (
    <>
      <path d={BAG} transform="translate(2.4 7) scale(.8)" />
      <path d="M10 1h4v4h3l-5 5-5-5h3z" />
    </>
  ),
  rob: (
    <>
      <path d={BAG} transform="translate(7 4) scale(.7)" />
      <path d="M1 12l5-5v3h5v4H6v3z" />
    </>
  ),
  crane: <path d="M4 21V3h4l13 3v3H8v12zM4 8h4M4 14h4M16 9h2v4h2v3a3 3 0 0 1-6 0v-3h2z" />,
  down: <path d="M4 2h2v3h5V2h2v20h-2v-3H6v3H4zM6 8v3h5V8zM6 14v2h5v-2zM17 4h3v9h3l-5 6-4-6h3z" />,
  trailer: (
    <>
      <path d="M2 5h14v9h6v2H2z" />
      <circle cx="6" cy="17" r="2.5" />
      <circle cx="12" cy="17" r="2.5" />
    </>
  ),
  play: (
    <>
      <path d="M3 4h15v16H3zM5.500 8h2.500v5H5.500zM9.300 8h2.500v5H9.300zM13 8h2.500v5H13zM6 16h9M18 14h3V7" />
      <circle cx="21" cy="5.500" r="1.800" />
    </>
  ),
  cough: (
    <>
      <path d="M4 20v-3c-1.500-1.500-2-3.300-2-5a7 7 0 0 1 14-.5l1.500 3.500H16v2.500a1.500 1.500 0 0 1-1.500 1.500H12v1z" />
      <path d="M19 9l3-2M19.500 12H23M19 15l3 2" />
    </>
  ),
  gate: <path d="M3 21V4h18v17M6 13h12V8H6zM6 10.500h12M12 21v-5M9 18.500l3-3 3 3" />,
  talk: (
    <path d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4.500V17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 5.500h2v5.500h-2zM11 12.500h2v2h-2z" />
  ),
  report: (
    <path d="M2 3h20v14H2zM4.500 5.500v9h15v-9zM6 13V10h2.500v3zM10.500 13V7h2.500v6zM15 13V8.500h2.500V13zM8 19h8v2H8z" />
  ),
  ladder: <path d="M5 2h3v4h8V2h3v20h-3v-4H8v4H5zM8 8.500v2.500h8V8.500zM8 13.500V16h8v-2.500z" />,
  anchor: (
    <path
      fillRule="evenodd"
      d="M12 1.500a3.300 3.300 0 0 1 1.500 6.200V10H17v2.600h-3.500v6.500c2.600-.5 4.500-2 5.300-4.300L16.500 15.500 20 10.500l2.500 5.200-1.900-.5C19.600 19.700 16.200 22 12 22s-7.600-2.300-8.600-6.800l-1.900.5L4 10.500l3.500 5-2.300-.7c.8 2.300 2.700 3.800 5.300 4.300v-6.500H7V10h3.500V7.700A3.300 3.300 0 0 1 12 1.500zm0 2a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z"
    />
  ),
  // The flag at the end of a race.
  race: (
    <path
      fillRule="evenodd"
      d="M3 2h2.500v20H3zM7 3h15v12H7zM9.500 5v2.500H12V5zM14.500 5v2.500H17V5zM12 7.500V10h2.500V7.500zM17 7.500V10h2.500V7.500zM9.500 10v2.500H12V10zM14.500 10v2.500H17V10z"
    />
  ),
  // A ladder that goes down through a frame, and water.
  hatch: (
    <path d="M2 3h20v3H2zM7 7h2.500v2h5V7H17v9h-2.500v-1.500h-5V16H7zM9.500 11v1.500h5V11zM2 20c2-2 4-2 6 0s4 2 6 0 4-2 8 0v2H2z" />
  ),
  sack: (
    <path d="M9 2h6l-1.200 3.500C18.500 7.500 21 12 21 16a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5c0-4 2.500-8.500 7.200-10.500zM9 6h6M12 10v7M10 12h4M10 15h4" />
  ),
  // Somebody with a strap over their chest.
  belt: (
    <>
      <circle cx="12" cy="6" r="4" />
      <path d="M4 22v-5c0-3 3-5 8-5s8 2 8 5v5zM8 12.500 17 22M6 22h12" />
    </>
  ),
  helmet: <path d="M3 15a9 9 0 0 1 18 0v4h-7l-2-3H3zM12 16v-4h9M6 9l3 3" />,
  wheel: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="6" />
      <path d="M6 11h12v3h-4v4h-4v-4H6z" />
    </>
  ),
};
export const SignIcon = ({ sign }: { sign: Sign }) => (
  <svg className="cod-arm cod-sign" viewBox="0 0 24 24" aria-hidden="true">
    {SIGNS[sign]}
  </svg>
);

/** The wheel itself, all weapons, or what there is more of at one place. */
type Which = "actions" | "weapons" | "more";
interface Open {
  which: Which;
  /** The thumb is still down. Otherwise it waits until they tap something. */
  held: boolean;
}
/** Somewhere to point at: what it does, or which wheel it opens. */
interface Way extends Place {
  opens?: Which;
  act: () => void;
}
const nothing = () => {};

export function ActionWheel({
  actions,
  weapons,
  swap,
  tap,
}: {
  actions: readonly Action[];
  weapons: Weapons;
  /** They pick a group of weapons: see `Fight.swap`. */
  swap: (group: number) => void;
  /** Does what they want most at this moment. False: there is nothing. */
  tap: () => boolean;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [flick] = useState(() => new Flick());
  const ring = useRef<HTMLFieldSetElement>(null);
  const finger = useRef<{ id: number; timer: number; closes: boolean } | null>(null);
  /** The same as `open`, for what happens before React draws it. */
  const now = useRef<Open | null>(null);
  /** The weapons go away by themselves, a moment after the last tap. */
  const away = useRef(0);
  const go = (next: Open | null) => {
    clearTimeout(away.current);
    now.current = next;
    setOpen(next);
    setPick(null);
  };

  const several = actions.find((a) => a.more);
  const waysOf = (which: Which): (Way | null)[] => {
    if (which === "weapons") {
      return GROUPS.map(({ id, label }, n) => {
        const arm = armIn(n, weapons);
        const own = { key: id, icon: <ArmIcon id={armOf(arm ?? 0).id} />, label, short: label };
        return { ...own, off: arm === null, act: () => swap(n) };
      });
    }
    if (which === "more") {
      const icon = <SignIcon sign={several?.sign ?? "tram"} />;
      return (several?.more ?? []).map(({ label, act }) => {
        const [, to] = label.split(" to ");
        return { key: label, icon, label, short: to ?? label, act };
      });
    }
    return PLACES.map((place): Way | null => {
      if (place === "weapons") {
        const own = { key: place, label: "Weapons", short: "Weapons", act: nothing };
        return { ...own, icon: <ArmIcon id={armOf(weapons.armed).id} />, opens: "weapons" };
      }
      const a = actions.find((o) => o.place === place);
      if (!a) return null;
      const { label, short, act, off = false } = a;
      const own = { key: place, icon: <SignIcon sign={a.sign} />, label, short, off, act };
      return a.more ? { ...own, opens: "more" } : own;
    });
  };
  const ways = waysOf(open?.which ?? "actions");
  /** What the thumb points at now, on the wheel that is open. */
  const pointed = (): [number, Way] | null => {
    const all = waysOf(now.current?.which ?? "actions");
    const r = ring.current?.getBoundingClientRect();
    const middle = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    const n = flick.points(all.length, middle, performance.now());
    const way = n === null ? null : all[n];
    return n !== null && way && !way.off ? [n, way] : null;
  };
  const choose = (way: Way) => {
    if (way.off) return;
    if (way.opens) go({ which: way.opens, held: false });
    else {
      way.act();
      go(null);
    }
  };
  const held = open?.held === true;
  // Whoever rests on a place that has a wheel of its own gets that one, without letting go.
  useEffect(() => {
    if (!held) return;
    const timer = setInterval(() => {
      const opens = pointed()?.[1].opens;
      if (!opens || !flick.rests(performance.now())) return;
      flick.again(performance.now());
      go({ which: opens, held: true });
    }, 60);
    return () => clearInterval(timer);
  });
  useEffect(
    () => () => {
      clearTimeout(finger.current?.timer);
      clearTimeout(away.current);
    },
    [],
  );

  const end = () => {
    clearTimeout(finger.current?.timer);
    finger.current = null;
  };
  const close = held ? undefined : () => go(null);
  const first = wanted(actions);
  /** Why something here does not work now, such as a buyer who does not want this car. */
  const why = actions.find((a) => a.off)?.label;
  return (
    <>
      {open === null && (first || why) && (
        <p className="cod-tap" aria-hidden="true">
          {why && <small>{why}</small>}
          {first?.label}
        </p>
      )}
      <button
        type="button"
        className="cod-play-wheel cod-play-act"
        aria-label={first ? `${first.label}. Hold for more` : "What you can do"}
        aria-expanded={open !== null}
        data-tap={(first !== null && open === null) || undefined}
        onPointerDown={(e) => {
          // A second finger on it changes nothing.
          if (finger.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          flick.press(e.clientX, e.clientY, performance.now());
          const timer = window.setTimeout(() => {
            if (now.current === null) go({ which: "actions", held: true });
          }, TAP);
          finger.current = { id: e.pointerId, timer, closes: now.current !== null };
        }}
        onPointerMove={(e) => {
          if (finger.current?.id !== e.pointerId) return;
          flick.move(e.clientX, e.clientY, performance.now());
          if (!flick.moved) return;
          if (!now.current?.held) go({ which: now.current?.which ?? "actions", held: true });
          setPick(pointed()?.[0] ?? null);
        }}
        onPointerUp={(e) => {
          if (finger.current?.id !== e.pointerId) return;
          const { closes } = finger.current;
          end();
          if (flick.moved) {
            const way = pointed()?.[1];
            if (way) choose(way);
            else go(null);
          } else if (closes) go(null);
          else if (now.current) go({ ...now.current, held: false });
          else if (!tap()) go({ which: "actions", held: false });
        }}
        onPointerCancel={(e) => {
          if (finger.current?.id !== e.pointerId) return;
          end();
          go(null);
        }}
        // From a keyboard or a switch, which send no pointer at all.
        onClick={(e) => {
          if (e.detail === 0 && !tap()) go({ which: "actions", held: false });
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        {first && open === null ? (
          <>
            <SignIcon sign={first.sign} />
            <i>
              <Dots />
            </i>
          </>
        ) : (
          <Dots />
        )}
      </button>
      {open?.which === "weapons" ? (
        <GunWheel
          {...{ weapons, on: pick, ring, close }}
          again
          choose={(n) => {
            swap(n);
            // They can tap it again for the next one.
            clearTimeout(away.current);
            away.current = window.setTimeout(() => go(null), STAYS);
          }}
        />
      ) : (
        open && (
          <Ring
            {...{ name: "What you can do", places: ways, on: pick, ring, close }}
            says={(pick === null ? null : ways[pick]?.label) ?? ""}
            choose={(n) => {
              const way = ways[n];
              if (way) choose(way);
            }}
          />
        )
      )}
    </>
  );
}
