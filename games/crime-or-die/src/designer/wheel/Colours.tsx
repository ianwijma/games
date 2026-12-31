/** Five colours on the screen: which one does it stop on? The rules are in `casino/wheelcolours.ts`. */
import { type CSSProperties, useEffect, useImperativeHandle, useState } from "react";
import { AGAIN, FIELD, GO, LATE, UNDO } from "../../casino/board";
import type { View } from "../../casino/gameview";
import { COLOURS, mostOn } from "../../casino/wheelcolours";
import type { ColoursView } from "../../casino/wheelcoloursview";
import { type CasinoProps, dollars } from "../casinoparts";
import { useKnows } from "../dice/Hint";
import { useWent } from "../dice/hooks";
import { chipKey, Go, isGo, Purse } from "../dome/Frame";
import { useTaps } from "../roulette/useTaps";
import { on, total } from "../roulette/words";
import { Frame, useFriends, useReason } from "./Frame";
import { PAINTS, SIGNS } from "./look";
import { NEWS, newsNow } from "./news";
import { useWheel } from "./useWheel";
import { cameOf, colourName, colourSays, coloursText } from "./words";

const EVERY = COLOURS.map((_, c) => c);
const paintOf = (c: number) => {
  const [paint, ink] = PAINTS[c] ?? [];
  return { "--paint": paint, "--ink": ink } as CSSProperties;
};

export function Colours(props: CasinoProps & { table: ColoursView & View }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const wheel = useWheel(table, { throwDice: props.throwDice, below: ".cod-bigwheel-low" });
  const { seen, still, play, hud } = wheel;
  const { phase, chips, most, again, before } = seen;
  const { nameAt, colourAt } = useFriends(seen, mates);
  const alone = seen.mates.length === 0;

  // --- What they can do ---
  const [readied, setReadied] = useWent(phase === "bet" && !seen.ready);
  const ready = phase === "bet" && (seen.ready || readied);
  const bets = still && phase === "bet" && !ready;
  // Your own chips lie there before the table has heard of them.
  const taps = useTaps(seen.mine, phase === "bet" && !seen.ready);
  const { shown } = taps;
  const sum = total(shown);
  const swings = still && (seen.swings || (alone && bets && sum > 0));
  useEffect(() => {
    if (play) play.may = swings;
  }, [play, swings]);
  const [choice, setChoice] = useState(0);
  const chip = chips[choice] ?? 1;
  const [reason, setReason] = useReason(hud?.soft ?? 0);
  const { knows, learn } = useKnows("crime-or-die:wheel", NEWS);
  const news = still ? newsNow(knows, { ...seen, mine: shown }, swings) : null;

  const put = (c: number) => {
    if (!bets) return;
    const [there, limit] = [on(shown, c), mostOn(c, most, chips)];
    // The biggest chip that still fits there.
    const fits = [...chips].reverse().find((o) => o <= chip && there + o <= limit && o <= cash);
    if (fits === undefined) {
      const full = there + (chips[0] ?? 1) > limit;
      const most = `${dollars(limit)} is the most on ${colourName(c)}`;
      return setReason(full ? most : "Not enough cash");
    }
    setReason(null);
    if (!bet(FIELD + c, fits)) return;
    taps.put([c, fits]);
    learn("colour");
  };
  const undoes = still && phase === "bet" && sum > 0;
  const undo = () => {
    if (!undoes) return;
    bet(UNDO, 0);
    taps.back();
    setReadied(false);
  };
  /** Nobody looks: one more chip on what came already, the biggest that they have and that fits. */
  const [, lateMost] = (still && phase === "told" && seen.late) || [0, 0];
  const late = [...chips].reverse().find((c) => c <= lateMost && c <= cash);
  const goes = (): { does?: () => void; text: string; small?: string } => {
    // On which colour is clear: only that one is lit.
    if (late) return { does: () => bet(LATE, late), text: "Slip", small: `${dollars(late)} on it` };
    if (swings) return { does: () => play?.swing(null), text: "Swing", small: "or swipe" };
    if (still && phase === "told") return { does: () => bet(GO, 0), text: "Next" };
    if (!bets) return { text: "Swing" };
    if (sum === 0 && again > 0 && again <= cash) {
      const does = () => {
        bet(AGAIN, again);
        if (alone) return;
        bet(GO, 0);
        setReadied(true);
      };
      return { does, text: "Again", small: dollars(again) };
    }
    if (alone) return { text: "Swing" };
    const does = () => {
      bet(GO, 0);
      setReadied(true);
    };
    // Whoever has nothing on it can also just look.
    return { does, text: sum > 0 ? "Ready" : "Skip" };
  };
  const go = goes();
  useImperativeHandle(handle, () => (code: string) => {
    const number = chipKey(code);
    if (number !== null) setChoice(number);
    else if (code === "Backspace") undo();
    else if (isGo(code)) go.does?.();
    else return false;
    return true;
  });

  const came = still ? cameOf(seen) : null;
  const now = coloursText(seen, { nameAt, ready, turns: hud?.turns ?? false, sum });
  const says = bets || swings ? (reason ?? now) : now;
  return (
    <Frame
      {...{ wheel, says, news }}
      won={still && phase === "told" && seen.gain > 0}
      onOk={(one) => learn(one)}
      onSwung={() => learn("swing")}
      bar={
        <>
          <Purse {...{ chips, choice, cash, keys }} onChoose={setChoice} />
          <button type="button" disabled={!undoes} onClick={undo}>
            Undo
          </button>
          <Go {...go} keys={keys} />
        </>
      }
    >
      <ol className="cod-bigwheel-before" aria-label="What came before, the newest first">
        {before.map((c, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: they only move on.
          <li key={k} style={paintOf(c)}>
            <span className="cod-hidden">{colourName(c)}</span>
            <Sign colour={c} />
          </li>
        ))}
      </ol>
      <fieldset className="cod-bigwheel-low" aria-label="The colours">
        {EVERY.map((c) => {
          const own = on(shown, c);
          const theirs = seen.others.filter((o) => o.bets.some(([one]) => one === c));
          return (
            <button
              key={c}
              type="button"
              disabled={!bets}
              data-own={own > 0 || undefined}
              data-came={came === c || undefined}
              data-gone={(came !== null && came !== c) || undefined}
              aria-label={colourSays(c, own, seen, nameAt)}
              style={paintOf(c)}
              onClick={() => put(c)}
            >
              <span>
                <Sign colour={c} />×{COLOURS[c]?.times}
              </span>
              {own > 0 && <b>{dollars(own)}</b>}
              {theirs.map((o) => (
                <i key={o.seat} style={{ "--own": colourAt(o.seat) } as CSSProperties}>
                  {nameAt(o.seat).slice(0, 1).toUpperCase()}
                </i>
              ))}
            </button>
          );
        })}
      </fieldset>
    </Frame>
  );
}

const Sign = ({ colour }: { colour: number }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={SIGNS[colour]} />
  </svg>
);
