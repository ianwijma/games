"use client";
import { big, SoloGoals, SoloNext, SoloShelf, SoloWon } from "@games/react/solo";
import { useEffect, useRef } from "react";
import { bestOf } from "./game";
import { GOALS, textOf } from "./goals";
import { pictures, SIZE } from "./pictures";
import type { Hud, Play } from "./play";
import { KINDS, listOf, nameOf, PRIZES, type Prize, type What } from "./prizes";

const heads = (n: number) => `${big(n)} ${n === 1 ? "head" : "heads"}`;
const togo = (n: number) => `${heads(n)} to go`;
/** On such a screen it stands beside the machine and not over it. The same as in the stylesheet. */
const BESIDE = "(min-width: 900px), (orientation: landscape) and (max-height: 560px)";

/** Before a round and after it: how it went, what to go for, and the button to go again. */
export function Panel({
  play,
  hud,
  switches = false,
  onHeight,
}: {
  play: Pick<Play, "play" | "choose" | "giveAll">;
  hud: Hud;
  switches?: boolean;
  /** How much of the picture it covers, so the machine can stand above it. */
  onHeight?: (height: number) => void;
}) {
  const { news, game, day, now } = hud;
  const paper = useRef<HTMLElement>(null);
  const go = useRef<HTMLButtonElement>(null);
  // Space and Enter go again, and somebody who hears the page is told where they are.
  useEffect(() => {
    // No ring around it: nobody went there with a key. (TypeScript does not know that option yet.)
    const quietly: FocusOptions & { focusVisible: boolean } = {
      ...{ preventScroll: true, focusVisible: false },
    };
    go.current?.focus(quietly);
  }, []);
  useEffect(() => {
    const el = paper.current;
    if (!el || !onHeight) return;
    const beside = window.matchMedia?.(BESIDE);
    const tells = () => onHeight(beside?.matches ? 0 : el.offsetHeight + 12);
    tells();
    const watch = new ResizeObserver(tells);
    watch.observe(el);
    window.addEventListener("resize", tells);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", tells);
      onHeight(0);
    };
  }, [onHeight]);
  const todays = bestOf(game, now);
  const onToday = news !== null && day !== null;
  const { hammer, hat, machine } = game.own;
  return (
    <section
      ref={paper}
      className="paper solo-panel"
      aria-label={news ? "How it went" : "Bonk a Cop"}
    >
      {news ? <Result hud={hud} /> : <h1>Bonk a Cop</h1>}
      <SoloWon<Prize>
        prizes={news?.prizes ?? []}
        what={(p) => p.what}
        take="Take it"
        onTake={(p) => play.choose(p.what, p.id)}
      />
      <SoloGoals
        list={GOALS}
        done={game.done}
        did={news?.goals ?? []}
        tally={news?.tally ?? null}
        textOf={textOf}
        gives={(n) => `+${heads(n)}`}
      />
      <SoloNext<Prize> list={PRIZES} much={game.bonks} what={(p) => p.what} togo={togo} />
      <div className="solo-go">
        <button
          ref={go}
          type="button"
          className="btn primary"
          onClick={() => play.play(onToday ? "today" : "own")}
        >
          {news ? "Again" : "Play"}
        </button>
        {onToday ? (
          <button type="button" className="btn" onClick={() => play.play("own")}>
            Another round
            <small>Different every time</small>
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => play.play("today")}>
            Round of today
            <small>{todays > 0 ? `Best ${big(todays)}` : "The same for everybody"}</small>
          </button>
        )}
      </div>
      <SoloShelf<Prize>
        title="Your shelf"
        label={
          <>
            <b>{nameOf("hammer", hammer)}</b>
            {hat !== "cap" && ` and ${nameOf("hat", hat).toLowerCase()}`}
          </>
        }
        parts={KINDS.map(({ id, name }) => ({
          ...{ id, name, list: listOf(id), own: { hammer, hat, machine }[id] },
          wide: id === "machine",
        }))}
        much={game.bonks}
        counts={`${heads(game.bonks)} so far`}
        togo={(n) => `In ${heads(n)}`}
        pictures={(part) => pictures(part as What)}
        size={SIZE}
        onChoose={(part, id) => play.choose(part as What, id)}
        all={switches ? { on: hud.all, set: play.giveAll } : undefined}
      />
    </section>
  );
}

function Result({ hud }: { hud: Hud }) {
  const { news, game, day } = hud;
  if (!news) return null;
  const { tally, record } = news;
  const best = bestOf(game, day);
  return (
    <div className="solo-result" role="status">
      <h1>
        {big(tally.points)} <span>points</span>
      </h1>
      <p>
        {record ? (
          <mark>Your best ever!</mark>
        ) : (
          // After the first round that would be the same number twice.
          best > tally.points && `Best ${big(best)}`
        )}
      </p>
      <p className="solo-soft">
        {heads(tally.bonks)} in {tally.seconds} seconds
        {tally.lasts > 0 && `, ${tally.lasts} of them for 100`}
      </p>
    </div>
  );
}
