"use client";

/**
 * The map generator page. Left: what the map is (waits for Regenerate). Right: how you look at it
 * (at once). On a phone the same panels open from the buttons in the corners.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { encode } from "uqr";
import { type Camera, CityView, type Stats } from "../draw/index";
import {
  BUILDING_STRIDE,
  type City,
  fromQuery,
  GENERATOR_VERSION,
  type Label,
  LOOK_SETTINGS,
  MAP_SETTINGS,
  PRESETS,
  type Settings,
  toQuery,
  type Value,
} from "../map/index";
import { Groups } from "./controls";
import { attachHands, limitZoom, zoomAt } from "./hands";
import { FLIGHT_MS, flight, type SpeedResult, score } from "./speed";
import { newSeed, surprise } from "./surprise";
import type { FromWorker } from "./worker";
import "./designer.css";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

const MINE = "crime-or-die-presets";
type Mine = { name: string; settings: Settings }[];

/** Storage can be full, blocked or edited by hand; then there are simply no own presets. */
function readMine(): Mine {
  try {
    const list = JSON.parse(localStorage.getItem(MINE) ?? "[]");
    return Array.isArray(list) ? list.filter((p) => typeof p?.name === "string" && p.settings) : [];
  } catch {
    return [];
  }
}
function writeMine(list: Mine) {
  try {
    localStorage.setItem(MINE, JSON.stringify(list));
  } catch {
    // Not kept then.
  }
}

const mapPart = (s: Settings): Settings =>
  Object.fromEntries(MAP_SETTINGS.map((m) => [m.name, s[m.name] ?? m.value]));
const sameMap = (a: Settings, b: Settings) => MAP_SETTINGS.every((m) => a[m.name] === b[m.name]);

/** The set with this key put in, or taken out when it was there. */
function flip(set: Set<string>, key: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(key)) next.add(key);
  return next;
}

interface Info {
  code: string;
  ms: number;
  islands: number;
  buildings: number;
}

