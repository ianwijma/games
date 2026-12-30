"use client";
import type { ReactNode } from "react";
import { Face } from "./Face";
import type { Action, View } from "./game";
import { atLeast, FLOOR, guessPart, POINTS, sumOf, TOP } from "./odds";
import type { Tap } from "./Table";
import { many, of100 } from "./words";

interface Props {
  view: View;
  own: number;
  lit(tap: Tap): true | undefined;
  onAct(tap: Tap, action: Action): void;
}
/** Two answers beside each other. */
function Two({ children }: { children: ReactNode }) {
  return <div className="dm-two">{children}</div>;
}

/** liar: shake all three, or leave the one that lies there? */
export function Leave({
  view,
  leave,
  lit,
  onLeave,
}: Pick<Props, "view" | "lit"> & { leave: boolean; onLeave(leave: boolean): void }) {
  const { out, bar } = view;
  if (out === null) return null;
  const more = bar + 1;
  return (
    <fieldset className="dm-leave" aria-label="Which dice do you shake?">
      <button
        type="button"
        className="btn"
        data-key="leave"
        data-lit={lit("leave")}
        aria-pressed={leave}
        onClick={() => onLeave(true)}
      >
        <span>
          Leave the <Face eyes={out} />
        </span>
        <small>{`${more} or more: ${of100(atLeast(more, [out]))}`}</small>
      </button>
      <button
        type="button"
        className="btn"
        data-key="all"
        data-lit={lit("all")}
        aria-pressed={!leave}
        onClick={() => onLeave(false)}
      >
        All three
        <small>{`${more} or more: ${of100(atLeast(more, []))}`}</small>
      </button>
    </fieldset>
  );
}

/** liar: you have looked. Which die do you show, and how much do you say? */
export function Say({
  view,
  shows,
  lit,
  onShow,
  onAct,
}: Omit<Props, "own"> & { shows: number; onShow(shows: number): void }) {
  const { mine, bar, n, out } = view;
  if (!mine) return null;
  const total = sumOf(mine);
  const from = Math.max(bar, FLOOR) + 1;
  return (
    <div className="dm-say">
      {out === null && (
        <fieldset aria-label="Which die do you show?">
          <span>Show</span>
          {mine.map((eyes, k) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: two of them can be the same
              key={k}
              type="button"
              data-key={`show ${k}`}
              data-lit={lit(`show ${k as 0 | 1 | 2}`)}
              aria-pressed={k === shows}
              onClick={() => onShow(k)}
            >
              <Face eyes={eyes} />
            </button>
          ))}
          <b>{`You have ${total}`}</b>
        </fieldset>
      )}
      <fieldset className="dm-claims" aria-label="I have at least">
        <span>{out === null ? "I have at least" : `You have ${total}. I have at least`}</span>
        <div>
          {Array.from({ length: TOP + 1 - from }, (_, k) => k + from).map((claim) => (
            <button
              key={claim}
              type="button"
              data-key={`say ${claim}`}
              data-lit={lit(`say ${claim}`)}
              data-true={claim <= total || undefined}
              aria-label={`${claim}, ${claim <= total ? "true" : "a lie"}`}
              onClick={() => onAct(`say ${claim}`, { type: "say", n, many: claim, shows })}
            >
              {claim}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/** liar: somebody said something. Is it true? For who has to believe it, and for who looks on. */
export function Judge({ view, own, lit, onAct }: Props) {
  const { said, out, judge, n, smells } = view;
  if (!said || out === null || said.seat === own) return null;
  const need = said.many - out;
  const luck = of100(atLeast(said.many, [out]));
  const words = (
    <p className="dm-words">
      <Face eyes={out} />
      {` lies there. The other two have to be ${need} or more: by luck alone ${luck}.`}
    </p>
  );
  if (judge === own) {
    return (
      <>
        {words}
        <Two>
          <button
            type="button"
            className="btn"
            data-key="believe"
            data-lit={lit("believe")}
            disabled={said.many >= TOP}
            onClick={() => onAct("believe", { type: "judge", n, believes: true })}
          >
            I believe it
            <small>{said.many >= TOP ? "but nothing is more" : `then I beat ${said.many}`}</small>
          </button>
          <button
            type="button"
            className="btn primary"
            data-key="doubt"
            data-lit={lit("doubt")}
            onClick={() => onAct("doubt", { type: "judge", n, believes: false })}
          >
            Liar!
            <small>open it</small>
          </button>
        </Two>
      </>
    );
  }
  const smell = smells[own] ?? null;
  return (
    <>
      {words}
      <Two>
        {[true, false].map((lie) => (
          <button
            key={`${lie}`}
            type="button"
            className="btn"
            data-key={lie ? "smell lie" : "smell true"}
            data-lit={lit(lie ? "smell lie" : "smell true")}
            aria-pressed={smell === lie}
            disabled={smell !== null && smell !== lie}
            onClick={() =>
              smell === null && onAct(lie ? "smell lie" : "smell true", { type: "smell", n, lie })
            }
          >
            {lie ? "I smell a lie" : "I think it is true"}
          </button>
        ))}
      </Two>
    </>
  );
}

/** streak: higher or lower, or first a die? */
export function Guess({ view, own, lit, onAct }: Props) {
  const { row, opened, n, calls, waits, still } = view;
  const last = row.at(-1);
  if (last === undefined || !still[own]) return null;
  const step = opened.length;
  const [now = 1, later] = [POINTS[step as 0 | 1 | 2], POINTS[(step + 1) as 0 | 1 | 2]];
  const call = calls[own];
  const done = call !== null && call !== undefined;
  const waiting = waits[own] === true;
  const say = (up: boolean) => (
    <button
      type="button"
      className="btn"
      data-key={up ? "higher" : "lower"}
      data-lit={lit(up ? "higher" : "lower")}
      aria-pressed={done && call.up === up}
      disabled={done || waiting}
      onClick={() => onAct(up ? "higher" : "lower", { type: "call", n, step, up })}
    >
      {up ? "Higher" : "Lower"}
      <small>{of100(guessPart(up, last, opened))}</small>
    </button>
  );
  return (
    <>
      <p className="dm-words">
        {`Than ${last}? For ${many(now, "point")} now.`}
        {step > 0 && ` ${sumOf(opened)} is open.`}
      </p>
      <Two>
        {say(false)}
        {say(true)}
      </Two>
      {later !== undefined && (
        <button
          type="button"
          className="btn block"
          data-key="wait"
          data-lit={lit("wait")}
          aria-pressed={waiting}
          disabled={done || waiting}
          onClick={() => onAct("wait", { type: "call", n, step, up: null })}
        >
          First open a die
          <small>{`then it counts for ${later}`}</small>
        </button>
      )}
    </>
  );
}
