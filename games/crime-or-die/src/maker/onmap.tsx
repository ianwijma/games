/** What lies on the map of the map maker's page: the names of places, the buttons, how the map was made, and what there is to say. */
import type { ReactNode, RefObject } from "react";
import { floorOf } from "../map/floors";
import type { Settings } from "../map/settings";
import type { Label } from "../map/types";
import type { Score } from "../score/common";
import type { Busy, Info, Opened } from "./types";

/** Every name once. Where they are, and which of them fit, is up to every picture: see `loop.ts`. */
export function Names({
  labels,
  values,
  names,
}: {
  labels: Label[];
  values: Settings;
  names: RefObject<HTMLDivElement | null>;
}) {
  return (
    <div
      className="cod-names"
      ref={names}
      // Under the ground the stations have their own signs.
      hidden={values["show-names"] !== true || floorOf(values) < 0}
      aria-hidden="true"
    >
      {labels.map((l) => (
        <span key={`${l.text}${l.x}`} data-big={l.big || undefined}>
          {l.text}
          {l.sub && <small>{l.sub}</small>}
        </span>
      ))}
    </div>
  );
}

export function MapButtons({
  alone,
  below,
  planning,
  buildings,
  ready,
  free,
  onZoom,
  onAll,
  onStreet,
  onMetro,
  onTrip,
  onBuildings,
  onPlay,
}: {
  /** Not over a lobby: there you only look. */
  alone: boolean;
  /** They look below the ground. */
  below: boolean;
  /** They plan a trip. */
  planning: boolean;
  /** They look at the buildings one by one. */
  buildings: boolean;
  /** There is a map. */
  ready: boolean;
  /** And no other one is being made. */
  free: boolean;
  onZoom: (factor: number) => void;
  onAll: () => void;
  onStreet: () => void;
  onMetro: () => void;
  onTrip: () => void;
  onBuildings: () => void;
  onPlay: () => void;
}) {
  return (
    <div className="cod-zoom">
      <button
        type="button"
        className="cod-wide-only"
        aria-label="Zoom in"
        onClick={() => onZoom(0.55)}
      >
        +
      </button>
      <button
        type="button"
        className="cod-wide-only"
        aria-label="Zoom out"
        onClick={() => onZoom(1.8)}
      >
        −
      </button>
      <button type="button" onClick={onAll}>
        All
      </button>
      {alone && (
        <>
          <button type="button" onClick={onStreet}>
            Street
          </button>
          <button
            type="button"
            title="Look below the street, at the stations of the metro"
            aria-pressed={below}
            disabled={!ready}
            onClick={onMetro}
          >
            Metro
          </button>
          <button
            type="button"
            title="Plan a trip by foot, bus, tram, train and metro"
            aria-pressed={planning}
            disabled={!free}
            onClick={onTrip}
          >
            Trip
          </button>
          <button
            type="button"
            title="Look at every building up close, also from the inside"
            aria-pressed={buildings}
            disabled={!free}
            onClick={onBuildings}
          >
            Buildings
          </button>
          <button
            type="button"
            title="Walk around, steal a car and drive it"
            disabled={!free}
            onClick={onPlay}
          >
            Play
          </button>
        </>
      )}
    </div>
  );
}

/** What is being made, or what there is and how long that took. */
export function Status({
  level,
  levelTitle,
  busy,
  info,
  fps,
  score,
}: {
  level: Opened | null;
  levelTitle: string | null;
  busy: Busy | null;
  info: Info | null;
  fps: number;
  score: Score | null;
}) {
  return (
    <div className="cod-status">
      {level && (
        <p>
          <strong>{levelTitle}</strong>. It no longer follows the settings.
        </p>
      )}
      {busy ? (
        <>
          <span>{busy.text}</span>
          <progress value={busy.part} max={1} />
        </>
      ) : (
        info && (
          <span>
            {fps} fps · {info.buildings.toLocaleString("en")} buildings ·{" "}
            {level ? "opened" : "made"} in {(info.ms / 1000).toFixed(info.ms < 950 ? 2 : 1)} s ·{" "}
            {info.code}
            {score && ` · score ${score.total}`}
          </span>
        )
      )}
    </div>
  );
}

/** A word about what was done. That the map is another one than it was goes first, and stays until they have read it. */
export function Message({
  drift,
  message,
  onRead,
}: {
  drift: { was: string; now: string } | null;
  message: ReactNode;
  onRead: () => void;
}) {
  if (!drift && !message) return null;
  return (
    <div className="cod-message" role="status">
      {drift ? (
        <>
          <p>
            <strong>This map has changed since the link was made.</strong> The generator now makes
            another map from the same settings: {drift.was} became {drift.now}.
          </p>
          <button type="button" onClick={onRead}>
            OK
          </button>
        </>
      ) : (
        message
      )}
    </div>
  );
}