function Code({ link }: { link: string }) {
  const qr = useMemo(() => {
    try {
      return encode(link, { ecc: "L", border: 2 });
    } catch {
      return null;
    }
  }, [link]);
  if (!qr) return <p className="cod-note">Too many changes for a QR code. Use Share link.</p>;
  let path = "";
  qr.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return (
    <svg
      className="cod-qr"
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      role="img"
      aria-label="QR code of this map"
    >
      <rect width={qr.size} height={qr.size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

/** The settings come from the address, which only exists in the browser. */
export function Designer() {
  const [first, setFirst] = useState<ReturnType<typeof fromQuery> | null>(null);
  useEffect(() => setFirst(fromQuery(window.location.search)), []);
  return (
    <div className="cod-designer">
      {first && <Studio first={first.settings} from={first.generator} />}
    </div>
  );
}

function Studio({ first, from }: { first: Settings; from: number }) {
  const [values, setValues] = useState(first);
  const [made, setMade] = useState<Settings | null>(null);
  const [locks, setLocks] = useState(() => new Set<string>());
  const [open, setOpen] = useState(
    () => new Set(["Islands", "Main roads", "Show", "Light", "Speed"]),
  );
  const [panel, setPanel] = useState<"map" | "look" | "file" | null>(null);
  const [find, setFind] = useState("");
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState<{ text: string; part: number } | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [message, setMessage] = useState<string | null>(
    from === GENERATOR_VERSION
      ? null
      : "This link was made with another version of the generator, so the map can differ.",
  );
  const [fps, setFps] = useState(0);
  const [stats, setStats] = useState<Stats>({ calls: 0, triangles: 0, things: 0 });
  const [result, setResult] = useState<SpeedResult | "running" | null>(null);
  const [labels, setLabels] = useState<Label[]>([]);
  const [mine, setMine] = useState<Mine>([]);
  const [name, setName] = useState("");
  const [showCode, setShowCode] = useState(false);

  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const view = useRef<CityView | null>(null);
  const worker = useRef<Worker | null>(null);
  const city = useRef<City | null>(null);
  const test = useRef<{
    start: number;
    frames: number[];
    all: Camera;
    street: Camera;
    back: Camera;
  } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The newest values, for code that runs outside React.
  const latest = useRef(values);
  latest.current = values;
  const madeNow = useRef(made);
  madeNow.current = made;

  /** What the address should say: the map on the screen, with the look and the spot of this moment. */
  const linkFor = useCallback((changedOnly = false) => {
    const v = view.current;
    const settings = { ...latest.current, ...(madeNow.current ?? {}) };
    if (v) {
      settings["view-x"] = Math.round(v.camera.x);
      settings["view-y"] = Math.round(v.camera.y);
      settings["view-height"] = Math.round(v.camera.height);
    }
    return `${window.location.origin}${window.location.pathname}${toQuery(settings, changedOnly)}`;
  }, []);

  /** Browsers allow only so many address changes per second, so wait for a pause. */
  const saveSoon = useCallback(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => window.history.replaceState(null, "", linkFor()), 350);
  }, [linkFor]);

  const run = useCallback(
    (settings: Settings, history: "push" | "keep", fit: boolean) => {
      const v = view.current;
      if (!v) return;
      worker.current?.terminate();
      const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker.current = w;
      const wanted = mapPart(settings);
      const total = Number(wanted["island-count"]) * 2 + 1;
      let done = 0;
      let buildings = 0;
      setBusy({ text: "Drawing the coast", part: 0 });
      const fail = (why: string) => {
        w.terminate();
        setBusy(null);
        setMessage(`The map could not be made: ${why}. Try fewer or smaller islands.`);
      };
      w.onerror = (e) => fail(e.message || "it is too big for this device");
      w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (worker.current !== w) return;
        if ("error" in data) return fail(data.error);
        const { step } = data;
        v.add(step);
        done++;
        if (step.type === "coast") {
          if (fit) v.showAll();
          city.current = null;
          setLabels([]);
          setBusy({ text: "Laying the roads", part: done / total });
        } else if (step.type === "ground") {
          setLabels(v.labels);
          setBusy({ text: `Building island ${step.ground.index + 1}`, part: done / total });
        } else if (step.type === "built") {
          buildings += step.built.buildings.length / BUILDING_STRIDE;
          setBusy({ text: "Laying the roads", part: done / total });
        } else {
          city.current = step.city;
          w.terminate();
          setBusy(null);
          madeNow.current = wanted;
          setMade(wanted);
          setInfo({
            code: step.city.code,
            ms: data.ms,
            islands: step.city.islands.length,
            buildings,
          });
          if (history === "push") window.history.pushState(null, "", linkFor());
          else saveSoon();
        }
      };
      w.postMessage(settings);
    },
    [linkFor, saveSoon],
  );

  // The canvas, the first map and the drawing loop. Runs once.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let v: CityView;
    try {
      v = new CityView(el);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
      return;
    }
    view.current = v;
    if (process.env.NEXT_PUBLIC_TEST_TOOLS === "1") {
      // For screenshots and measurements from a script.
      (window as unknown as { cityView: CityView }).cityView = v;
    }
    const height = Number(first["view-height"]);
    if (height > 0) v.camera = { x: Number(first["view-x"]), y: Number(first["view-y"]), height };
    run(first, "keep", height <= 0);
    const stop = attachHands(el, v, saveSoon);
    // A phone can take the graphics memory back from a page in the background. The address holds
    // everything, so starting over brings the same map back.
    const lost = (e: Event) => e.preventDefault();
    const restored = () => window.location.reload();
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
    let frame = 0;
    let last = performance.now();
    let since = last;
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
          setResult(score(t.frames));
        } else v.camera = flight(at, t.all, t.street);
      }
      last = now;
      v.look = latest.current;
      v.draw(now);
      count++;
      if (now - since > 500) {
        setFps(Math.round((count * 1000) / (now - since)));
        setStats(v.stats);
        since = now;
        count = 0;
      }
      const list = names.current?.children;
      if (list) {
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
            shown = !taken.some(
              ([tx, ty, th]) => Math.abs(tx - x) < th + half && Math.abs(ty - y) < 18,
            );
            if (shown) {
              taken.push([x, y, half]);
              span.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
            }
          }
          span.style.visibility = shown ? "visible" : "hidden";
        }
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      stop();
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
      worker.current?.terminate();
      clearTimeout(saveTimer.current);
      v.clear();
      view.current = null;
    };
  }, [first, run, saveSoon]);

  // Back and forward in the browser are undo and redo.
  useEffect(() => {
    const back = () => {
      const { settings } = fromQuery(window.location.search);
      setValues(settings);
      latest.current = settings;
      const v = view.current;
      const height = Number(settings["view-height"]);
      if (v && height > 0) {
        v.camera = { x: Number(settings["view-x"]), y: Number(settings["view-y"]), height };
      }
      if (!madeNow.current || !sameMap(settings, madeNow.current)) run(settings, "keep", false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [run]);

  useEffect(() => setMine(readMine()), []);

  const dirty = made !== null && !sameMap(values, made);
  useEffect(() => {
    if (!live || !dirty) return;
    const timer = setTimeout(() => run(values, "keep", false), 160);
    return () => clearTimeout(timer);
  }, [live, dirty, values, run]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 7000);
    return () => clearTimeout(timer);
  }, [message]);

  const change = useCallback(
    (key: string, value: Value) => {
      setValues((v) => ({ ...v, [key]: value }));
      if (LOOK_SETTINGS.some((s) => s.name === key)) saveSoon();
    },
    [saveSoon],
  );
  const toggleGroup = useCallback((g: string) => setOpen((o) => flip(o, g)), []);
  const toggleLock = useCallback((n: string) => setLocks((l) => flip(l, n)), []);

  /** New settings and the map that belongs to them, in one go. */
  const go = (settings: Settings, fit = false) => {
    setValues(settings);
    latest.current = settings;
    run(settings, "push", fit);
  };
  const loadPreset = (settings: Settings) => {
    const base = fromQuery("").settings;
    const look = Object.fromEntries(LOOK_SETTINGS.map((s) => [s.name, values[s.name] ?? s.value]));
    go({ ...base, ...look, ...settings }, true);
  };

  /** A street corner near the middle of the screen, or in the main downtown when far away. */
  const nearestStreet = (): Camera | null => {
    const v = view.current;
    const c = city.current;
    if (!v || !c) return null;
    const hub = c.islands[0];
    const target = v.camera.height > 3000 && hub ? { x: hub.x, y: hub.y } : v.camera;
    let best = Infinity;
    const camera = { x: target.x, y: target.y, height: 85 };
    for (const island of c.islands) {
      const { xy, start } = island.blocks;
      for (let b = 0; b + 1 < start.length; b++) {
        const i = (start[b] as number) * 2;
        const dx = (xy[i] as number) - target.x;
        const dy = (xy[i + 1] as number) - target.y;
        const d = dx * dx + dy * dy;
        if (d < best) {
          best = d;
          camera.x = xy[i] as number;
          camera.y = xy[i + 1] as number;
        }
      }
    }
    return camera;
  };
  const lookAt = (camera: Camera | null) => {
    if (camera && view.current) view.current.camera = camera;
    saveSoon();
  };
  const zoom = (factor: number) => {
    const v = view.current;
    if (v) zoomAt(v, factor, v.canvas.clientWidth / 2, v.canvas.clientHeight / 2);
    saveSoon();
  };
  const showAll = () => {
    view.current?.showAll();
    saveSoon();
  };

  const startTest = () => {
    const v = view.current;
    if (!v) return;
    const back = { ...v.camera };
    v.showAll();
    const all = { ...v.camera, height: limitZoom(v, v.camera.height) };
    const street = nearestStreet();
    if (!street) return;
    setResult("running");
    setPanel(null);
    test.current = { start: 0, frames: [], all, street, back };
  };

  const share = async () => {
    const link = linkFor();
    window.history.replaceState(null, "", link);
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: "Crime or Die map", url: link });
        return;
      }
      await navigator.clipboard.writeText(link);
      setMessage("Link copied.");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setMessage("Could not copy. The link is in the address bar.");
    }
  };
  const saveImage = () => {
    const v = view.current;
    if (!v) return;
    // The picture only exists right after drawing.
    v.settle();
    v.draw(performance.now());
    v.canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `crime-or-die-${values.seed}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });
  };
  const keep = () => {
    const title = name.trim();
    if (!title) return;
    const next = [
      ...mine.filter((p) => p.name !== title),
      { name: title, settings: mapPart(values) },
    ];
    setMine(next);
    writeMine(next);
    setName("");
  };

  const changes = made ? MAP_SETTINGS.filter((m) => made[m.name] !== values[m.name]).length : 0;
  const all = [...PRESETS, ...mine];
  const current = all.find((p) => sameMap({ ...fromQuery("").settings, ...p.settings }, values));
  const regenerate = busy ? (
    <button
      type="button"
      className="cod-main"
      onClick={() => {
        worker.current?.terminate();
        setBusy(null);
        setMessage("Stopped.");
      }}
    >
      Stop
    </button>
  ) : (
    <button
      type="button"
      className="cod-main"
      data-dirty={changes > 0 || undefined}
      onClick={() => go(values)}
    >
      Regenerate{changes > 0 ? ` (${changes})` : ""}
    </button>
  );

  return (
    <>
      <header className="cod-top">
        <button
          type="button"
          className="cod-corner"
          aria-label="Map settings"
          aria-expanded={panel === "map"}
          onClick={() => setPanel(panel === "map" ? null : "map")}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <button
          type="button"
          className="cod-corner cod-middle"
          aria-expanded={panel === "file"}
          onClick={() => setPanel(panel === "file" ? null : "file")}
        >
          <span>{current?.name ?? String(values.seed)}</span>
          <span aria-hidden="true">{panel === "file" ? "▴" : "▾"}</span>
        </button>
        <div className="cod-file" data-open={panel === "file" || undefined}>
          <strong className="cod-title">Crime or Die map</strong>
          <label className="cod-field">
            <span>Preset</span>
            <select
              value={current?.name ?? ""}
              onChange={(e) => {
                const p = all.find((q) => q.name === e.target.value);
                if (p) loadPreset(p.settings);
              }}
            >
              {!current && <option value="">Your own settings</option>}
              {all.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="cod-field">
            <span>Seed</span>
            <input
              type="text"
              value={String(values.seed)}
              maxLength={60}
              spellCheck={false}
              onChange={(e) => change("seed", e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") go(values);
              }}
            />
          </label>
          <button type="button" onClick={() => go({ ...values, seed: newSeed() })}>
            New seed
          </button>
          <button
            type="button"
            title="Random settings. Locked ones stay as they are"
            onClick={() => go(surprise(values, locks), true)}
          >
            Surprise me
          </button>
          <span className="cod-wide-only">{regenerate}</span>
          <span className="cod-space" />
          <button type="button" aria-expanded={showCode} onClick={() => setShowCode(!showCode)}>
            QR code
          </button>
          <button type="button" onClick={saveImage}>
            Save image
          </button>
          <button type="button" className="cod-main" onClick={share}>
            Share link
          </button>
          {showCode && (
            <div className="cod-code">
              <Code link={linkFor(true)} />
              <p className="cod-note">Point your phone's camera here to open this map.</p>
            </div>
          )}
        </div>
        <button
          type="button"
          className="cod-corner"
          aria-label="Look settings"
          aria-expanded={panel === "look"}
          onClick={() => setPanel(panel === "look" ? null : "look")}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        </button>
      </header>

      <aside
        className="cod-panel cod-left"
        data-open={panel === "map" || undefined}
        aria-label="The map"
      >
        <div className="cod-head">
          <h2>The map</h2>
          <p className="cod-note">Press Regenerate to apply.</p>
          <input
            type="search"
            placeholder="Find a setting"
            aria-label="Find a setting"
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
          <label className="cod-check">
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />
            Regenerate while I change things
          </label>
        </div>
        <div className="cod-scroll">
          <Groups
            settings={MAP_SETTINGS}
            values={values}
            made={made}
            locks={locks}
            open={open}
            onToggle={toggleGroup}
            onChange={change}
            onLock={toggleLock}
            find={find}
          />
          <section className="cod-group">
            <h3>
              <button
                type="button"
                aria-expanded={open.has("My presets")}
                onClick={() => toggleGroup("My presets")}
              >
                <span>My presets</span>
                <span aria-hidden="true">{open.has("My presets") ? "−" : "+"}</span>
              </button>
            </h3>
            {open.has("My presets") && (
              <div className="cod-mine">
                <input
                  type="text"
                  placeholder="Name"
                  aria-label="Name for this preset"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <button type="button" onClick={keep} disabled={name.trim() === ""}>
                  Keep these settings
                </button>
                {mine.map((p) => (
                  <div key={p.name} className="cod-kept">
                    <button type="button" onClick={() => loadPreset(p.settings)}>
                      {p.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${p.name}`}
                      onClick={() => {
                        const next = mine.filter((q) => q !== p);
                        setMine(next);
                        writeMine(next);
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
                <p className="cod-note">Kept on this device only.</p>
              </div>
            )}
          </section>
        </div>
        <div className="cod-narrow-only cod-foot">{regenerate}</div>
      </aside>

      <main className="cod-map">
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label="The map. Drag to move, scroll or pinch to zoom."
        />
        <div
          className="cod-names"
          ref={names}
          hidden={values["show-names"] !== true}
          aria-hidden="true"
        >
          {labels.map((l) => (
            <span key={`${l.text}${l.x}`} data-big={l.big || undefined}>
              {l.text}
            </span>
          ))}
        </div>
        <div className="cod-zoom">
          <button
            type="button"
            className="cod-wide-only"
            aria-label="Zoom in"
            onClick={() => zoom(0.55)}
          >
            +
          </button>
          <button
            type="button"
            className="cod-wide-only"
            aria-label="Zoom out"
            onClick={() => zoom(1.8)}
          >
            −
          </button>
          <button type="button" onClick={showAll}>
            All
          </button>
          <button type="button" onClick={() => lookAt(nearestStreet())}>
            Street
          </button>
        </div>
        <div className="cod-status">
          {busy ? (
            <>
              <span>{busy.text}</span>
              <progress value={busy.part} max={1} />
            </>
          ) : (
            info && (
              <span>
                {fps} fps · {info.buildings.toLocaleString("en")} buildings · made in{" "}
                {(info.ms / 1000).toFixed(info.ms < 950 ? 2 : 1)} s · {info.code}
              </span>
            )
          )}
        </div>
        <div className="cod-narrow-only cod-bottom">{regenerate}</div>
        {message && (
          <div className="cod-message" role="status">
            {message}
          </div>
        )}
      </main>

      <aside
        className="cod-panel cod-right"
        data-open={panel === "look" || undefined}
        aria-label="The look"
      >
        <div className="cod-head">
          <h2>The look</h2>
          <p className="cod-note">Changes at once.</p>
        </div>
        <div className="cod-scroll">
          <Groups
            settings={LOOK_SETTINGS}
            values={values}
            open={open}
            onToggle={toggleGroup}
            onChange={change}
          />
          <section className="cod-group">
            <h3>
              <button
                type="button"
                aria-expanded={open.has("Speed")}
                onClick={() => toggleGroup("Speed")}
              >
                <span>Speed</span>
                <span aria-hidden="true">{open.has("Speed") ? "−" : "+"}</span>
              </button>
            </h3>
            {open.has("Speed") && (
              <dl className="cod-facts">
                <dt>Now</dt>
                <dd>{fps} fps</dd>
                <dt>Triangles</dt>
                <dd>{Math.round(stats.triangles).toLocaleString("en")}</dd>
                <dt>Draw calls</dt>
                <dd>{stats.calls}</dd>
                <dt>Small things</dt>
                <dd>{stats.things.toLocaleString("en")}</dd>
                {info && (
                  <>
                    <dt>Islands</dt>
                    <dd>{info.islands}</dd>
                    <dt>Buildings</dt>
                    <dd>{info.buildings.toLocaleString("en")}</dd>
                    <dt>Time to make</dt>
                    <dd>{(info.ms / 1000).toFixed(2)} s</dd>
                    <dt title="Same code on two devices = exactly the same map">Map code</dt>
                    <dd>{info.code}</dd>
                  </>
                )}
                {result && result !== "running" && (
                  <>
                    <dt>Test: average</dt>
                    <dd>{result.average} fps</dd>
                    <dt>Test: slowest 1%</dt>
                    <dd>{result.low} fps</dd>
                    <dt>Test: longest frame</dt>
                    <dd>{result.worst} ms</dd>
                  </>
                )}
              </dl>
            )}
            {open.has("Speed") && (
              <button
                type="button"
                className="cod-block"
                disabled={result === "running"}
                onClick={startTest}
              >
                {result === "running" ? "Flying…" : "Run speed test"}
              </button>
            )}
          </section>
        </div>
      </aside>
    </>
  );
}
