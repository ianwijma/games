/**
 * A boat race on the screen: who is in, three, two, one, and one line with their place, their lap and the time. At the end what
 * it paid. The rules are in `play/races.ts`.
 */
import type { PlayerId } from "@games/game";
import { useEffect, useRef } from "react";
import { useBeat } from "../designer/beat";
import type { Medal, RaceSight } from "../play/races";
import { mixer } from "../sound/mixer";
import type { RoomPage } from "./page";
import "./race.css";
import { dollars } from "../designer/dollars";

/** 1 minute and 4.2 seconds is "1:04.2". */
export function timeText(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const [m, rest] = [Math.floor(tenths / 600), tenths % 600];
  const s = (rest / 10).toFixed(1);
  return m > 0 ? `${m}:${s.padStart(4, "0")}` : s;
}
const NTH = ["", "st", "nd", "rd"];
export const placeText = (n: number): string => `${n}${NTH[n] ?? "th"}`;
const MEDALS: Record<Exclude<Medal, "none">, string> = {
  ...{ bronze: "Bronze", silver: "Silver", gold: "Gold" },
};
/** The time they are after: the next medal that they do not have yet in this lap. */
function goalOf({ medals: [gold, silver, bronze], time }: RaceSight): string {
  if (time <= gold) return `Gold: ${timeText(gold)}`;
  if (time <= silver) return `Silver: ${timeText(silver)}`;
  return time <= bronze ? `Bronze: ${timeText(bronze)}` : "No medal any more";
}

/** Three, two, one, and a second long that they can go. */
function Count({ race }: { race: RaceSight }) {
  const left = race.phase === "counts" ? Math.ceil(race.time) : 0;
  const goes = race.phase === "on" && race.time < 1.1;
  const says = left > 0 && left <= 3 ? String(left) : goes ? "Go!" : null;
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (says === last.current) return;
    last.current = says;
    if (says) mixer.play(says === "Go!" ? "whistle" : "ping");
  }, [says]);
  if (!says) return null;
  return (
    <p className="cod-race-count" key={says} data-go={says === "Go!" || undefined}>
      {says}
    </p>
  );
}

/** How it went, for their ears. */
function Ends({ end }: { end: NonNullable<RaceSight["end"]> }) {
  const { pay, place, medal } = end;
  const best = medal === "gold" || (medal === "none" && place === 1 && pay > 0);
  useEffect(() => {
    mixer.play(best ? "win" : pay > 0 ? "pays" : "no");
  }, [best, pay]);
  return null;
}

export function RaceLine({ page, name }: { page: RoomPage; name: (id: PlayerId) => string }) {
  useBeat(100);
  const race = page.world?.race ?? null;
  if (!race) return null;
  const { phase, mine, time, laps, lap, place, of, kind, end, best } = race;
  if (phase === "asks") {
    const left = `${Math.ceil(time)} s`;
    return (
      <section className="cod-job" data-kind="race" aria-label="Boat race">
        <p role="status">
          <strong>{mine ? "Boat race" : `${name(race.by)} starts a boat race`}</strong>
          <span>
            {mine ? `${of} in. Starts in ${left}` : `${left} to sail into the ring at the buoys`}
          </span>
        </p>
      </section>
    );
  }
  if (!mine) return null;
  const alone = kind === "clock";
  return (
    <>
      <Count race={race} />
      {end && <Ends end={end} />}
      <section
        className="cod-job"
        data-kind="race"
        data-end={end ? "yes" : undefined}
        aria-label="Boat race"
      >
        {end ? (
          <p role="status">
            <strong>
              {alone
                ? end.medal === "none"
                  ? "No medal"
                  : MEDALS[end.medal]
                : `${placeText(end.place)} of ${of}`}
              {end.pay > 0 && `, ${dollars(end.pay)}`}
            </strong>
            <span>
              {timeText(end.time)}
              {end.record && ", your best lap"}
            </span>
          </p>
        ) : (
          <p>
            <strong>{alone ? timeText(phase === "on" ? time : 0) : placeText(place)}</strong>
            <span>
              {alone
                ? `${goalOf(race)}${best > 0 ? `, your best ${timeText(best)}` : ""}`
                : `of ${of}. Lap ${lap} of ${laps}, ${timeText(phase === "on" ? time : 0)}`}
            </span>
          </p>
        )}
      </section>
    </>
  );
}
