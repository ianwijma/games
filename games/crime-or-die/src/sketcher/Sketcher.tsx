"use client";

/**
 * Make a map from a real place or from your own drawing. Three steps that share one sketch: pick a
 * place, draw, look at the city. A proof of concept, next to the map generator page.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { LANDMARK_NAMES, type LandmarkName, landmarkOf, ZONE_LABELS } from "../map/index";
import {
  emptySketch,
  HILLS,
  readSketch,
  SKETCH_OPTIONS,
  type Sketch,
  type SketchOptions,
  writeSketch,
} from "../sketch/index";
import { Board, type BoardHandle, type Picture } from "./Board";
import { CityPane } from "./CityPane";
import {
  HILL_HIGH,
  HILL_NAMES,
  ROAD_COLOURS,
  ROAD_NAMES,
  type Tool,
  WILD_CHOICES,
  ZONE_COLOURS,
  ZONE_GROUPS,
  zoneNumber,
} from "./edit";
import { EXAMPLE, LANDMARK_SAMPLES, MOUNTAIN, ZONE_SAMPLES } from "./example";
import { Pick } from "./Pick";
import "../designer/designer.css";
import "./sketcher.css";

type Step = "place" | "draw" | "city";
const STEPS: { step: Step; label: string }[] = [
  { step: "place", label: "Real place" },
  { step: "draw", label: "Draw" },
  { step: "city", label: "City" },
];
const KEPT = "cod-sketch";
const UNDO = 60;

function readKept(): Sketch | null {
  try {
    return readSketch(localStorage.getItem(KEPT) ?? "");
  } catch {
    return null;
  }
}

export function Sketcher() {
  // What was drawn last lives in the browser, so there is nothing to show before that.
  const [first, setFirst] = useState<Sketch | null>(null);
  useEffect(() => setFirst(readKept() ?? EXAMPLE), []);
  return <div className="cod-designer cos">{first && <Studio first={first} />}</div>;
}

function Studio({ first }: { first: Sketch }) {
  const [step, setStep] = useState<Step>("place");
  const [sketch, setSketch] = useState(first);
  const [past, setPast] = useState<Sketch[]>([]);
  const [future, setFuture] = useState<Sketch[]>([]);
  const [tool, setTool] = useState<Tool>("move");
  const [road, setRoad] = useState(3);
  const [zone, setZone] = useState(0);
  const [hill, setHill] = useState<{ kind: (typeof HILLS)[number]; high: number }>({
    kind: "mountain",
    high: HILL_HIGH.mountain,
  });
  const [tunnel, setTunnel] = useState(false);
  const [river, setRiver] = useState(20);
  const [landmark, setLandmark] = useState<{ kind: LandmarkName; turn: number }>({
    kind: "eiffel",
    turn: 0,
  });
  const [picture, setPicture] = useState<Picture | null>(null);
  const [options, setOptions] = useState<SketchOptions>(SKETCH_OPTIONS);
  const [seed, setSeed] = useState("dusk-4821");
  const [more, setMore] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const board = useRef<BoardHandle>(null);
  const files = useRef<HTMLInputElement>(null);
  const images = useRef<HTMLInputElement>(null);

  const change = useCallback(
    (next: Sketch) => {
      setPast((p) => [...p.slice(-UNDO), sketch]);
      setFuture([]);
      setSketch(next);
    },
    [sketch],
  );
  const undo = () => {
    const last = past.at(-1);
    if (!last) return;
    setPast(past.slice(0, -1));
    setFuture([sketch, ...future]);
    setSketch(last);
  };
  const redo = () => {
    const [next, ...rest] = future;
    if (!next) return;
    setFuture(rest);
    setPast([...past, sketch]);
    setSketch(next);
  };
  /** Another map altogether. */
  const load = (next: Sketch, then: Step) => {
    change(next);
    setMore(false);
    setStep(then);
    setTimeout(() => board.current?.showAll());
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(KEPT, writeSketch(sketch));
      } catch {
        // Full or blocked. Saving as a file still works.
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [sketch]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const save = () => {
    const url = URL.createObjectURL(new Blob([writeSketch(sketch)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sketch.name.replace(/[^\w-]+/g, "-")}.crime-map.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const openFile = async (file: File) => {
    const next = file.size < 20_000_000 ? readSketch(await file.text()) : null;
    if (next) load(next, "draw");
    else setMessage(`${file.name} is not a saved map.`);
  };
  const openPicture = async (file: File) => {
    try {
      const image = await createImageBitmap(file);
      setPicture({ image, width: sketch.width, see: 0.6 });
    } catch {
      setMessage(`${file.name} is not a picture this browser can read.`);
    }
  };

  const toolButton = (name: Tool, label: string) => (
    <button type="button" aria-pressed={tool === name} onClick={() => setTool(name)}>
      {label}
    </button>
  );

  return (
    <>
      <header className="cod-top cos-top">
        <nav aria-label="Steps">
          {STEPS.map((s, i) => (
            <button
              key={s.step}
              type="button"
              aria-current={step === s.step ? "step" : undefined}
              onClick={() => setStep(s.step)}
            >
              <span>{i + 1}</span> {s.label}
            </button>
          ))}
        </nav>
        <strong className="cos-name">{sketch.name}</strong>
      </header>

      <main className="cos-main">
        <div className="cos-fill" hidden={step !== "place"}>
          <Pick
            onPick={(s, shrunk) => {
              // Shrunk to a tenth, a mountain needs some help to look like one, and the bends of its
              // roads are gone. Real streets have theirs already.
              setOptions((o) => ({ ...o, mountains: shrunk ? 2 : 1, windingRoads: shrunk }));
              load(s, "city");
            }}
            onMountain={() => {
              setOptions((o) => ({ ...o, mountains: 1, windingRoads: true }));
              load(MOUNTAIN, "city");
            }}
          />
        </div>

        <section className="cos-pane" aria-label="Draw" hidden={step !== "draw"}>
          <div className="cos-bar cos-tools">
            <div className="cos-row" role="toolbar" aria-label="Tools">
              {toolButton("move", "Move")}
              {toolButton("road", "Road")}
              {toolButton("zone", "Zone")}
              {toolButton("water", sketch.base === "land" ? "Water" : "Land")}
              {toolButton("river", "River")}
              {toolButton("beach", "Beach")}
              {toolButton("hill", "Hill")}
              {toolButton("landmark", "Landmark")}
              {toolButton("erase", "Erase")}
              <span className="cos-gap" />
              <button type="button" disabled={past.length === 0} onClick={undo}>
                Undo
              </button>
              <button type="button" disabled={future.length === 0} onClick={redo}>
                Redo
              </button>
              <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>
                Map…
              </button>
            </div>
            {tool === "road" && (
              <div className="cos-row" role="toolbar" aria-label="Kind of road">
                {[1, 2, 3, 4].map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={road === r}
                    onClick={() => setRoad(r)}
                  >
                    <i style={{ background: ROAD_COLOURS[r] }} /> {ROAD_NAMES[r]}
                  </button>
                ))}
                <button type="button" aria-pressed={tunnel} onClick={() => setTunnel(!tunnel)}>
                  Tunnel
                </button>
              </div>
            )}
            {tool === "river" && (
              <div className="cos-row" role="toolbar" aria-label="River">
                <label className="cos-slide">
                  <span>{river} m wide</span>
                  <input
                    type="range"
                    min={6}
                    max={80}
                    step={2}
                    value={river}
                    onChange={(e) => setRiver(Number(e.target.value))}
                  />
                </label>
                <span className="cos-hint">Over a hill it makes waterfalls by itself.</span>
              </div>
            )}
            {tool === "landmark" && (
              <div className="cos-row" role="toolbar" aria-label="Landmark">
                <select
                  aria-label="Which landmark"
                  value={landmark.kind}
                  onChange={(e) =>
                    setLandmark({ ...landmark, kind: e.target.value as LandmarkName })
                  }
                >
                  {LANDMARK_NAMES.map((kind) => (
                    <option key={kind} value={kind}>
                      {landmarkOf(kind).label}
                    </option>
                  ))}
                </select>
                <label className="cos-slide">
                  <span>Turned {landmark.turn}°</span>
                  <input
                    type="range"
                    min={0}
                    max={345}
                    step={15}
                    value={landmark.turn}
                    onChange={(e) => setLandmark({ ...landmark, turn: Number(e.target.value) })}
                  />
                </label>
                <span className="cos-hint">Tap the map to put it there.</span>
              </div>
            )}
            {tool === "hill" && (
              <div className="cos-row" role="toolbar" aria-label="Kind of hill">
                {HILLS.map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={hill.kind === kind}
                    onClick={() => setHill({ kind, high: HILL_HIGH[kind] })}
                  >
                    {HILL_NAMES[kind]}
                  </button>
                ))}
                <label className="cos-slide">
                  <span>{hill.high} m high</span>
                  <input
                    type="range"
                    min={10}
                    max={900}
                    step={10}
                    value={hill.high}
                    onChange={(e) => setHill({ ...hill, high: Number(e.target.value) })}
                  />
                </label>
              </div>
            )}
            {tool === "zone" && (
              <div className="cos-zones">
                {ZONE_GROUPS.map(({ label, zones }) => (
                  <div key={label} className="cos-row" role="toolbar" aria-label={label}>
                    <span className="cos-kind">{label}</span>
                    {zones.map((name) => {
                      const z = zoneNumber(name);
                      return (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={zone === z}
                          onClick={() => setZone(z)}
                        >
                          <i style={{ background: ZONE_COLOURS[z] }} /> {ZONE_LABELS[name]}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
          <Board
            ref={board}
            sketch={sketch}
            tool={tool}
            road={road}
            zone={zone}
            hill={hill}
            tunnel={tunnel}
            river={river}
            landmark={landmark}
            picture={picture}
            onChange={change}
          />
          {sketch.credit && (
            <a
              className="cos-credit cos-lift"
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener"
            >
              {sketch.credit}
            </a>
          )}
          {more && (
            <div className="cos-more">
              <label>
                <span>Name</span>
                <input
                  type="text"
                  maxLength={60}
                  value={sketch.name}
                  onChange={(e) => setSketch({ ...sketch, name: e.target.value })}
                />
              </label>
              <fieldset>
                <legend>New map</legend>
                <button type="button" onClick={() => load(emptySketch(), "draw")}>
                  On land
                </button>
                <button
                  type="button"
                  onClick={() => load(emptySketch(3000, 3000, "water"), "draw")}
                >
                  In the sea
                </button>
                <button type="button" onClick={() => load(EXAMPLE, "draw")}>
                  Example
                </button>
                <button type="button" onClick={() => load(MOUNTAIN, "draw")}>
                  Mountain island
                </button>
                <button type="button" onClick={() => load(ZONE_SAMPLES, "city")}>
                  All zones
                </button>
                <button type="button" onClick={() => load(LANDMARK_SAMPLES, "city")}>
                  All landmarks
                </button>
              </fieldset>
              <label>
                <span>Empty land becomes</span>
                <select
                  value={sketch.wild ?? ""}
                  onChange={(e) =>
                    change({
                      ...sketch,
                      wild: e.target.value === "" ? undefined : Number(e.target.value),
                    })
                  }
                >
                  <option value="">Town</option>
                  {WILD_CHOICES.map((name) => (
                    <option key={name} value={zoneNumber(name)}>
                      {ZONE_LABELS[name]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="cos-slide">
                <span>
                  Mountains: {options.mountains === 0 ? "flat" : `${options.mountains}× as high`}
                </span>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={0.5}
                  value={options.mountains}
                  onChange={(e) => setOptions({ ...options, mountains: Number(e.target.value) })}
                />
              </label>
              <label className="cos-slide">
                <span>Size: {(sketch.width / 1000).toFixed(1)} km</span>
                <input
                  type="range"
                  min={800}
                  max={12_000}
                  step={200}
                  value={sketch.width}
                  onChange={(e) => {
                    const size = Number(e.target.value);
                    setSketch({ ...sketch, width: size, height: size });
                  }}
                />
              </label>
              <fieldset>
                <legend>Picture to trace</legend>
                <button type="button" onClick={() => images.current?.click()}>
                  {picture ? "Another picture…" : "Choose a picture…"}
                </button>
                {picture && (
                  <button type="button" onClick={() => setPicture(null)}>
                    Remove
                  </button>
                )}
              </fieldset>
              {picture && (
                <>
                  <label className="cos-slide">
                    <span>Picture is {(picture.width / 1000).toFixed(1)} km wide</span>
                    <input
                      type="range"
                      min={400}
                      max={12_000}
                      step={50}
                      value={picture.width}
                      onChange={(e) => setPicture({ ...picture, width: Number(e.target.value) })}
                    />
                  </label>
                  <label className="cos-slide">
                    <span>See-through</span>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={picture.see}
                      onChange={(e) => setPicture({ ...picture, see: Number(e.target.value) })}
                    />
                  </label>
                  <p className="cod-note">The picture stays in this browser. It is not saved.</p>
                </>
              )}
              <label className="cod-check">
                <input
                  type="checkbox"
                  checked={options.fillStreets}
                  onChange={(e) => setOptions({ ...options, fillStreets: e.target.checked })}
                />
                Fill big blocks with small streets
              </label>
              <label className="cod-check">
                <input
                  type="checkbox"
                  checked={options.windingRoads}
                  onChange={(e) => setOptions({ ...options, windingRoads: e.target.checked })}
                />
                Hairpins on steep roads
              </label>
              <label className="cod-check">
                <input
                  type="checkbox"
                  checked={options.roadblocks}
                  onChange={(e) => setOptions({ ...options, roadblocks: e.target.checked })}
                />
                Roadblocks at the edge
              </label>
              <fieldset>
                <legend>Buildings</legend>
                <button
                  type="button"
                  onClick={() => {
                    setSeed(`town-${Math.floor(Math.random() * 1e6)}`);
                    setStep("city");
                    setMore(false);
                  }}
                >
                  Other buildings
                </button>
              </fieldset>
              <fieldset>
                <legend>File</legend>
                <button type="button" onClick={save}>
                  Save
                </button>
                <button type="button" onClick={() => files.current?.click()}>
                  Open…
                </button>
              </fieldset>
            </div>
          )}
          <div className="cos-bottom">
            <button type="button" className="cod-main" onClick={() => setStep("city")}>
              Build the city
            </button>
          </div>
          <input
            ref={files}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) openFile(file);
            }}
          />
          <input
            ref={images}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) openPicture(file);
            }}
          />
        </section>

        {step === "city" && <CityPane sketch={sketch} options={options} seed={seed} />}
        {message && (
          <p className="cod-message" role="status">
            {message}
          </p>
        )}
      </main>
    </>
  );
}
