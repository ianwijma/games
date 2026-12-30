/**
 * Open up on the screen. While you choose the cloth lies below the dome, and after a die you first see what it did: then your money can
 * stay, go somewhere else, or come home. The rules are in `casino/domeopen.ts`.
 */
import { chanceOn, eyesOn, SAME, SMALL, totalField, totalOn } from "@games/tumble/sicbo";
import { type CSSProperties, useEffect, useImperativeHandle, useState } from "react";
import { AGAIN, FIELD, GO, LATE, UNDO } from "../../casino/board";
import { sum, TAKE, timed } from "../../casino/dome";
import { fitsOn, type OpenView } from "../../casino/domeopen";
import type { View } from "../../casino/table";
import { chipText } from "../cardlook";
import { type CasinoProps, dollars } from "../casinoparts";
import { useKnows } from "../dice/Hint";
import { hexOf, useWent } from "../dice/hooks";
import { money } from "../dice/words";
import { Face } from "./Face";
import { chipKey, Frame, Go, isGo, Plate, Purse, Take } from "./Frame";
import { NEWS, newsNow } from "./news";
import { useDome } from "./useDome";
import { canBe, fieldName, fieldSays, openText, paysText } from "./words";

/** Milliseconds that a reason stays there why something did not go. */
const SAYS = 2200;
/** Below each half of the cloth its own totals: 3 to 10 and 11 to 18, in two rows of four. */
const TOTALS = [0, 4].flatMap((row) =>
  [3, 11].flatMap((from) => [0, 1, 2, 3].map((k) => totalField(from + row + k))),
);

export function Open(props: CasinoProps & { table: OpenView & View }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const dome = useDome(table, bet);
  const { seen, still, play, hud } = dome;
  const { phase, opened, field, pot, put, laid, most, cap, chips, again } = seen;
  const step = opened.length;
  const others = table.mates.flatMap(([at, id]) => {
    const mate = mates.find((m) => m.id === id);
    return mate ? [{ seat: at, name: mate.name, colour: hexOf(mate.colour) }] : [];
  });
  const nameAt = (at: number) => others.find((o) => o.seat === at)?.name ?? "Somebody";

  // --- What they can do ---
  const [readied, setReadied] = useWent(phase === "bet" && !seen.ready);
  const ready = phase === "bet" && (seen.ready || readied);
  const asks = still && seen.asks && !ready;
  /** After a die the cloth is away, until they want to move. */
  const [moves, setMoves] = useState("");
  const moment = `${seen.n}.${step}`;
  const cloth = seen.asks && !hud?.holds && (step === 0 || moves === moment);
  const [choice, setChoice] = useState(0);
  const chip = chips[choice] ?? 1;
  const [reason, setReason] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!reason) return;
    const timer = setTimeout(() => setReason(null), SAYS);
    return () => clearTimeout(timer);
  }, [reason]);
  const { knows, learn } = useKnows("crime-or-die:dome", NEWS);
  const shakes = still && (hud?.shakes ?? false);
  const lifts = still && (hud?.lifts ?? false);
  const news = still ? newsNow(knows, seen, { shakes, lifts, looked: false }) : null;

  const puts = (to: number) => {
    if (!asks) return;
    if (pot > 0 && to !== field) {
      if (!fitsOn(to, pot, opened, cap)) {
        return setReason({ text: `That is too much for ${fieldName(to)}` });
      }
      bet(FIELD + to, 0);
      return learn("field", ...(step > 0 ? (["move"] as const) : []));
    }
    const fits = [...chips]
      .reverse()
      .find((c) => c <= chip && c <= cash && put + c <= most && fitsOn(to, pot + c, opened, cap));
    if (fits === undefined) {
      const least = chips[0] ?? 1;
      const full = put + least > most ? `${dollars(most)} is the most` : "More does not fit there";
      return setReason({ text: least > cash ? "Not enough cash" : full });
    }
    setReason(null);
    if (bet(FIELD + to, fits)) learn("field");
  };
  const takes = asks && step > 0 && pot > 0;
  const [took, setTook] = useWent(takes);
  const take = () => {
    if (!takes || took) return;
    bet(timed(TAKE, seen), 0);
    setTook(true);
    learn("move");
  };
  const undo = () => {
    if (!asks || laid === 0) return;
    bet(UNDO, 0);
  };
  /** Nobody looks: one more chip on what came out already, the biggest that they have and that fits. */
  const [lateField, lateMost] = (still && phase === "told" && seen.late) || [0, 0];
  const late = [...chips].reverse().find((c) => c <= lateMost && c <= cash);
  const goes = (): { does?: () => void; text: string; small?: string } => {
    if (late) {
      const small = `${dollars(late)} on ${fieldName(lateField)}`;
      return { does: () => void bet(LATE, late), text: "Slip", small };
    }
    // Once all of it is open, that is what comes next.
    if (phase === "shake" || step === 3) {
      const does = () => {
        play?.itself();
        learn("shake");
      };
      return { ...(shakes && { does }), text: "Shake" };
    }
    const repeats = asks && again !== null && again[1] <= cash;
    if (phase === "bet") {
      const does = () => {
        if (repeats && again) bet(AGAIN, again[1]);
        bet(GO, 0);
        setReadied(true);
        learn("move");
      };
      // Alone there is nothing to lift for without a bet.
      const alone = seen.mates.length === 0;
      if (repeats && again) {
        const more = alone ? () => void bet(AGAIN, again[1]) : does;
        return {
          does: more,
          text: "Again",
          small: `${dollars(again[1])} on ${fieldName(again[0])}`,
        };
      }
      if (alone) return { text: "Lift" };
      return { ...(asks && { does }), text: pot > 0 ? (step > 0 ? "Leave it" : "Ready") : "Skip" };
    }
    const does = () => {
      play?.itself();
      learn("lift", ...(step > 0 ? (["move"] as const) : []));
    };
    return { ...(lifts && { does }), text: "Lift" };
  };
  const go = goes();
  useImperativeHandle(handle, () => (code: string) => {
    const number = chipKey(code);
    if (number !== null) setChoice(number);
    else if (code === "Backspace") laid > 0 ? undo() : take();
    else if (isGo(code)) go.does?.();
    else return false;
    return true;
  });
  // Whoever did it with their thumb knows it too.
  useEffect(() => {
    if (hud?.holds) learn(hud.shakes || phase === "shake" ? "shake" : "lift");
  }, [hud?.holds, hud?.shakes, phase, learn]);

  const says = reason && asks ? reason.text : openText(seen, { nameAt, ready });
  const over = step === 3 && phase === "told";
  const mood = seen.gain > 0 ? "good" : seen.gain < 0 ? "bad" : undefined;
  const bar = cloth ? (
    <>
      <Purse {...{ chips, choice, cash, keys }} onChoose={setChoice} />
      {takes && laid === 0 ? (
        <Take much={money(pot)} does={took ? undefined : take} />
      ) : (
        <button type="button" disabled={!asks || laid === 0} onClick={undo}>
          Undo
        </button>
      )}
      <Go {...go} keys={keys} />
    </>
  ) : (
    <>
      {step > 0 && !over && seen.asks && (
        <>
          {pot > 0 && <Take much={money(pot)} does={takes && !took ? take : undefined} />}
          <button
            type="button"
            className="cod-dome-move"
            disabled={!asks}
            onClick={() => setMoves(moment)}
          >
            {pot > 0 ? "Move" : "Bet"}
          </button>
        </>
      )}
      <Go {...go} keys={keys} />
    </>
  );
  return (
    <Frame
      {...{ dome, says, news, bar }}
      won={still && seen.gain > 0 && (over || pot === 0)}
      onOk={(one) => learn(one)}
    >
      {step > 0 && still && !cloth && (
        <Plate
          side="left"
          name={over ? "Together" : "So far"}
          text={`${sum(opened)}`}
          mood={over ? mood : undefined}
        />
      )}
      {!cloth && field !== null && pot > 0 && (
        <Plate
          side="right"
          name={fieldName(field)}
          text={money(pot)}
          small={canBe(field, opened, pot)}
        />
      )}
      {hud && cloth && <Cloth {...{ seen, asks, others, nameAt }} onPut={puts} />}
      {hud && !cloth && others.length > 0 && <Others {...{ seen, others }} />}
    </Frame>
  );
}

