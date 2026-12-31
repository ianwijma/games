/** Streak on the screen: more or less than the last one? The rules are in `casino/domestreak.ts`. */
import { type CSSProperties, useEffect, useImperativeHandle, useState } from "react";
import { AGAIN, FIELD, GO, UNDO } from "../../casino/board";
import { HIGHER, LOWER, sum, TAKE, timed, WAIT } from "../../casino/dome";
import { growsTo } from "../../casino/domestreak";
import type { StreakView } from "../../casino/domestreakview";
import type { View } from "../../casino/gameview";
import { type CasinoProps, dollars } from "../casinoparts";
import { useKnows } from "../dice/Hint";
import { hexOf, useWent } from "../dice/hooks";
import { money } from "../dice/words";
import { chipKey, Frame, Go, isGo, Plate, Purse, Take } from "./Frame";
import { NEWS, newsNow } from "./news";
import { useDome } from "./useDome";
import { guessText, streakText } from "./words";

/** Milliseconds that a reason stays there why something did not go. */
const SAYS = 2200;

export function Streak(props: CasinoProps & { table: StreakView & View }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const dome = useDome(table, bet);
  const { seen, still, play, hud } = dome;
  const { phase, opened, pot, laid, put, most, chips, again, guess, than, waits } = seen;
  const step = opened.length;
  const alone = seen.mates.length === 0;
  const others = seen.mates.flatMap(([at, id]) => {
    const mate = mates.find((m) => m.id === id);
    return mate ? [{ seat: at, name: mate.name, colour: hexOf(mate.colour) }] : [];
  });
  const nameAt = (at: number) => others.find((o) => o.seat === at)?.name ?? "Somebody";

  // --- What they can do ---
  /** Between two shakes: bet, take it, or go on. */
  const calm = phase === "bet" || (phase === "shake" && seen.asks);
  const [readied, setReadied] = useWent(phase === "bet" && !seen.ready);
  const ready = phase === "bet" && (seen.ready || readied);
  const on = pot > 0 && laid === 0;
  const bets = still && calm && !ready && !on;
  const shakes = still && (hud?.shakes ?? false);
  const lifts = still && (hud?.lifts ?? false);
  const [reason, setReason] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!reason) return;
    const timer = setTimeout(() => setReason(null), SAYS);
    return () => clearTimeout(timer);
  }, [reason]);
  const { knows, learn } = useKnows("crime-or-die:dome", NEWS);
  const news = still ? newsNow(knows, seen, { shakes, lifts, looked: false }) : null;

  /** There is only one place for it, so a tap on a chip puts it down. */
  const puts = (n: number) => {
    if (!bets) return;
    const much = chips[n] ?? 1;
    if (much > cash) return setReason({ text: "Not enough cash" });
    if (put + much > most) return setReason({ text: `${dollars(most)} is the most` });
    setReason(null);
    if (bet(FIELD, much)) learn("bet");
  };
  const undo = () => {
    if (bets && laid > 0) bet(UNDO, 0);
  };
  const takes = still && calm && on && !ready;
  const [took, setTook] = useWent(takes);
  const take = () => {
    if (!takes || took) return;
    bet(timed(TAKE, seen), 0);
    setTook(true);
    learn("take");
  };
  const fixed = guess !== null && guess.at < step;
  const asks = still && seen.asks && !calm && pot > 0 && !fixed;
  const tells = (what: number) => {
    if (!asks) return;
    bet(timed(what, seen), 0);
    learn("guess");
  };
  const lift = () => {
    play?.itself();
    learn("lift", "guess");
  };
  const goes = (): { does?: () => void; text: string; small?: string } => {
    // Once all of it is open, that is what comes next.
    if (phase === "shake" || (phase === "told" && step === 3)) {
      const does = () => {
        play?.itself();
        learn("shake", ...(on && calm ? (["take"] as const) : []));
      };
      return { ...(shakes && { does }), text: "Shake" };
    }
    if (!calm) {
      if (phase === "guess" && asks && step < 2 && !waits) {
        return { does: () => tells(WAIT), text: "First a die" };
      }
      return { ...(lifts && { does: lift }), text: "Lift" };
    }
    const repeats = bets && laid === 0 && again > 0 && again <= cash;
    if (repeats) {
      const does = () => {
        bet(AGAIN, again);
        learn("bet");
        if (alone) return;
        bet(GO, 0);
        setReadied(true);
      };
      return { does, text: "Again", small: dollars(again) };
    }
    if (alone) return { text: "Shake" };
    const does = () => {
      bet(GO, 0);
      setReadied(true);
      learn("take");
    };
    return {
      ...(still && calm && !ready && { does }),
      text: on ? "Go on" : laid > 0 ? "Ready" : "Skip",
    };
  };
  const go = <Go {...goes()} keys={keys} />;
  useImperativeHandle(handle, () => (code: string) => {
    const number = chipKey(code);
    if (number !== null && calm && !on) puts(number);
    else if (code === "Backspace") on ? take() : undo();
    else if (code === "ArrowLeft") tells(LOWER);
    else if (code === "ArrowRight") tells(HIGHER);
    else if (isGo(code)) goes().does?.();
    else return false;
    return true;
  });
  // Whoever did it with their thumb knows it too.
  useEffect(() => {
    if (hud?.holds) learn(phase === "shake" ? "shake" : "lift");
  }, [hud?.holds, phase, learn]);

  const over = step === 3 && phase === "told";
  const says = reason && bets ? reason.text : streakText(seen, { nameAt, ready });
  const right = over && pot > 0;
  const guesses = !calm && phase !== "shake" && pot > 0 && !over;
  const button = (up: boolean) => {
    const to = growsTo(seen, up);
    const chosen = guess?.up === up;
    const shows = chosen ? guess.to : to;
    return (
      <button
        type="button"
        className="cod-dome-guess"
        aria-pressed={chosen}
        disabled={!asks || to === null}
        onClick={() => tells(up ? HIGHER : LOWER)}
      >
        {guessText(up, than)}
        <small>{shows === null || (fixed && !chosen) ? "–" : money(shows)}</small>
        {keys && asks && <kbd>{up ? "→" : "←"}</kbd>}
      </button>
    );
  };
  const bar = guesses ? (
    <>
      {button(false)}
      {button(true)}
      {go}
    </>
  ) : calm && !on ? (
    <>
      <Purse {...{ chips, cash, keys }} onChoose={puts} />
      <button type="button" disabled={!bets || laid === 0} onClick={undo}>
        Undo
      </button>
      {go}
    </>
  ) : (
    <>
      {on && calm && <Take much={money(pot)} does={takes && !took ? take : undefined} />}
      {go}
    </>
  );
  return (
    <Frame
      {...{ dome, says, news, bar }}
      won={still && (right || (seen.won > 0 && pot === 0))}
      onOk={(one) => learn(one)}
    >
      <Plate side="right" name="Last one" text={`${than}`} />
      {step > 0 && still && !calm && (
        <Plate
          side="left"
          name={over ? "Together" : "So far"}
          text={`${sum(opened)}`}
          mood={over && (right || seen.gain < 0) ? (right ? "good" : "bad") : undefined}
        />
      )}
      {pot > 0 && (
        <p className="cod-dome-pot">
          {money(pot)}
          {seen.run > 0 && <span>{seen.run} right</span>}
        </p>
      )}
      {others.length > 0 && (
        <ul className="cod-dome-others">
          {seen.others.map((o) => {
            const friend = others.find((f) => f.seat === o.seat);
            const word = o.up === null ? "" : `: ${guessText(o.up, than)}`;
            return o.pot > 0 ? (
              <li key={o.seat} style={{ "--own": friend?.colour } as CSSProperties}>
                <b>{friend?.name ?? "Somebody"}</b> {`${dollars(Math.floor(o.pot))}${word}`}
              </li>
            ) : null;
          })}
        </ul>
      )}
    </Frame>
  );
}
