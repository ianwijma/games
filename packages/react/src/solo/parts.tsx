"use client";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { Logo } from "../brand";
import { useFeedback } from "../feedback/context";
import { useSound } from "../sound";
import { type Goal, nextAfter, openGoals, type Prize } from "./progress";
import "./solo.css";

/** How far something is, from 0 to 1. */
export function Bar({ part }: { part: number }) {
  const full = Math.max(0, Math.min(1, part));
  return (
    <span className="solo-bar" aria-hidden="true">
      <span style={{ transform: `scaleX(${full})` }} />
    </span>
  );
}

const Icon = ({ d, thick = 2.2 }: { d: string; thick?: number }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth={thick}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** The way out, the menu and the sound. While somebody plays there is only a button to rest. */
export function SoloTop({ onRest, menu }: { onRest?: () => void; menu?: ReactNode }) {
  const [sound, setSound] = useSound();
  if (onRest) {
    return (
      <div className="solo-top plays">
        <button type="button" className="solo-round" aria-label="Rest" onClick={onRest}>
          <Icon d="M9 6v12M15 6v12" thick={3} />
        </button>
      </div>
    );
  }
  return (
    <div className="solo-top">
      <a className="solo-round" href="/" aria-label="All games">
        <Logo width={36} height={36} aria-hidden="true" />
      </a>
      <span />
      {menu}
      <button
        type="button"
        className="solo-round"
        aria-label="Sound"
        aria-pressed={sound}
        onClick={() => setSound(!sound)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M4 9.5v5h3.4L12 18.8V5.2L7.4 9.5z" fill="currentColor" />
          <path
            d={
              sound
                ? "M15 9a4.2 4.2 0 0 1 0 6M17.4 6.4a8 8 0 0 1 0 11.2"
                : "M15.5 9.5l5 5M20.5 9.5l-5 5"
            }
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
}

/** A tap beside a sheet closes it. Escape does that by itself. */
function Sheet({
  sheet,
  name,
  title,
  onClose,
  children,
}: {
  sheet: RefObject<HTMLDialogElement | null>;
  name: string;
  title: string;
  onClose?: () => void;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a dialog by itself
    <dialog
      ref={sheet}
      className={`paper solo-sheet ${name}`}
      aria-label={title}
      onClick={(e) => e.target === e.currentTarget && sheet.current?.close()}
      onClose={onClose}
    >
      <div>{children}</div>
    </dialog>
  );
}

/** What you do not need while you play: how it works, less shaking, feedback, and starting over. */
export function SoloMenu({
  rules,
  loses,
  shaking,
  onStartOver,
}: {
  /** A few lines about how it works. */
  rules: readonly { what: string; how: string }[];
  /** What is gone when somebody starts over. */
  loses: string;
  /** `name`: for a game in which more goes quiet than the shaking. */
  shaking?: { name?: string; on: boolean; set: (on: boolean) => void };
  onStartOver?: () => void;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  // It took hours, so nobody may throw it away by accident.
  const [sure, setSure] = useState(false);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (sure) keep.current?.focus();
  }, [sure]);
  // Null as long as no feedback can be sent.
  const feedback = useFeedback();
  const close = () => sheet.current?.close();
  return (
    <>
      <button
        type="button"
        className="solo-round"
        aria-label="Menu"
        aria-haspopup="dialog"
        onClick={() => sheet.current?.showModal()}
      >
        <Icon d="M5 7h14M5 12h14M5 17h14" />
      </button>
      <Sheet sheet={sheet} name="solo-menu" title="Menu" onClose={() => setSure(false)}>
        <h2>{sure ? "Start over?" : "Menu"}</h2>
        {sure ? (
          <p>{loses}</p>
        ) : (
          <ul>
            {rules.map(({ what, how }) => (
              <li key={what}>
                <b>{what}</b> {how}
              </li>
            ))}
          </ul>
        )}
        <button ref={keep} type="button" className="btn primary block" onClick={close}>
          {sure ? "No, keep it" : "Back"}
        </button>
        {sure ? (
          <button
            key="sure"
            type="button"
            className="btn danger block"
            onClick={() => {
              close();
              onStartOver?.();
            }}
          >
            Yes, start over
          </button>
        ) : (
          <>
            {shaking && (
              <button
                type="button"
                className="btn block"
                aria-pressed={shaking.on}
                onClick={() => shaking.set(!shaking.on)}
              >
                {shaking.name ?? "Shaking"}: {shaking.on ? "on" : "off"}
              </button>
            )}
            {feedback && (
              <button
                type="button"
                className="btn block"
                onClick={() => {
                  close();
                  feedback.open();
                }}
              >
                Feedback
              </button>
            )}
            {onStartOver && (
              <button type="button" className="btn block" onClick={() => setSure(true)}>
                Start over
              </button>
            )}
          </>
        )}
      </Sheet>
    </>
  );
}

/** What you did just now stands on top, then what is open. */
export function SoloGoals<Kind extends string>({
  list,
  done,
  did,
  tally,
  textOf,
  gives,
}: {
  list: readonly Goal<Kind>[];
  /** Places in the list: of all that you ever did, and of those that the last round did. */
  done: readonly number[];
  did: readonly number[];
  /** What the last round did, or null when there was none. */
  tally: Readonly<Record<Kind, number>> | null;
  textOf: (goal: Goal<Kind>) => string;
  gives: (much: number) => string;
}) {
  const now = openGoals(list, done);
  // One that only opened now did not count in this round.
  const counted = openGoals(
    list,
    done.filter((i) => !did.includes(i)),
  );
  if (did.length + now.length === 0) {
    return <p className="solo-soft">You did every goal there is!</p>;
  }
  return (
    <ul className="solo-goals" aria-label="Goals">
      {[...did, ...now].map((i) => {
        const goal = list[i];
        if (!goal) return null;
        const is = did.includes(i);
        const so = tally && counted.includes(i) ? tally[goal.kind] : 0;
        return (
          <li key={i} className={is ? "done" : undefined}>
            <span>{textOf(goal)}</span>
            <em>{is ? `Done! ${gives(goal.gives)}` : gives(goal.gives)}</em>
            <Bar part={is ? 1 : so / goal.n} />
          </li>
        );
      })}
    </ul>
  );
}

/** The next thing for the shelf, and how far it is. */
export function SoloNext<P extends Prize>({
  list,
  much,
  what,
  togo,
}: {
  list: readonly P[];
  much: number;
  what: (prize: P) => string;
  togo: (much: number) => string;
}) {
  const next = nextAfter(list, much);
  if (!next) return null;
  return (
    <div className="solo-next">
      <span>
        Next {what(next)}: <b>{next.name}</b>
      </span>
      <span>{togo(next.at - much)}</span>
      <Bar part={much / next.at} />
    </div>
  );
}

/** What is new on the shelf. After a long round there can be more: the best two, and the rest waits there. */
export function SoloWon<P extends Prize>({
  prizes,
  what,
  take,
  onTake,
  where = "on your shelf",
}: {
  prizes: readonly P[];
  what: (prize: P) => string;
  /** What it says on the button. */
  take: string | ((prize: P) => string);
  onTake: (prize: P) => void;
  /** Where the rest waits, when the shelf has another name. */
  where?: string;
}) {
  return (
    <>
      {prizes.slice(-2).map((prize) => (
        <div key={`${what(prize)} ${prize.id}`} className="solo-won" role="status">
          <span>
            New {what(prize)}: <b>{prize.name}</b>
          </span>
          <button type="button" className="btn small" onClick={() => onTake(prize)}>
            {typeof take === "string" ? take : take(prize)}
          </button>
        </div>
      ))}
      {prizes.length > 2 && (
        <p className="solo-soft">
          And {prizes.length - 2} more {where}
        </p>
      )}
    </>
  );
}

export interface ShelfPart<P extends Prize = Prize> {
  id: string;
  name: string;
  list: readonly P[];
  /** The one that you have in use. */
  own: string;
  /** Wider pictures, for what is more than a thing. */
  wide?: boolean;
}
/**
 * Pictures by the id of what is on them, made when somebody looks. All of them at once can take a second or more. Give them one
 * after the other then, from a generator: the sheet moves in between.
 */
export type ShelfPictures =
  | Readonly<Record<string, string>>
  | Iterable<readonly [id: string, picture: string]>;

/** Everything there is to get, with pictures, on a sheet with a tab for every kind. */
export function SoloShelf<P extends Prize>({
  title,
  label,
  parts,
  much,
  counts,
  togo,
  pictures,
  size,
  onChoose,
  all,
}: {
  title: string;
  /** What you have now, on the button that opens it. */
  label: ReactNode;
  parts: readonly ShelfPart<P>[];
  much: number;
  /** What you have in all, in words. */
  counts: string;
  togo: (much: number) => string;
  pictures: (part: string) => ShelfPictures;
  /** Of a picture, in dots. */
  size: readonly [width: number, height: number];
  onChoose: (part: string, id: string) => void;
  /** Only in a preview: somebody who tries the game can have everything at once. */
  all?: { on: boolean; set: (on: boolean) => void };
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const shelf = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [made, setMade] = useState<Readonly<Record<string, Readonly<Record<string, string>>>>>({});
  const drawn = useRef(pictures);
  drawn.current = pictures;
  useEffect(() => {
    if (!open) return;
    // What you have now may be far down.
    const own = shelf.current?.querySelector("[aria-pressed=true]");
    own?.scrollIntoView?.({ block: "center" });
    const add = (more: Readonly<Record<string, string>>) =>
      setMade((was) => ({ ...was, [open]: { ...was[open], ...more } }));
    let each: Iterator<readonly [string, string]> | undefined;
    const next = () => {
      const one = each?.next();
      if (!one || one.done) return;
      add({ [one.value[0]]: one.value[1] });
      soon = setTimeout(next, 0);
    };
    // The sheet is there first, and then its pictures.
    let soon = setTimeout(() => {
      const all = drawn.current(open);
      if (!(Symbol.iterator in all)) return add(all);
      each = all[Symbol.iterator]();
      next();
    }, 30);
    return () => {
      clearTimeout(soon);
      each?.return?.();
    };
  }, [open]);
  const yours = ({ at }: P) => all?.on || at <= much;
  const part = parts.find((p) => p.id === open);
  return (
    <>
      <button
        type="button"
        className="solo-own"
        aria-haspopup="dialog"
        onClick={() => {
          sheet.current?.showModal();
          setOpen(parts[0]?.id ?? null);
        }}
      >
        <span>{label}</span>
        <span>Change</span>
      </button>
      <Sheet sheet={sheet} name="solo-shelf" title={title} onClose={() => setOpen(null)}>
        <header>
          <h2>{title}</h2>
          <span>{counts}</span>
        </header>
        {/* biome-ignore lint/a11y/useSemanticElements: these are tabs and no form */}
        <div className="solo-tabs" role="group" aria-label="What to change">
          {parts.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={open === p.id}
              onClick={() => setOpen(p.id)}
            >
              {p.name}{" "}
              <small>
                {p.list.filter(yours).length} of {p.list.length}
              </small>
            </button>
          ))}
        </div>
        <ul ref={shelf} className={part?.wide ? "wide" : undefined}>
          {part?.list.map((it) => {
            const picture = made[part.id]?.[it.id];
            return (
              <li key={it.id}>
                <button
                  type="button"
                  aria-pressed={part.own === it.id}
                  aria-disabled={!yours(it)}
                  className={yours(it) ? undefined : "locked"}
                  onClick={() => yours(it) && onChoose(part.id, it.id)}
                >
                  {picture ? (
                    <img src={picture} alt="" width={size[0]} height={size[1]} />
                  ) : (
                    <span className="blank" style={{ aspectRatio: `${size[0]} / ${size[1]}` }} />
                  )}
                  <b>{it.name}</b>
                  {!yours(it) && <span className="togo">{togo(it.at - much)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <footer>
          {all && (
            <label>
              <input type="checkbox" checked={all.on} onChange={(e) => all.set(e.target.checked)} />
              Preview: unlock everything
            </label>
          )}
          <button
            type="button"
            className="btn primary block"
            onClick={() => sheet.current?.close()}
          >
            Done
          </button>
        </footer>
      </Sheet>
    </>
  );
}
