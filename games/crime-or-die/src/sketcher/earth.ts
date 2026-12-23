/**
 * Heights and weather of a real place, from two free sources that need no key. Runs in a browser: the
 * heights come as pictures, with a number in the colour of every pixel.
 */
import { boxOf, type Climate, isRegion, type Land, type Place } from "../sketch/index";

/** Terrain Tiles, made by Mapzen from open data of many countries. An open bucket at Amazon. */
const HEIGHTS = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
/** Open-Meteo: free for anything that earns no money. */
const WEATHER = "https://archive-api.open-meteo.com/v1/archive";
export const LAND_CREDIT = "Terrain: Mapzen, USGS and others · Weather: Open-Meteo";

/** Points next to each other in the grid of heights. */
const POINTS = 257;
const TILE = 256;

async function heightsOf(
  place: Place,
  stop: AbortSignal,
): Promise<Pick<Land, "across" | "heights">> {
  const [south, west, north, east] = boxOf(place);
  const row = (lat: number, zoom: number) =>
    ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** zoom * TILE;
  const column = (lon: number, zoom: number) => ((lon + 180) / 360) * 2 ** zoom * TILE;
  let zoom = 13;
  // About as many pixels as points: more is only more to download.
  while (zoom > 1 && column(east, zoom) - column(west, zoom) > POINTS * 1.7) zoom--;
  const [x0, x1] = [column(west, zoom), column(east, zoom)];
  const [y0, y1] = [row(north, zoom), row(south, zoom)];
  const [left, top] = [Math.floor(x0 / TILE), Math.floor(y0 / TILE)];
  const [wide, high] = [Math.floor(x1 / TILE) - left + 1, Math.floor(y1 / TILE) - top + 1];
  const canvas = new OffscreenCanvas(wide * TILE, high * TILE);
  const c = canvas.getContext("2d", { willReadFrequently: true });
  if (!c) throw new Error("No 2D canvas");
  await Promise.all(
    Array.from({ length: wide * high }, async (_, k) => {
      const [i, j] = [k % wide, Math.floor(k / wide)];
      const n = 2 ** zoom;
      const answer = await fetch(
        `${HEIGHTS}/${zoom}/${(((left + i) % n) + n) % n}/${top + j}.png`,
        { signal: stop },
      );
      if (!answer.ok) throw new Error(`no heights (${answer.status})`);
      // As it is: a browser that "improves" the colours changes the heights.
      const image = await createImageBitmap(await answer.blob(), {
        colorSpaceConversion: "none",
        premultiplyAlpha: "none",
      });
      c.drawImage(image, i * TILE, j * TILE);
      image.close();
    }),
  );
  const { data, width } = c.getImageData(0, 0, canvas.width, canvas.height);
  const pixel = (x: number, y: number): number => {
    const i = Math.min(canvas.width - 1, Math.max(0, x));
    const j = Math.min(canvas.height - 1, Math.max(0, y));
    const at = (j * width + i) * 4;
    const [r, g, b] = [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0];
    return r * 256 + g + b / 256 - 32_768;
  };
  const down = Math.max(2, Math.round((POINTS - 1) * (place.height / place.width)) + 1);
  const heights: number[] = [];
  for (let j = 0; j < down; j++) {
    const y = y0 - top * TILE + ((y1 - y0) * j) / (down - 1);
    for (let i = 0; i < POINTS; i++) {
      const x = x0 - left * TILE + ((x1 - x0) * i) / (POINTS - 1);
      const [a, b] = [Math.floor(x - 0.5), Math.floor(y - 0.5)];
      const [fx, fy] = [x - 0.5 - a, y - 0.5 - b];
      const upper = pixel(a, b) * (1 - fx) + pixel(a + 1, b) * fx;
      const lower = pixel(a, b + 1) * (1 - fx) + pixel(a + 1, b + 1) * fx;
      heights.push(Math.round((upper * (1 - fy) + lower * fy) * 10) / 10);
    }
  }
  return { across: POINTS, heights };
}

async function weatherOf(place: Place, stop: AbortSignal): Promise<Climate[]> {
  const [south, west, north, east] = boxOf(place);
  // One side of an island can be a jungle and the other a desert, so a region asks in more places.
  // A year for one place counts as 26 questions there, and they take 600 a minute.
  const n = isRegion(place) ? (Math.max(place.width, place.height) > 25_000 ? 4 : 2) : 1;
  const spots = Array.from({ length: n * n }, (_, k) => [
    south + ((north - south) * (Math.floor(k / n) + 0.5)) / n,
    west + ((east - west) * ((k % n) + 0.5)) / n,
  ]) as [number, number][];
  const year = new Date().getUTCFullYear() - 2;
  const ask = new URLSearchParams({
    latitude: spots.map(([lat]) => lat.toFixed(3)).join(","),
    longitude: spots.map(([, lon]) => lon.toFixed(3)).join(","),
    start_date: `${year}-01-01`,
    end_date: `${year}-12-31`,
    daily: "temperature_2m_mean,precipitation_sum",
    timezone: "UTC",
  });
  const answer = await fetch(`${WEATHER}?${ask}`, { signal: stop });
  if (!answer.ok) throw new Error(`no weather (${answer.status})`);
  type Row = {
    elevation?: number;
    daily?: { temperature_2m_mean?: (number | null)[]; precipitation_sum?: (number | null)[] };
  };
  const rows = [(await answer.json()) as Row | Row[]].flat();
  return rows.flatMap((r, i) => {
    const [lat, lon] = spots[i] ?? [0, 0];
    const warm = (r.daily?.temperature_2m_mean ?? []).filter((v) => v !== null);
    const rain = (r.daily?.precipitation_sum ?? []).filter((v) => v !== null);
    if (warm.length < 300) return [];
    return [
      {
        lat,
        lon,
        height: r.elevation ?? 0,
        warm: Math.round((warm.reduce((a, b) => a + b, 0) / warm.length) * 10) / 10,
        rain: Math.round(rain.reduce((a, b) => a + b, 0)),
      },
    ];
  });
}

/** Without heights the map is flat, without weather it is green. Neither stops the import. */
export async function landOf(place: Place, stop: AbortSignal): Promise<Land> {
  const wait = AbortSignal.any([stop, AbortSignal.timeout(25_000)]);
  const [heights, climate] = await Promise.allSettled([
    heightsOf(place, wait),
    weatherOf(place, wait),
  ]);
  stop.throwIfAborted();
  return {
    ...(heights.status === "fulfilled" ? heights.value : { across: 2, heights: [0, 0, 0, 0] }),
    climate: climate.status === "fulfilled" ? climate.value : [],
  };
}