interface Friend {
  seat: number;
  name: string;
  colour: string;
}
/** Real buttons, so a finger, a keyboard, a controller and a screen reader can all use them. */
function Cloth({
  seen,
  asks,
  others,
  nameAt,
  onPut,
}: {
  seen: OpenView;
  asks: boolean;
  others: readonly Friend[];
  nameAt(seat: number): string;
  onPut(field: number): void;
}) {
  const one = (field: number) => {
    const { opened, pot } = seen;
    const comes = chanceOn(field, opened).part > 0;
    const own = seen.field === field && pot > 0;
    const theirs = seen.others.filter((o) => o.field === field && o.pot > 0);
    const [eyes, total] = [eyesOn(field), totalOn(field)];
    return (
      <button
        key={field}
        type="button"
        data-half={total === null && eyes === null && field !== SAME ? field : undefined}
        data-same={field === SAME || undefined}
        data-own={own || undefined}
        disabled={!asks || !comes}
        data-gone={!comes || undefined}
        aria-label={fieldSays(field, seen, nameAt)}
        onClick={() => onPut(field)}
      >
        {eyes !== null ? (
          <Face eyes={eyes} />
        ) : (
          <b>{total ?? (field === SAME ? "3 same" : fieldName(field))}</b>
        )}
        {total === null && eyes === null && field !== SAME && (
          <span>{field === SMALL ? "3 to 10" : "11 to 18"}</span>
        )}
        {comes && !own && <small>{paysText(field, opened)}</small>}
        {own && <em>{chipText(Math.floor(pot))}</em>}
        {theirs.map((o) => {
          const friend = others.find((f) => f.seat === o.seat);
          return (
            <i key={o.seat} style={{ "--own": friend?.colour } as CSSProperties}>
              {(friend?.name ?? "?").slice(0, 1).toUpperCase()}
            </i>
          );
        })}
      </button>
    );
  };
  return (
    <fieldset className="cod-dome-cloth" aria-label="The cloth">
      <div className="cod-dome-halves">{[0, 1].map(one)}</div>
      <div className="cod-dome-low">
        {TOTALS.map(one)}
        {[1, 2, 3, 4, 5, 6].map((eyes) => one(17 + eyes))}
        {one(SAME)}
      </div>
    </fieldset>
  );
}
/** What the money of friends lies on, when the cloth is away. */
function Others({ seen, others }: { seen: OpenView; others: readonly Friend[] }) {
  return (
    <ul className="cod-dome-others">
      {seen.others.map((o) => {
        const friend = others.find((f) => f.seat === o.seat);
        const what =
          o.pot > 0 && o.field !== null
            ? `${fieldName(o.field)} ${dollars(Math.floor(o.pot))}`
            : o.gain !== 0
              ? `${o.gain > 0 ? "+" : "-"}${dollars(o.gain)}`
              : null;
        return what === null ? null : (
          <li key={o.seat} style={{ "--own": friend?.colour } as CSSProperties}>
            <b>{friend?.name ?? "Somebody"}</b> {what}
          </li>
        );
      })}
    </ul>
  );
}
