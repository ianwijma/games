/** Stay on, on the screen: once more, or take it? The rules are in `casino/wheelstay.ts`. */
import { type CSSProperties, useEffect, useImperativeHandle } from "react";
import { AGAIN, FIELD, GO, LATE, UNDO } from "../../casino/board";
import type { View } from "../../casino/gameview";
import { TAKE, WEDGES } from "../../casino/wheel";
import { redsOf } from "../../casino/wheelstay";
import type { StayView } from "../../casino/wheelstayview";
import { type CasinoProps, dollars } from "../casinoparts";
import { useKnows } from "../dice/Hint";
import { useWent } from "../dice/hooks";
import { money } from "../dice/words";
import { chipKey, Go, isGo, Plate, Purse, Take } from "../dome/Frame";
import { Frame, useFriends, useReason } from "./Frame";
import { timesShort } from "./look";
import { NEWS, newsNow } from "./news";
import { useWheel } from "./useWheel";
import { stayText } from "./words";

export function Stay(props: CasinoProps & { table: StayView & View }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const wheel = useWheel(table, { throwDice: props.throwDice, below: ".cod-bigwheel-low" });
  const { seen, still, play, hud } = wheel;
  const { phase, chips, most, again, pot, laid, put, last, wedges } = seen;
  const { nameAt, colourAt } = useFriends(seen, mates);
  const alone = seen.mates.length === 0;

  // --- What they can do ---
  const asks = phase === "bet" || (phase === "choose" && pot > 0);
  const [readied, setReadied] = useWent(asks && !seen.ready);
  const ready = asks && (seen.ready || readied);
  const bets = still && phase === "bet" && !ready;
  const chooses = still && phase === "choose" && pot > 0 && !ready;
  const [took, setTook] = useWent(chooses);
  const swings = still && seen.swings && !took;
  useEffect(() => {
    if (play) play.may = swings;
  }, [play, swings]);
  const [reason, setReason] = useReason(hud?.soft ?? 0);
  const { knows, learn } = useKnows("crime-or-die:wheel", NEWS);
  const news = still && !took ? newsNow(knows, seen, swings) : null;

  /** There is only one place for it, so a tap on a chip puts it down. */
  const puts = (n: number) => {
    if (!bets) return;
    const much = chips[n] ?? 1;
    if (much > cash) return setReason("Not enough cash");
    if (laid + much > most) return setReason(`${dollars(most)} is the most`);
    setReason(null);
    if (bet(FIELD, much)) learn("bet");
  };
  const undoes = still && phase === "bet" && laid > 0;
  const undo = () => {
    if (undoes) bet(UNDO, 0);
  };
  const take = () => {
    if (!chooses || took) return;
    bet(TAKE, 0);
    setTook(true);
    learn("choose");
  };
  const late = still && seen.late;
  const goes = (): { does?: () => void; text: string; small?: string } => {
    if (late) return { does: () => bet(LATE, 0), text: "Grab it", small: `${dollars(late)} back` };
    if (swings) {
      const [text, small] = phase === "choose" ? ["Stay on", "swing it"] : ["Swing", "or swipe"];
      return { does: () => play?.swing(null), text, small };
    }
    if (still && phase === "told") return { does: () => bet(GO, 0), text: "Next" };
    if (phase === "choose" && pot > 0) {
      const does = () => {
        bet(GO, 0);
        setReadied(true);
        learn("choose");
      };
      return { ...(chooses && !took && !alone && { does }), text: "Stay on" };
    }
    if (!bets) return { text: "Swing" };
    if (laid === 0 && again > 0 && again <= cash) {
      const does = () => {
        bet(AGAIN, again);
        learn("bet");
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
    return { does, text: laid > 0 ? "Ready" : "Skip" };
  };
  const go = goes();
  const rides = pot > 0 && phase !== "bet";
  useImperativeHandle(handle, () => (code: string) => {
    const number = chipKey(code);
    if (number !== null && bets) puts(number);
    else if (code === "Backspace") rides ? take() : undo();
    else if (isGo(code)) go.does?.();
    else return false;
    return true;
  });

  const reds = redsOf(wedges);
  const now = stayText(seen, { nameAt, ready, turns: hud?.turns ?? false });
  const says = bets || swings ? (reason ?? now) : now;
  const lost = phase === "told" && seen.gain < 0;
  return (
    <Frame
      {...{ wheel, says, news }}
      won={still && ((phase === "choose" && pot > 0) || seen.won > 0)}
      onOk={(one) => learn(one)}
      onSwung={() => learn("swing", ...(seen.run > 0 ? (["choose"] as const) : []))}
      bar={
        rides ? (
          <>
            <Take much={money(pot)} does={chooses && !took ? take : undefined} />
            <Go {...go} keys={keys} />
          </>
        ) : (
          <>
            <Purse {...{ chips, cash, keys }} onChoose={puts} />
            <button type="button" disabled={!undoes} onClick={undo}>
              Undo
            </button>
            <Go {...go} keys={keys} />
          </>
        )
      }
    >
      <Plate
        side="left"
        name="Red"
        text={`${reds}`}
        small={`of ${WEDGES}`}
        mood={still && lost ? "bad" : undefined}
      />
      {still && last && last.times > 0 && phase === "choose" && (
        <Plate side="right" name="It grew" text={timesShort(last.times)} mood="good" />
      )}
      {pot > 0 && (
        <p className="cod-bigwheel-pot">
          {money(pot)}
          {rides && <span>{sumOf(pot, put)}</span>}
        </p>
      )}
      {seen.others.some((o) => o.pot > 0) && (
        <ul className="cod-dome-others">
          {seen.others.map((o) =>
            o.pot > 0 ? (
              <li key={o.seat} style={{ "--own": colourAt(o.seat) } as CSSProperties}>
                <b>{nameAt(o.seat)}</b> {dollars(Math.floor(o.pot))}
              </li>
            ) : null,
          )}
        </ul>
      )}
    </Frame>
  );
}
/** How much more it is than what they put in, or less. */
const sumOf = (pot: number, put: number): string => {
  const more = pot - put;
  return Math.abs(more) < 0.005 ? "on it" : more > 0 ? `+${money(more)}` : `-${money(-more)}`;
};
