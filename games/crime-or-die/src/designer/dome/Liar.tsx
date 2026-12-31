/** Liar on the screen, against the crooks of a back room. The rules are in `casino/domeliar.ts`. */
import { atLeast, TOP } from "@games/tumble/sicbo";
import { type CSSProperties, useEffect, useImperativeHandle, useState } from "react";
import { BELIEVE, DOUBT, IN, OUT, sum, timed } from "../../casino/dome";
import { HEARTS, sayOf } from "../../casino/domeliar";
import type { LiarView } from "../../casino/domeliarview";
import type { View } from "../../casino/gameview";
import { type CasinoProps, dollars } from "../casinoparts";
import { useKnows } from "../dice/Hint";
import { hexOf, useWent } from "../dice/hooks";
import { Face } from "./Face";
import { chipKey, Frame, Go, isGo, Plate, Purse } from "./Frame";
import { NEWS, newsNow } from "./news";
import { useDome } from "./useDome";
import { crookAt, liarText, lies, luckOf } from "./words";

/** A crook has no colour of a friend. */
const CROOK = "#c4b8d4";

export function Liar(props: CasinoProps & { table: LiarView & View }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const dome = useDome(table, bet);
  const { seen, still, play, hud } = dome;
  const { phase, turn, judge, seat, stake, bar, said, out, chips, mine, chairs, ready } = seen;
  const others = seen.mates.flatMap(([at, id]) => {
    const mate = mates.find((m) => m.id === id);
    return mate ? [{ seat: at, name: mate.name, colour: hexOf(mate.colour) }] : [];
  });
  const nameAt = (at: number) => others.find((o) => o.seat === at)?.name ?? "Somebody";
  const { knows, learn } = useKnows("crime-or-die:dome", NEWS);

  // --- What they can do ---
  const [choice, setChoice] = useState(0);
  const chip = stake > 0 ? stake : (chips[choice] ?? 1);
  const [joined, setJoined] = useWent(phase === "bet" && !ready.includes(seat));
  const isIn = phase === "bet" && (ready.includes(seat) || joined);
  const shakes = still && (hud?.shakes ?? false);
  const lifts = still && (hud?.lifts ?? false);
  const looked = hud?.looked ?? false;
  const says = still && phase === "look" && looked && mine !== null;
  const judges = still && phase === "judge" && judge === seat;
  const [said_, setSaid] = useWent(says);
  const [judged, setJudged] = useWent(judges);
  /** Which die they show: the highest, until they choose another one. */
  const best = mine ? mine.indexOf(Math.max(...mine)) : 0;
  const [shows, setShows] = useState<{ n: number; k: number } | null>(null);
  const shown = shows?.n === seen.n ? shows.k : best;
  const news = still ? newsNow(knows, seen, { shakes, lifts, looked }) : null;

  const join = () => {
    if (!still || phase !== "bet" || isIn || !bet(IN, chip)) return;
    setJoined(true);
    learn("stake");
  };
  const say = (many: number) => {
    if (!says || said_) return;
    bet(timed(sayOf(many, shown), seen), 0);
    setSaid(true);
    learn("say");
  };
  const judging = (what: number) => {
    if (!judges || judged) return;
    bet(timed(what, seen), 0);
    setJudged(true);
    learn("judge");
  };
  /** Leave what lies outside, or shake all of them. */
  const shake = (keep: boolean) => {
    if (!play || !shakes) return;
    play.leave = keep;
    play.itself();
    play.leave = false;
    learn("shake");
  };
  const lift = () => {
    play?.itself();
    learn(phase === "look" ? "look" : "lift");
  };
  useEffect(() => {
    if (hud?.holds) learn(phase === "shake" ? "shake" : phase === "look" ? "look" : "lift");
  }, [hud?.holds, phase, learn]);
  const goes = (): { does?: () => void; text: string; small?: string } => {
    if (phase === "bet") {
      const can = still && !isIn && chip <= cash;
      const small = chip > cash ? "Not enough cash" : `for ${dollars(chip)}`;
      return { ...(can && { does: join }), text: isIn ? "You are in" : "Play", small };
    }
    if (phase === "shake") {
      const small = out !== null && shakes ? "all three" : undefined;
      return {
        ...{ text: "Shake", ...(small && { small }) },
        ...(shakes && { does: () => shake(false) }),
      };
    }
    return {
      ...(lifts && { does: lift }),
      text: phase === "look" && turn === seat ? "Look" : "Lift",
    };
  };
  const go = <Go {...goes()} keys={keys} />;
  useImperativeHandle(handle, () => (code: string) => {
    const number = chipKey(code);
    if (number !== null && says && out === null && number < 3) setShows({ n: seen.n, k: number });
    else if (number !== null && phase === "bet" && stake === 0) setChoice(number);
    else if (judges && code === "ArrowLeft" && (said?.many ?? TOP) < TOP) judging(BELIEVE);
    else if (judges && code === "ArrowRight") judging(DOUBT);
    else if (code === "Backspace" && phase === "shake" && out !== null) shake(true);
    else if (isGo(code)) goes().does?.();
    else return false;
    return true;
  });

  const buttons = () => {
    if (phase === "bet") {
      return (
        <>
          {isIn ? (
            <button type="button" className="cod-dome-move" onClick={() => bet(OUT, 0)}>
              Not yet
            </button>
          ) : stake === 0 ? (
            <Purse {...{ chips, choice, cash, keys }} onChoose={setChoice} />
          ) : null}
          {go}
        </>
      );
    }
    if (says && mine) {
      return out === null ? (
        <fieldset className="cod-dome-shows" aria-label="Which die do you show?">
          <span>You show</span>
          {mine.map((eyes, k) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: two of them can be the same.
              key={k}
              type="button"
              aria-label={`Show the ${eyes}`}
              aria-pressed={k === shown}
              onClick={() => setShows({ n: seen.n, k })}
            >
              <Face eyes={eyes} />
            </button>
          ))}
        </fieldset>
      ) : (
        <Go text="Say it" small="with the numbers above" keys={false} />
      );
    }
    if (phase === "judge" && judge === seat) {
      const many = said?.many ?? TOP;
      return (
        <>
          <button
            type="button"
            className="cod-dome-guess"
            disabled={!judges || judged || many >= TOP}
            onClick={() => judging(BELIEVE)}
          >
            I believe it
            <small>{many >= TOP ? "nothing beats 18" : `then I beat ${many}`}</small>
          </button>
          <button
            type="button"
            className="cod-casino-go"
            disabled={!judges || judged}
            onClick={() => judging(DOUBT)}
          >
            Liar!
            <small>open it</small>
          </button>
        </>
      );
    }
    if (phase === "shake" && shakes && out !== null) {
      return (
        <>
          <button type="button" className="cod-dome-guess" onClick={() => shake(true)}>
            <span>
              Leave the <Face eyes={out} />
            </span>
            <small>{`${bar + 1}+ comes ${Math.round(atLeast(bar + 1, [out]) * 100)}%`}</small>
          </button>
          <Go
            {...goes()}
            small={`${bar + 1}+ comes ${Math.round(atLeast(bar + 1, []) * 100)}%`}
            keys={false}
          />
        </>
      );
    }
    return go;
  };
  const over = phase === "told" && seen.verdict !== null;
  const line = liarText(seen, { nameAt, ready: isIn, looked });
  const there = lies(seen);
  return (
    <Frame
      {...{ dome, news, bar: buttons() }}
      says={line.slice(0, 1).toUpperCase() + line.slice(1)}
      won={still && (seen.winner === seat || (over && seen.verdict?.loser !== seat && seen.plays))}
      onOk={(one) => learn(one)}
    >
      {chairs.length > 0 && (
        <ol className="cod-dome-top" aria-label="Who plays">
          {chairs.map((c) => {
            const own = c.seat === seat;
            const name = own ? "You" : (crookAt(seen, c.seat) ?? nameAt(c.seat));
            const acts = phase === "judge" ? c.seat === judge : c.seat === (judge ?? turn);
            return (
              <li
                key={c.seat}
                data-acts={(acts && phase !== "bet" && phase !== "told") || undefined}
                data-out={c.hearts === 0 || undefined}
                data-won={seen.winner === c.seat || undefined}
                style={
                  {
                    "--own": others.find((o) => o.seat === c.seat)?.colour ?? CROOK,
                  } as CSSProperties
                }
              >
                <b>{name}</b>
                <span role="img" aria-label={`${c.hearts} of ${HEARTS} hearts`}>
                  {Array.from({ length: HEARTS }, (_, k) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: a heart is its place.
                    <Heart key={k} on={k < c.hearts} />
                  ))}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {seen.pot > 0 && phase !== "bet" && !says && (
        <p className="cod-dome-pot">
          {dollars(seen.pot)}
          <span>to win</span>
        </p>
      )}
      {there.length > 0 && still && !says && (phase === "open" || phase === "told") && (
        <Plate
          side="left"
          name={over ? "Together" : "So far"}
          text={`${sum(there)}`}
          mood={over ? (seen.verdict?.lie ? "bad" : "good") : undefined}
        />
      )}
      {said && still && ["judge", "open", "told"].includes(phase) && (
        <Plate
          side="right"
          name={said.seat === seat ? "You said" : "Says"}
          text={`${said.many}+`}
          small={phase === "judge" ? `by luck ${luckOf(seen)}` : undefined}
        />
      )}
      {says && mine && (
        <fieldset className="cod-dome-low cod-dome-says" aria-label="At least so much">
          {Array.from({ length: TOP - bar }, (_, k) => bar + 1 + k).map((many) => (
            <button
              key={many}
              type="button"
              data-true={many <= sum(mine) || undefined}
              disabled={said_}
              aria-label={`${many} or more, ${many <= sum(mine) ? "true" : "a lie"}`}
              onClick={() => say(many)}
            >
              {many}+
            </button>
          ))}
        </fieldset>
      )}
    </Frame>
  );
}

const Heart = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 7 6" aria-hidden="true" data-on={on || undefined} shapeRendering="crispEdges">
    <path d="M1 0h2v1h1V0h2v1h1v2H6v1H5v1H4v1H3V5H2V4H1V3H0V1h1z" />
  </svg>
);
