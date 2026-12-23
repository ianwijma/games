/**
 * Where the real world comes from. Free servers of the OpenStreetMap community, good enough to try
 * things out by hand. They ask apps to bring their own server: then only the addresses here change.
 */
import { type Place, question, type Sketch, sketchOf } from "../sketch/index";
import { LAND_CREDIT, landOf } from "./earth";

const SEARCH = "https://nominatim.openstreetmap.org/search";
export const tileUrl = (z: number, x: number, y: number): string =>
  `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
/** Tried one after the other. */
const DATA = [
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];

export interface Found {
  name: string;
  detail: string;
  /** Such as "city", "island" or "peak". */
  kind: string;
  lat: number;
  lon: number;
  /** How big it is, and the middle of all of it. For a city the spot itself is its centre. */
  km: number;
  middle: [number, number];
}

const searched = new Map<string, Found[]>();
let lastSearch = 0;

/** Only on a press of the button: searching while someone types is against the rules there. */
export async function search(text: string): Promise<Found[]> {
  const wanted = text.trim().toLowerCase();
  const known = searched.get(wanted);
  if (known) return known;
  // At most one question a second.
  const wait = lastSearch + 1100 - Date.now();
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  lastSearch = Date.now();
  const query = new URLSearchParams({ q: text.trim(), format: "jsonv2", limit: "6" });
  const answer = await fetch(`${SEARCH}?${query}`);
  if (!answer.ok) throw new Error(`The search does not answer (${answer.status}).`);
  const rows = (await answer.json()) as {
    name?: string;
    display_name: string;
    addresstype?: string;
    lat: string;
    lon: string;
    /** South, north, west, east. */
    boundingbox?: string[];
  }[];
  const found = rows.map((r) => {
    const [south = 0, north = 0, west = 0, east = 0] = (r.boundingbox ?? []).map(Number);
    const [lat, lon] = [Number(r.lat), Number(r.lon)];
    const high = (north - south) * 111.32;
    const wide = (east - west) * 111.32 * Math.cos((lat * Math.PI) / 180);
    return {
      name: r.name || (r.display_name.split(",")[0] as string),
      detail: r.display_name,
      kind: r.addresstype ?? "",
      lat,
      lon,
      km: Math.max(high, wide),
      middle: [(south + north) / 2, (west + east) / 2] as [number, number],
    };
  });
  searched.set(wanted, found);
  return found;
}

/** The last few answers, so another stretch of the same place asks nobody. */
const answers = new Map<string, unknown>();

export async function fetchSketch(place: Place, stop: AbortSignal): Promise<Sketch> {
  // All at once: three different servers.
  const [answer, land] = await Promise.all([fetchMap(place, stop), landOf(place, stop)]);
  const sketch = sketchOf(place, answer, land);
  return { ...sketch, credit: `${sketch.credit} · ${LAND_CREDIT}` };
}

async function fetchMap(place: Place, stop: AbortSignal): Promise<unknown> {
  const ask = question(place);
  let answer = answers.get(ask);
  let why = "";
  // They are often full for a moment, so each gets a second chance after a few seconds.
  for (const [turn, server] of answer ? [] : [...DATA, ...DATA].entries()) {
    try {
      if (turn >= DATA.length) await new Promise((done) => setTimeout(done, 3000 * turn));
      stop.throwIfAborted();
      const got = await fetch(server, {
        method: "POST",
        body: new URLSearchParams({ data: ask }),
        signal: AbortSignal.any([stop, AbortSignal.timeout(45_000)]),
      });
      if (!got.ok) {
        why = got.status === 429 || got.status >= 500 ? "it is too busy" : `error ${got.status}`;
        continue;
      }
      const data = (await got.json()) as { elements?: unknown[]; remark?: string };
      // It answers "fine" with half the data when it ran out of time.
      if (!data.elements || data.remark?.includes("error")) {
        why = "the area is too big for it";
        continue;
      }
      answer = data;
      break;
    } catch (error) {
      if (stop.aborted) throw error;
      why = "it does not answer";
    }
  }
  if (!answer)
    throw new Error(`The free map server can't help now: ${why}. Try again in a minute.`);
  answers.set(ask, answer);
  if (answers.size > 4) answers.delete(answers.keys().next().value as string);
  return answer;
}
