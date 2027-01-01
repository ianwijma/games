/** What both ways to play at the money wheel have in common on the screen: the picture, the line below it and the buttons. */
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { CasinoProps } from "../casinoparts";
import { Clock } from "../casinoparts";
import { Hint } from "../dice/Hint";
import { hexOf } from "../dice/hooks";
import { Party } from "../party";
import { gained } from "../winwords";
import { type News, newsText, placeOf } from "./news";
import type { Table, WheelNow } from "./useWheel";
import "../cardtable.css";
import "../roulette/table.css";
import "../dice/table.css";
import "../dome/table.css";
import "./table.css";

/** Milliseconds that a reason stays there why something did not go. */
const SAYS = 2200;

/** The others at this wheel, by their seat. */
export function useFriends(table: Table, mates: CasinoProps["mates"]) {
  const others = table.mates.flatMap(([seat, id]) => {
    const mate = mates.find((m) => m.id === id);
    return mate ? [{ seat, name: mate.name, colour: hexOf(mate.colour) }] : [];
  });
  return {
    others,
    nameAt: (seat: number) => others.find((o) => o.seat === seat)?.name ?? "Somebody",
    colourAt: (seat: number) => others.find((o) => o.seat === seat)?.colour ?? "#c4b8d4",
  };
}
/** Why something did not go, for a moment. `soft`: so many swipes were too soft to be a swing. */
export function useReason(soft: number) {
  const [reason, setReason] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!reason) return;
    const timer = setTimeout(() => setReason(null), SAYS);
    return () => clearTimeout(timer);
  }, [reason]);
  useEffect(() => {
    if (soft > 0) setReason({ text: "Too soft. Swing it harder!" });
  }, [soft]);
  const says = (text: string | null) => setReason(text ? { text } : null);
  return [reason?.text ?? null, says] as const;
}

export function Frame({
  wheel,
  says,
  won,
  news,
  bar,
  onOk,
  onSwung,
  children,
}: {
  wheel: Pick<WheelNow, "box" | "hud" | "seen" | "still" | "failed">;
  says: string;
  won: boolean;
  news: News | null;
  /** The buttons below it. */
  bar: ReactNode;
  onOk(news: News): void;
  /** They swung it, with their thumb or with the button. */
  onSwung(): void;
  /** What stands over the picture. */
  children: ReactNode;
}) {
  const { box, hud, seen, still, failed } = wheel;
  // Whoever did it with their thumb knows it too.
  const swung = useRef(onSwung);
  swung.current = onSwung;
  const turns = hud?.turns ?? false;
  useEffect(() => {
    if (turns) swung.current();
  }, [turns]);
  const text = failed ? "This wheel needs a newer browser" : hud ? says : "One moment";
  return (
    <div className="cod-cardgame cod-bettable cod-bigwheel" data-way={seen.way} data-stage="table">
      <div className="cod-table">
        <div className="cod-table-view" ref={box} />
        {children}
        {news && still && !hud?.held && <NewsHint {...{ news, seen, box, onOk }} />}
      </div>
      <Clock left={still ? seen.left : null} of={seen.of} />
      <p className="cod-casino-says" role="status" data-won={won || undefined}>
        {text}
      </p>
      <div className="cod-bettable-bar">{bar}</div>
      <Party table={seen} says={gained} />
    </div>
  );
}

/** The one thing that is new now, beside what it is about. */
function NewsHint({
  news,
  seen,
  box,
  onOk,
}: {
  news: News;
  seen: Table;
  box: WheelNow["box"];
  onOk(news: News): void;
}) {
  const [wide, high] = [box.current?.clientWidth ?? 366, box.current?.clientHeight ?? 282];
  const low =
    box.current?.parentElement?.querySelector<HTMLElement>(".cod-bigwheel-low")?.offsetHeight ?? 0;
  const y = { bar: high, wheel: high * 0.56, low: high - low }[placeOf(news)];
  const at = { x: wide / 2, y };
  const [first, rest] = newsText(news, seen);
  return (
    <Hint
      {...{ news, wide, at, gap: 8 }}
      // They can also just go on.
      {...(news === "choose" && { onOk: () => onOk(news) })}
    >
      <b>{first}</b> {rest}
    </Hint>
  );
}
