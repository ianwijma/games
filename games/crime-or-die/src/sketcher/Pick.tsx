/** Pick a piece of the world: search, move the map under the frame, choose how big. */
import { useEffect, useRef, useState } from "react";
import { CREDIT, isRegion, LIMIT, type Place, type Sketch } from "../sketch/index";
import { type Found, fetchSketch, search, tileUrl } from "./sources";

const TILE = 256;
const DEEPEST = 18;

/** Longitude and latitude as a spot on one big square picture of the world, and back. */
const project = (lat: number, lon: number, zoom: number): [number, number] => {
  const size = TILE * 2 ** zoom;
  const s = Math.asinh(Math.tan((lat * Math.PI) / 180));
  return [((lon + 180) / 360) * size, ((1 - s / Math.PI) / 2) * size];
};
const locate = (x: number, y: number, zoom: number): [number, number] => {
  const size = TILE * 2 ** zoom;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI;
  return [lat, (x / size) * 360 - 180];
};
const metresPerPixel = (lat: number, zoom: number) =>
  (40_075_016 * Math.cos((lat * Math.PI) / 180)) / (TILE * 2 ** zoom);

interface Look {
  lat: number;
  lon: number;
  zoom: number;
}

/** Places that show what it can do: name, latitude, longitude, kilometres. */
const EXAMPLES: [string, number, number, number][] = [
  ["Paris, Eiffel Tower", 48.8606, 2.2945, 2.6],
  ["New York, Statue of Liberty", 40.6975, -74.029, 3.2],
  ["Tokyo Tower", 35.6586, 139.7454, 2],
  ["Miyajima, torii in the sea", 34.2965, 132.32, 2.6],
  ["Himeji castle", 34.8394, 134.6939, 1.8],
  ["Pyramids of Giza", 29.9765, 31.133, 2.2],
  ["Niagara Falls", 43.08, -79.073, 2.8],
  ["Iguazú Falls", -25.69, -54.441, 3.4],
  ["Stelvio Pass", 46.531, 10.453, 5],
  ["Amsterdam", 52.3702, 4.8952, 2.4],
  ["Hawaii, Big Island", 19.58, -155.43, 165],
  ["Uluru", -25.345, 131.036, 9],
  ["Rio de Janeiro", -22.9885, -43.248, 2.4],
  ["Marrakech", 31.6295, -7.9811, 2.2],
  ["Mount Everest", 27.9881, 86.925, 30],
  ["Manhattan", 40.7075, -74.01, 2.4],
  ["Bali", -8.45, 115.15, 130],
  ["Iceland, south", 63.75, -19.3, 120],
  ["Nairobi", -1.2864, 36.8172, 3],
];

/** The slider runs from a neighbourhood to a big island, so every step makes it a bit bigger. */
const LEAST = 0.8;
const MOST = 250;
const toSlide = (km: number) => (Math.log(km / LEAST) / Math.log(MOST / LEAST)) * 100;
const fromSlide = (v: number) => LEAST * (MOST / LEAST) ** (v / 100);
const round = (km: number) => (km < 10 ? Math.round(km * 10) / 10 : Math.round(km));
/**
 * The scale is how many metres of map one real metre becomes. By itself a neighbourhood gets a bit
 * bigger than life, so cars fit in its streets, and an island shrinks.
 */
const ownScale = (km: number) => Math.min(1.3, (7 + km / 60) / km);
/** The smallest and the biggest scale at which an area still makes a map of a size that works. */
const scales = (km: number): [number, number] => [
  Math.min(1, 1 / km),
  Math.min(2, LIMIT.most / 1000 / km),
];
const scaleText = (scale: number) =>
  scale < 1 ? `1 : ${Math.max(1.1, round(1 / scale))}` : `${round(scale)} : 1`;

