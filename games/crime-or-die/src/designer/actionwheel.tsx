/**
 * The button of the action wheel, for who plays with their thumbs (rows 339 to 341). It shows what a short tap does. Hold it
 * or slide away from it for everything else. What a thumb on it means is in `flick.ts`, and what there is to do in
 * `play/actions.ts`. The pictures are in `wheelsigns.tsx`.
 */
import { useEffect, useRef, useState } from "react";
import { armOf } from "../people/arms";
import { PLACES } from "../play/actionpart";
import { type Action, wanted } from "../play/actions";
import { GROUPS } from "../play/groups";
import { Flick, TAP } from "./flick";
import { armIn, GunWheel, STAYS, type Weapons } from "./gunwheel";
import { ArmIcon } from "./hit";
import { Dots, type Place, Ring } from "./wheel";
import { SignIcon } from "./wheelsigns";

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
