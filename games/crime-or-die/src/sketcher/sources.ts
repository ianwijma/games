/**
 * Where the real world comes from. Free servers of the OpenStreetMap community, good enough to try
 * things out by hand. They ask apps to bring their own server: then only the addresses here change.
 */
import { type Place, question, type Sketch, sketchOf } from "../sketch/index";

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
  lat: number;
  lon: number;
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
    lat: string;
    lon: string;
  }[];
  const found = rows.map((r) => ({
    name: r.name || (r.display_name.split(",")[0] as string),
    detail: r.display_name,
    lat: Number(r.lat),
    lon: Number(r.lon),
  }));
  searched.set(wanted, found);
  return found;
}

/** The last few answers, so another stretch of the same place asks nobody. */
const answers = new Map<string, unknown>();

export async function fetchSketch(place: Place, stop: AbortSignal): Promise<Sketch> {
  const ask = question(place);
  let answer = answers.get(ask);
  let why = "";
  for (const server of answer ? [] : DATA) {
    try {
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
  return sketchOf(place, answer);
}