export function Pick({
  onPick,
  onMountain,
}: {
  /** `shrunk`: a big area made a lot smaller, so its mountains and bends shrank along. */
  onPick: (sketch: Sketch, shrunk: boolean) => void;
  /** The made-up island that has everything. It needs no server. */
  onMountain: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [look, setLook] = useState<Look>({ lat: 52.3702, lon: 4.8952, zoom: 14 });
  const [km, setKm] = useState(2.4);
  /** The scale someone chose. Null: the one that fits the area best. */
  const [chosen, setChosen] = useState<number | null>(null);
  const [least, most] = scales(km);
  const scale = Math.min(most, Math.max(least, chosen ?? ownScale(km)));
  const [text, setText] = useState("");
  const [name, setName] = useState("Amsterdam");
  const [found, setFound] = useState<Found[] | null>(null);
  const [busy, setBusy] = useState<"search" | "data" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);
  const now = useRef(look);
  now.current = look;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => {
      watch.disconnect();
      stop.current?.abort();
    };
  }, []);

  /** The deepest zoom at which the whole frame is on the screen. */
  const zoomFor = (lat: number, wide: number): number => {
    const room = Math.min(size.w || 360, size.h || 360) * 0.86;
    let zoom = DEEPEST;
    while (zoom > 3 && (wide * 1000) / metresPerPixel(lat, zoom) > room) zoom--;
    return zoom;
  };

  // Dragging, the wheel and pinching.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fingers = new Map<number, { x: number; y: number }>();
    let spread = 0;
    const move = (dx: number, dy: number) =>
      setLook((l) => {
        const [x, y] = project(l.lat, l.lon, l.zoom);
        const [lat, lon] = locate(x - dx, y - dy, l.zoom);
        return { ...l, lat: Math.max(-80, Math.min(80, lat)), lon };
      });
    const zoomBy = (by: number) =>
      setLook((l) => ({ ...l, zoom: Math.max(3, Math.min(DEEPEST, l.zoom + by)) }));
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("button, a")) return;
      el.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      spread = 0;
    };
    const drag = (e: PointerEvent) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      move((e.clientX - was.x) / fingers.size, (e.clientY - was.y) / fingers.size);
      if (fingers.size !== 2) return;
      const [a, b] = [...fingers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const wide = Math.hypot(a.x - b.x, a.y - b.y);
      if (spread === 0) spread = wide;
      // The pictures come in whole steps, twice as big each.
      if (wide > spread * 1.6) {
        zoomBy(1);
        spread = wide;
      } else if (wide < spread / 1.6) {
        zoomBy(-1);
        spread = wide;
      }
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      spread = 0;
    };
    let turned = 0;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      turned += e.deltaY * (e.deltaMode === 1 ? 30 : 1);
      if (Math.abs(turned) < 60) return;
      zoomBy(turned > 0 ? -1 : 1);
      turned = 0;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", drag);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", drag);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    };
  }, []);

  const show = (called: string, lat: number, lon: number, wide: number) => {
    setKm(wide);
    // Another place gets its own best scale again. Only who wants life size wants it everywhere.
    setChosen((c) => (c === 1 ? 1 : null));
    setLook({ lat, lon, zoom: zoomFor(lat, wide) });
    setName(called);
    setFound(null);
  };
  const go = (f: Found) => {
    // An island or a park fits whole. Of a city or a country you get the middle.
    const whole = f.km > 0.8 && f.km < MOST && !/city|town/i.test(f.kind);
    if (whole) show(f.name, ...f.middle, round(Math.min(MOST, Math.max(LEAST, f.km * 1.1))));
    else show(f.name, f.lat, f.lon, 2.4);
  };
  const find = async () => {
    if (text.trim() === "") return;
    setBusy("search");
    setProblem(null);
    try {
      const list = await search(text);
      if (list.length === 1) go(list[0] as Found);
      else setFound(list);
    } catch (e) {
      setProblem(e instanceof TypeError ? "The search does not answer." : (e as Error).message);
    }
    setBusy(null);
  };
  const take = async () => {
    const control = new AbortController();
    stop.current = control;
    setBusy("data");
    setProblem(null);
    const wide = km * 1000;
    const { lat, lon } = now.current;
    const place: Place = { name, lat, lon, width: wide, height: wide, stretch: scale };
    try {
      const sketch = await fetchSketch(place, control.signal);
      onPick(sketch, isRegion(place) && scale < 0.6);
    } catch (e) {
      if (!control.signal.aborted) setProblem((e as Error).message);
    }
    setBusy(null);
  };

  const [cx, cy] = project(look.lat, look.lon, look.zoom);
  const [left, top] = [cx - size.w / 2, cy - size.h / 2];
  const count = 2 ** look.zoom;
  const tiles: { key: string; src: string; x: number; y: number }[] = [];
  if (size.w > 0) {
    for (let x = Math.floor(left / TILE); x * TILE < left + size.w; x++) {
      for (let y = Math.floor(top / TILE); y * TILE < top + size.h; y++) {
        if (y < 0 || y >= count) continue;
        const column = ((x % count) + count) % count;
        tiles.push({
          key: `${look.zoom}/${x}/${y}`,
          src: tileUrl(look.zoom, column, y),
          x: Math.round(x * TILE - left),
          y: Math.round(y * TILE - top),
        });
      }
    }
  }
  const frame = (km * 1000) / metresPerPixel(look.lat, look.zoom);

  return (
    <section className="cos-pane" aria-label="Pick a place">
      <div className="cos-bar">
        <form
          className="cos-search"
          onSubmit={(e) => {
            e.preventDefault();
            find();
          }}
        >
          <input
            type="search"
            aria-label="City, area or address"
            placeholder="City, area or address"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit" disabled={busy !== null}>
            {busy === "search" ? "Searching…" : "Search"}
          </button>
        </form>
        <label className="cos-slide">
          <span>Area: {km} km</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={toSlide(km)}
            onChange={(e) => {
              const wide = round(fromSlide(Number(e.target.value)));
              setKm(wide);
              setLook((l) => ({ ...l, zoom: zoomFor(l.lat, wide) }));
            }}
          />
        </label>
        <div className="cos-scale">
          <label className="cos-slide">
            <span>Scale: {scaleText(scale)}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={(Math.log(scale / least) / Math.log(most / least)) * 100}
              aria-valuetext={scaleText(scale)}
              onChange={(e) => {
                const next = least * (most / least) ** (Number(e.target.value) / 100);
                // Close to life size is life size.
                setChosen(Math.abs(next - 1) < 0.05 ? 1 : next);
              }}
            />
          </label>
          <button
            type="button"
            aria-pressed={scale === 1}
            disabled={most < 1}
            title={most < 1 ? `Life size works up to ${LIMIT.most / 1000} km` : "Life size"}
            onClick={() => setChosen(1)}
          >
            1 : 1
          </button>
          <span className="cos-size">
            Map: {round(km * scale)} km{most < 1 && ` (1 : 1 up to ${LIMIT.most / 1000} km)`}
          </span>
        </div>
        <div className="cos-row cos-examples" role="toolbar" aria-label="Places to try">
          <button type="button" className="cod-main" onClick={onMountain}>
            Mountain island (made up)
          </button>
          {EXAMPLES.map(([called, lat, lon, wide]) => (
            <button key={called} type="button" onClick={() => show(called, lat, lon, wide)}>
              {called}
            </button>
          ))}
        </div>
      </div>
      <div className="cos-world" ref={box}>
        {tiles.map((t) => (
          <img
            key={t.key}
            src={t.src}
            alt=""
            draggable={false}
            width={TILE}
            height={TILE}
            style={{ transform: `translate(${t.x}px, ${t.y}px)` }}
          />
        ))}
        <div className="cos-frame" style={{ width: frame, height: frame }} />
        <div className="cod-zoom">
          {([1, -1] as const).map((by) => (
            <button
              key={by}
              type="button"
              aria-label={by > 0 ? "Zoom in" : "Zoom out"}
              onClick={() =>
                setLook((l) => ({ ...l, zoom: Math.max(3, Math.min(DEEPEST, l.zoom + by)) }))
              }
            >
              {by > 0 ? "+" : "−"}
            </button>
          ))}
        </div>
        <a
          className="cos-credit"
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener"
        >
          {CREDIT}
        </a>
        {found && (
          <ul className="cos-found">
            {found.map((f) => (
              <li key={`${f.lat}${f.lon}${f.detail}`}>
                <button type="button" onClick={() => go(f)}>
                  <strong>{f.name}</strong>
                  <span>{f.detail}</span>
                </button>
              </li>
            ))}
            {found.length === 0 && <li className="cos-none">Nothing found.</li>}
          </ul>
        )}
        {problem && (
          <p className="cod-message" role="alert">
            {problem}
          </p>
        )}
      </div>
      <div className="cos-bottom">
        {busy === "data" ? (
          <button type="button" className="cod-main" onClick={() => stop.current?.abort()}>
            Getting the streets… (stop)
          </button>
        ) : (
          <button type="button" className="cod-main" disabled={busy !== null} onClick={take}>
            Make this area a map
          </button>
        )}
      </div>
    </section>
  );
}
