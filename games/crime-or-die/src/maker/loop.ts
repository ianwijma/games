/**
 * What the map maker's page does in every picture: draw the map, and then what follows the camera or the clock. It runs outside React, so it
 * reads the newest values from refs. `studio.tsx` starts it, once for each canvas.
 */
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { CityView, Stats } from "../draw/index";
import { floorOf, type Storeys } from "../map/floors";
import type { Settings } from "../map/settings";
import { Icons } from "./icons";
import type { Tour } from "./scores";
import { FLIGHT_MS, flight, type SpeedResult, score } from "./speed";
import { spotText } from "./spot";
import type { Trip } from "./trip";
import type { TestFlight } from "./types";

type Sets<T> = Dispatch<SetStateAction<T>>;

export interface Loop {
  /** The newest settings. Their clock goes on in here. */
  latest: RefObject<Settings>;
  test: RefObject<TestFlight | null>;
  tour: RefObject<Tour | null>;
  trip: RefObject<Trip | null>;
  /** The field that says where they look. */
  spot: RefObject<HTMLInputElement | null>;
  /** Where the icons are drawn. */
  signs: RefObject<HTMLCanvasElement | null>;
  /** All names of places. */
  names: RefObject<HTMLDivElement | null>;
  setResult: Sets<SpeedResult | "running" | null>;
  setStoreys: Sets<Storeys[]>;
  setFps: Sets<number>;
  setStats: Sets<Stats>;
  setValues: Sets<Settings>;
}

/** Puts every name where its place is, and leaves out those that do not fit. */
function placeNames(v: CityView, list: HTMLCollection) {
  const h = v.camera.height;
  const taken: [number, number, number][] = [];
  for (let i = 0; i < list.length; i++) {
    const span = list[i] as HTMLElement;
    const label = v.labels[i];
    let shown = label !== undefined && (label.big ? h > 1500 : h > 900 && h < 16_000);
    if (label && shown) {
      const [x, y] = v.toScreen(label.x, label.y);
      // A name that would lie over another one stays away until you zoom in.
      const half = label.text.length * (label.big ? 5.5 : 4);
      shown = !taken.some(([tx, ty, th]) => Math.abs(tx - x) < th + half && Math.abs(ty - y) < 30);
      if (shown) {
        taken.push([x, y, half]);
        span.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      }
    }
    span.style.visibility = shown ? "visible" : "hidden";
  }
}

/** Starts to draw. Gives how to stop. */
export function startLoop(v: CityView, on: Loop): () => void {
  const { latest, test } = on;
  const icons = new Icons();
  let frame = 0;
  let last = performance.now();
  let since = last;
  let looked = 0;
  let count = 0;
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const t = test.current;
    if (t) {
      if (t.start === 0) t.start = now;
      else t.frames.push(now - last);
      const at = (now - t.start) / FLIGHT_MS;
      if (at >= 1) {
        test.current = null;
        v.camera = t.back;
        on.setResult(score(t.frames));
      } else v.camera = flight(at, t.all, t.street);
    }
    last = now;
    v.look = latest.current;
    v.draw(now);
    count++;
    // Follows the camera, except while someone types in it.
    const field = on.spot.current;
    if (field && document.activeElement !== field) {
      const text = spotText(v.camera);
      if (field.value !== text) field.value = text;
    }
    if (now - looked > 200) {
      looked = now;
      const next = v.storeys();
      on.setStoreys((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    }
    if (now - since > 500) {
      on.setFps(Math.round((count * 1000) / (now - since)));
      on.setStats(v.stats);
      // The clock goes on, and the slider goes with it.
      const hour = v.sky.readHour();
      if (hour !== latest.current["time-of-day"]) {
        latest.current = { ...latest.current, "time-of-day": hour };
        on.setValues((s) => ({ ...s, "time-of-day": hour }));
      }
      since = now;
      count = 0;
    }
    if (on.signs.current) {
      const now = latest.current;
      // Those icons stand for places on the street.
      const places = now["show-places"] !== false && floorOf(now) >= 0;
      const lines = now["show-transit"] === true;
      icons.draw(on.signs.current, v, {
        places,
        lines,
        signs: now["show-names"] !== false,
        tour: on.tour.current,
        trip: on.trip.current,
      });
    }
    const list = on.names.current?.children;
    if (list) placeNames(v, list);
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}
