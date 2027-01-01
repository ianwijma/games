"use client";

/**
 * The map generator page. Left: what the map is (waits for Regenerate). Right: how you look at it
 * (at once). On a phone the same panels open from the buttons in the corners.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { encode } from "uqr";
import { type Camera, CityView, type Stats } from "../draw/index";
import { type Level, LevelError, levelFile, packLevel } from "../level/index";
import { mapPart, sameMap } from "../level/mapparts";
import { floorOf, landOn, type Storeys } from "../map/floors";
import { stepsOf } from "../map/generate";
import { leavingAt, Trips } from "../map/journey";
import { type FromLink, fromQuery, GENERATOR_VERSION, toQuery } from "../map/link";
import { PRESETS, type Preset } from "../map/presets";
import { MAP_SETTINGS, type Settings, type Value } from "../map/settings";
import { LOOK_SETTINGS } from "../map/settings/look";
import { BUILDING_STRIDE, type City, type Label, type Step } from "../map/types";
import { type Check, type Score, scoreMap } from "../score/score";
import { type Picked, StopBoard, stopAt } from "./board";
import { Buildings } from "./buildings";
import { Groups } from "./controls";
import { attachHands, limitZoom, zoomAt } from "./hands";
import { Icons } from "./icons";
import { FollowBar, type Followed, Lift } from "./lift";
import { Play } from "./play";
import { Menu, NamePopup, SurePopup } from "./popups";
import { Scores, type Tour, TourBar } from "./scores";
import {
  freeName,
  fromFile,
  isBuiltIn,
  isTaken,
  presetSettings,
  readMine,
  toFile,
  writeMine,
} from "./shelf";
import { FLIGHT_MS, flight, type SpeedResult, score } from "./speed";
import { readSpot, spotText } from "./spot";
import { newSeed, surprise } from "./surprise";
import { type Trip, TripPanel } from "./trip";
import { warningFor } from "./weight";
import type { FromWorker, Job } from "./worker";
import "./designer.css";

/** With more buildings than this the page would stand still for the score. */
const BIG_MAP = 40_000;

const isPhone = () => matchMedia("(pointer: coarse)").matches;
/** The panels slide over the map: the same width as in the style sheet. */
const isSmall = () => matchMedia("(max-width: 1000px)").matches;

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

function download(name: string, content: Blob) {
  const url = URL.createObjectURL(content);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Only secure pages get the clipboard. A page on the local network has to do it the old way.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    document.body.append(area);
    area.select();
    const done = document.execCommand("copy");
    area.remove();
    return done;
  }
}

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

/** What stays of a level next to its map. */
type Opened = Omit<Level, "city" | "code">;

/** What there is to know about a map before its first part comes in. */
interface Incoming {
  history: "push" | "keep";
  /** Show the whole map. If not, the camera stays where it is. */
  fit: boolean;
  islands: number;
  level: Opened | null;
}

function Code({ link }: { link: string }) {
  const qr = useMemo(() => {
    try {
      return encode(link, { ecc: "L", border: 2 });
    } catch {
      return null;
    }
  }, [link]);
  if (!qr) return <p className="cod-note">Too many changes for a QR code. Share a link instead.</p>;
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
  const [link, setLink] = useState<FromLink | null>(null);
  useEffect(() => setLink(fromQuery(window.location.search)), []);
  return <div className="cod-designer">{link && <Studio link={link} />}</div>;
}

/** What the page does when it lies over a lobby (row 294). It has no address of its own there. */
export interface FromLobby {
  /** The name of the world. */
  name: string;
  /** The preset its map is made from. Null: a map of your own. */
  preset: string | null;
  /** Takes the settings on the screen for that world. */
  onUse(settings: Settings): void;
  /** Leaves everything as it was. */
  onBack(): void;
}
/** In a lobby you only look at the map from above. So of the looks only what helps with that is left. */
const FROM_ABOVE = new Set([
  "show-names",
  "show-places",
  "show-transit",
  "show-zones",
  "time-of-day",
  "weather",
]);
const LOOKS_THERE = LOOK_SETTINGS.filter((s) => FROM_ABOVE.has(s.name));

/** The same page over a lobby: every setting on the left, less on the right, and no walking or driving. */
export function MapMaker({ settings, lobby }: { settings: Settings; lobby: FromLobby }) {
  const [link] = useState((): FromLink => {
    // Without traffic and people a big city is lighter to look at.
    const calm = { "show-cars": false, "show-people": false, "day-length": 0, "view-height": 0 };
    const own = { ...settings, ...calm };
    const { preset } = lobby;
    return { settings: own, generator: GENERATOR_VERSION, preset, code: null, unknown: [] };
  });
  return (
    <div className="cod-designer">
      <Studio link={link} lobby={lobby} />
    </div>
  );
}

function Studio({ link, lobby }: { link: FromLink; lobby?: FromLobby }) {
  const alone = lobby === undefined;
  const first = link.settings;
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
    link.generator === GENERATOR_VERSION || link.code
      ? null
      : "This link was made with another version of the generator, so the map can differ.",
  );
  /** Set when the generator no longer makes the map this link was made of. */
  const [drift, setDrift] = useState<{ was: string; now: string } | null>(null);
  const [fps, setFps] = useState(0);
  const [stats, setStats] = useState<Stats>({
    calls: 0,
    triangles: 0,
    things: 0,
    waiting: 0,
    alive: 0,
    living: 0,
  });
  const [result, setResult] = useState<SpeedResult | "running" | null>(null);
  const [labels, setLabels] = useState<Label[]>([]);
  const [mine, setMine] = useState(readMine);
  /** The preset these settings started from. They may have changed since. */
  const [chosen, setChosen] = useState<string | null>(
    () =>
      link.preset ??
      [...PRESETS, ...mine].find((p) => sameMap(presetSettings(p), first))?.name ??
      null,
  );
  const [popup, setPopup] = useState<"save" | "rename" | "delete" | "level" | null>(null);
  const [showCode, setShowCode] = useState(false);
  /** A map that may be too big for this device, waiting for a yes. */
  const [heavy, setHeavy] = useState<{
    warning: string;
    button: string;
    go: () => void;
  } | null>(null);
  /** The level that is on the screen. Null for a map that was made from the settings. */
  const [level, setLevel] = useState<Opened | null>(null);

  const [mapScore, setMapScore] = useState<Score | null>(null);
  /** The weak spots of one rule of the score, while someone looks at them. */
  const [tour, setTour] = useState<Tour | null>(null);
  /** The stop whose information board is open. */
  const [board, setBoard] = useState<Picked | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  /** What the camera stays with. */
  const [followed, setFollowed] = useState<Followed | null>(null);
  /** The floors of what is on the screen. Changes when you move over the map. */
  const [storeys, setStoreys] = useState<Storeys[]>([]);
  /** Somebody walks and drives around in the map. */
  const [playing, setPlaying] = useState(false);
  /** Somebody looks at the buildings one by one. */
  const [buildings, setBuildings] = useState(false);
  const stopPlaying = useCallback(() => setPlaying(false), []);
  /** Plans trips over this map. Made when someone plans the first one. */
  const trips = useRef<Trips | null>(null);
  /** What a tap on the map does: it opens a board, or fills in a trip. */
  const tapped = useRef<(x: number, y: number) => void>(() => {});

  const canvas = useRef<HTMLCanvasElement>(null);
  const names = useRef<HTMLDivElement>(null);
  const signs = useRef<HTMLCanvasElement>(null);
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
  const tourNow = useRef(tour);
  tourNow.current = tour;
  const tripNow = useRef(trip);
  tripNow.current = trip;
  const chosenNow = useRef(chosen);
  chosenNow.current = chosen;
  const levelNow = useRef(level);
  levelNow.current = level;
  const codeNow = useRef<string | undefined>(undefined);
  /** The map code in the link that opened this page, until the first map is there to compare. */
  const promised = useRef(link.code);
  const picker = useRef<HTMLInputElement>(null);
  const levelPicker = useRef<HTMLInputElement>(null);
  const spot = useRef<HTMLInputElement>(null);

  /**
   * The map on the screen as a link, with the look and the spot of this moment. `whole` leaves the
   * spot out, so it opens on the whole map.
   */
  const linkFor = useCallback((how: { changedOnly?: boolean; whole?: boolean } = {}) => {
    const v = view.current;
    const settings = { ...latest.current, ...(madeNow.current ?? {}) };
    if (v) {
      settings["view-x"] = how.whole ? 0 : Math.round(v.camera.x);
      settings["view-y"] = how.whole ? 0 : Math.round(v.camera.y);
      settings["view-height"] = how.whole ? 0 : Math.round(v.camera.height);
    }
    const query = toQuery(settings, {
      changedOnly: how.changedOnly,
      preset: chosenNow.current ?? undefined,
      code: codeNow.current,
    });
    return `${window.location.origin}${window.location.pathname}${query}`;
  }, []);

  /** Browsers allow only so many address changes per second, so wait for a pause. */
  const saveSoon = useCallback(() => {
    clearTimeout(saveTimer.current);
    // Over a lobby the address is the one of the room.
    if (!alone) return;
    saveTimer.current = setTimeout(() => window.history.replaceState(null, "", linkFor()), 350);
  }, [linkFor, alone]);

  /** Stops following. Says whether there was something to let go of. */
  const letGo = useCallback((): boolean => {
    const v = view.current;
    if (!v?.follow) return false;
    v.follow = null;
    setFollowed(null);
    saveSoon();
    return true;
  }, [saveSoon]);

  /** Takes in a new map part by part, in the place of the one that is there. */
  const receiver = useCallback(
    (settings: Settings, { history, fit, islands, level }: Incoming) => {
      const wanted = mapPart(settings);
      const total = islands * 2 + 1;
      let done = 0;
      let buildings = 0;
      letGo();
      setPlaying(false);
      setBuildings(false);
      return (v: CityView, step: Step, ms: number) => {
        v.add(step);
        done++;
        if (step.type === "coast") {
          if (fit) v.showAll();
          city.current = null;
          setLevel(level);
          setLabels([]);
          setMapScore(null);
          setTour(null);
          setBoard(null);
          setTrip(null);
          trips.current = null;
          setBusy({ text: "Laying the roads", part: done / total });
        } else if (step.type === "ground") {
          setLabels(v.labels);
          setBusy({ text: `Building island ${step.ground.index + 1}`, part: done / total });
        } else if (step.type === "built") {
          buildings += step.built.buildings.length / BUILDING_STRIDE;
          setBusy({ text: "Laying the roads", part: done / total });
        } else {
          city.current = v.city;
          setBusy(null);
          madeNow.current = wanted;
          codeNow.current = step.city.code;
          setMade(wanted);
          if (promised.current && promised.current !== step.city.code) {
            setDrift({ was: promised.current, now: step.city.code });
          }
          promised.current = null;
          // The new map can have fewer metro lines than the floor you were on.
          const floor = landOn(v.transit, latest.current);
          if (floor !== latest.current["show-level"]) {
            latest.current = { ...latest.current, "show-level": floor };
            setValues((s) => ({ ...s, "show-level": floor }));
          }
          setInfo({
            code: step.city.code,
            ms,
            islands: v.city?.islands.length ?? 0,
            buildings,
          });
          if (history === "push" && alone) window.history.pushState(null, "", linkFor());
          else saveSoon();
        }
      };
    },
    [linkFor, saveSoon, letGo, alone],
  );

  /** Starts a worker, in the place of the one that was busy. */
  const work = useCallback((job: Job, text: string, fail: (why: string) => void) => {
    worker.current?.terminate();
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    setBusy({ text, part: 0 });
    const stop = (why: string) => {
      w.terminate();
      setBusy(null);
      fail(why);
    };
    w.onerror = (e) => stop(e.message || "it is too big for this device");
    w.postMessage(job);
    return { w, stop };
  }, []);

  const make = useCallback(
    (settings: Settings, history: "push" | "keep", fit: boolean) => {
      const v = view.current;
      if (!v) return;
      const islands = Number(settings["island-count"]);
      const take = receiver(settings, { history, fit, islands, level: null });
      const { w, stop } = work({ make: settings }, "Drawing the coast", (why) =>
        setMessage(`The map could not be made: ${why}. Try fewer or smaller islands.`),
      );
      w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (worker.current !== w) return;
        if ("error" in data) return stop(data.error);
        if (!("step" in data)) return;
        take(v, data.step, data.ms);
        if (data.step.type === "done") w.terminate();
      };
    },
    [receiver, work],
  );
  /** The same, but it asks first when the map may be too big for this device. */
  const run = useCallback(
    (settings: Settings, history: "push" | "keep", fit: boolean) => {
      const warning = warningFor(settings, isPhone());
      if (!warning) return make(settings, history, fit);
      const go = () => make(settings, history, fit);
      setHeavy({ warning, button: "Make it anyway", go });
    },
    [make],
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
    const stop = attachHands(el, v, saveSoon, (x, y) => tapped.current(x, y), letGo);
    // The browser can take the graphics memory back at any moment. The map is still here, also one that is
    // only half made, so it goes on. If that fails: the address holds everything, and starting over
    // brings the same map back.
    const lost = (e: Event) => e.preventDefault();
    const restored = () => {
      try {
        v.revive();
      } catch {
        window.location.reload();
      }
    };
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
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
          setResult(score(t.frames));
        } else v.camera = flight(at, t.all, t.street);
      }
      last = now;
      v.look = latest.current;
      v.draw(now);
      count++;
      // Follows the camera, except while someone types in it.
      const field = spot.current;
      if (field && document.activeElement !== field) {
        const text = spotText(v.camera);
        if (field.value !== text) field.value = text;
      }
      if (now - looked > 200) {
        looked = now;
        const next = v.storeys();
        setStoreys((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
      }
      if (now - since > 500) {
        setFps(Math.round((count * 1000) / (now - since)));
        setStats(v.stats);
        // The clock goes on, and the slider goes with it.
        const hour = v.sky.readHour();
        if (hour !== latest.current["time-of-day"]) {
          latest.current = { ...latest.current, "time-of-day": hour };
          setValues((s) => ({ ...s, "time-of-day": hour }));
        }
        since = now;
        count = 0;
      }
      if (signs.current) {
        const now = latest.current;
        // Those icons stand for places on the street.
        const places = now["show-places"] !== false && floorOf(now) >= 0;
        const lines = now["show-transit"] === true;
        icons.draw(signs.current, v, {
          places,
          lines,
          signs: now["show-names"] !== false,
          tour: tourNow.current,
          trip: tripNow.current,
        });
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
              ([tx, ty, th]) => Math.abs(tx - x) < th + half && Math.abs(ty - y) < 30,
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
  }, [first, run, saveSoon, letGo]);

  // A trip is for when you leave now, so its times go on while you look at it.
  const planned = Boolean(trip?.journey);
  useEffect(() => {
    if (!planned) return;
    const timer = setInterval(() => {
      const v = view.current;
      if (!v) return;
      setTrip((t) => (t?.journey ? { ...t, journey: leavingAt(t.journey, v.clock) } : t));
    }, 1000);
    return () => clearInterval(timer);
  }, [planned]);

  // Back and forward in the browser are undo and redo.
  useEffect(() => {
    if (!alone) return;
    const back = () => {
      const { settings, preset } = fromQuery(window.location.search);
      setValues(settings);
      latest.current = settings;
      setChosen(preset);
      const v = view.current;
      const height = Number(settings["view-height"]);
      if (v && height > 0) {
        v.camera = { x: Number(settings["view-x"]), y: Number(settings["view-y"]), height };
      }
      // An address holds settings, never a level.
      const same = madeNow.current && !levelNow.current && sameMap(settings, madeNow.current);
      if (!same) run(settings, "keep", false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [run, alone]);

  const dirty = made !== null && !sameMap(values, made);
  useEffect(() => {
    // A map that needs a yes first waits for the button.
    if (!live || !dirty || warningFor(values, isPhone())) return;
    const timer = setTimeout(() => run(values, "keep", false), 160);
    return () => clearTimeout(timer);
  }, [live, dirty, values, run]);

  // The score of a normal map takes a blink. That of a very big one waits until someone asks for it.
  const scored = info !== null && (info.buildings < BIG_MAP || open.has("Score"));
  useEffect(() => {
    if (!scored || !info) return;
    const timer = setTimeout(() => {
      if (city.current && madeNow.current) setMapScore(scoreMap(city.current, madeNow.current));
    }, 300);
    return () => clearTimeout(timer);
  }, [scored, info]);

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
    promised.current = null;
    setDrift(null);
    run(settings, "push", fit);
  };
  /** The address and the list both say which preset it is, so both change together. */
  const choose = (name: string | null) => {
    chosenNow.current = name;
    setChosen(name);
  };
  const loadPreset = (preset: Preset, fit = true) => {
    choose(preset.name);
    const seed = lobby && values.seed !== undefined && { seed: values.seed };
    go({ ...values, ...mapPart(presetSettings(preset)), ...seed }, fit);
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
  /** On the street in the middle of the screen, or in downtown when you look from far away. */
  const startPlaying = () => {
    const v = view.current;
    if (!v) return;
    letGo();
    if (v.camera.height > 700) v.camera = nearestStreet() ?? v.camera;
    // From below the ground there is no street to walk on.
    if (floorOf(values) < 0) change("show-level", "all");
    [setBoard, setTrip, setTour, setPanel].forEach((close) => {
      close(null);
    });
    setBuildings(false);
    setPlaying(true);
  };
  const lookAt = (camera: Camera | null) => {
    letGo();
    if (camera && view.current) view.current.camera = camera;
    saveSoon();
  };
  const goOnTour = (check: Check, at: number) => {
    const v = view.current;
    const s = check.spots[at];
    if (!v || !s) return;
    lookAt({ x: s.x, y: s.y, height: limitZoom(v, s.height ?? 450) });
    setTour({ check, at });
    setPanel(null);
  };
  /** Looks at a piece of the map in the part of the screen that no board covers. */
  const lookBeside = (x: number, y: number, wide: number, high: number) => {
    const v = view.current;
    if (!v) return;
    const { clientWidth: w, clientHeight: h } = v.canvas;
    // A phone has the upper part left, a big screen what lies to the right of the board.
    const [freeW, freeH] = isSmall() ? [w, h * 0.38] : [w - 440, h];
    const height = limitZoom(v, Math.max((high * h) / (freeH - 70), (wide * h) / (freeW - 60)));
    const scale = height / h;
    const [offX, offY] = isSmall() ? [0, (h - freeH) / 2] : [-(w - freeW) / 2, 0];
    lookAt({ x: x + offX * scale, y: y + offY * scale, height });
  };
  const goToStop = (picked: Picked) => {
    const v = view.current;
    const s = v?.transit[picked.island]?.stops[picked.stop];
    if (!v || !s) return;
    // As far away as it is now, but out from under the board.
    const { height } = v.camera;
    lookAt({ x: s.x, y: s.y + (isSmall() ? height * 0.31 : 0), height });
    setBoard(picked);
  };
  const plan = (next: Trip) => {
    const [c, v] = [city.current, view.current];
    if (!c || !v) return;
    setBoard(null);
    if (!next.from || !next.to) {
      setTrip({ ...next, journey: undefined });
      return;
    }
    trips.current ??= new Trips(c, v.timetable);
    const journey = trips.current.plan(next.from, next.to, v.clock);
    setTrip({ ...next, journey });
    if (!journey) return;
    const box = [Infinity, -Infinity, Infinity, -Infinity] as [number, number, number, number];
    for (const leg of journey.legs) {
      for (const path of leg.kind === "walk" ? [leg.path] : leg.paths) {
        for (let i = 0; i < path.length; i += 2) {
          box[0] = Math.min(box[0], path[i] as number);
          box[1] = Math.max(box[1], path[i] as number);
          box[2] = Math.min(box[2], path[i + 1] as number);
          box[3] = Math.max(box[3], path[i + 1] as number);
        }
      }
    }
    const [x0, x1, y0, y1] = box;
    lookBeside((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0);
  };
  tapped.current = (px, py) => {
    const v = view.current;
    // Only once the whole map is there: the board shows the island too.
    if (!v || !city.current || !alone) return;
    // On something that moves: the camera goes with it. Up close a finger can be anywhere on it.
    const reach = Math.max(18, (6 * v.canvas.clientHeight) / v.camera.height);
    const ride = trip ? null : v.rideUnder(px, py, reach);
    if (ride) {
      v.follow = ride;
      setBoard(null);
      setTour(null);
      setFollowed(v.rideTitle(ride));
      return;
    }
    const found = stopAt(v, px, py, latest.current["show-transit"] === true);
    if (trip) {
      const s = found && v.transit[found.island]?.stops[found.stop];
      const [x, y] = v.toMap(px, py);
      const spot = s ? { x: s.x, y: s.y, name: s.name } : { x, y };
      const other = trip.next === "from" ? "to" : "from";
      // With both known, the next tap changes where you want to go.
      const next = trip[other] ? "to" : other;
      plan({ ...trip, [trip.next]: spot, next });
    } else if (found) {
      // On a big screen the board lies beside the stop, so the map stays where it is.
      if (isSmall()) goToStop(found);
      else setBoard(found);
    }
  };
  const goToSpot = () => {
    const v = view.current;
    if (!v || !spot.current) return;
    const wanted = readSpot(spot.current.value, v.camera);
    if (!wanted) {
      setMessage("Type a spot like 300, -200, 180, or paste a link.");
      return;
    }
    lookAt({ ...wanted, height: limitZoom(v, wanted.height) });
    spot.current.blur();
    setPanel(null);
  };
  const zoom = (factor: number) => {
    const v = view.current;
    if (v) zoomAt(v, factor, v.canvas.clientWidth / 2, v.canvas.clientHeight / 2);
    saveSoon();
  };
  const showAll = () => {
    letGo();
    view.current?.showAll();
    saveSoon();
  };

  const startTest = () => {
    const v = view.current;
    if (!v) return;
    letGo();
    const back = { ...v.camera };
    v.showAll();
    const all = { ...v.camera, height: limitZoom(v, v.camera.height) };
    const street = nearestStreet();
    if (!street) return;
    setResult("running");
    setPanel(null);
    test.current = { start: 0, frames: [], all, street, back };
  };

  const share = async (whole: boolean) => {
    const url = linkFor({ whole });
    window.history.replaceState(null, "", linkFor());
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: "Crime or Die map", url });
        return;
      } catch (e) {
        // Closing the share sheet is not a problem; anything else falls back to copying.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    const what = whole ? "Link to the whole map" : "Link to this spot";
    setMessage(
      (await copy(url)) ? `${what} copied.` : "Could not copy. The link is in the address bar.",
    );
  };
  const saveImage = () => {
    const v = view.current;
    if (!v) return;
    // The picture only exists right after drawing.
    v.settle();
    v.draw(performance.now());
    v.canvas.toBlob((blob) => {
      if (blob) download(`crime-or-die-${values.seed}.png`, blob);
    });
  };

  const boardIsland = board && city.current?.islands[board.island];
  const changes = made ? MAP_SETTINGS.filter((m) => made[m.name] !== values[m.name]).length : 0;
  const all = [...PRESETS, ...mine];
  const current = all.find((p) => p.name === chosen);
  const own = current !== undefined && mine.includes(current);
  // In a lobby every world has a seed of its own, so that is no change.
  const from = current && { ...presetSettings(current), ...(lobby && { seed: values.seed ?? "" }) };
  const altered = from !== undefined && !sameMap(from, values);
  const nameless = alone ? "Your own settings" : "Custom";
  const title = current ? `${current.name}${altered ? " (changed)" : ""}` : nameless;
  const levelTitle = level && `Level: ${level.name}`;

  /** Keeps the list of own presets, and says so when the browser will not. */
  const keep = (list: Preset[], done: string) => {
    setMine(list);
    setMessage(
      writeMine(list)
        ? done
        : "This browser does not keep presets. Use Export to save it as a file.",
    );
    // At once: the old name in the address no longer means anything.
    if (alone) window.history.replaceState(null, "", linkFor());
  };
  const savePreset = (name: string) => {
    const others = mine.filter((p) => !isTaken(p.name, [{ name, settings: {} }]));
    choose(name);
    keep([...others, { name, settings: mapPart(values) }], `Saved as ${name}.`);
  };
  const renamePreset = (name: string) => {
    choose(name);
    keep(
      mine.map((p) => (p === current ? { ...p, name } : p)),
      `Renamed to ${name}.`,
    );
  };
  const deletePreset = () => {
    choose(null);
    keep(
      mine.filter((p) => p !== current),
      `${current?.name} deleted. Its settings are still on the screen.`,
    );
  };
  const exportPreset = () => {
    const file = toFile({ name: current?.name ?? String(values.seed), settings: values });
    download(file.name, new Blob([file.text], { type: "application/json" }));
  };
  const importPreset = async (file: File) => {
    // A preset is a few kilobytes; anything big is another file.
    const found = file.size < 1_000_000 ? fromFile(await file.text()) : null;
    if (!found) {
      setMessage(`${file.name} is not a Crime or Die preset.`);
      return;
    }
    const preset = { name: freeName(found.name, mine), settings: found.settings };
    keep([...mine, preset], `Imported as ${preset.name}.`);
    loadPreset(preset);
  };

  /** Its settings come along in the panel, but the map does not follow them. */
  const showLevel = async (w: Worker, { city: whole, code: _, ...about }: Level, ms: number) => {
    const settings = { ...latest.current, ...mapPart(about.settings) };
    setValues(settings);
    latest.current = settings;
    // These belong to this map, so nothing waits for Regenerate.
    setMade(mapPart(settings));
    choose(null);
    promised.current = null;
    setDrift(null);
    const { length: islands } = whole.islands;
    const take = receiver(settings, { history: "push", fit: true, islands, level: about });
    for (const step of stepsOf(whole)) {
      // Another map was asked for, or the page is closing.
      if (worker.current !== w || !view.current) return;
      take(view.current, step, ms);
      // Room for a picture in between.
      await new Promise((next) => setTimeout(next, 0));
    }
  };
  /** The map that is there stays, until the file turns out to be a level. */
  const openLevel = (file: File) => {
    const { w, stop } = work({ open: file }, "Opening the level", (why) =>
      setMessage(`${file.name}: ${why}`),
    );
    w.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (worker.current !== w) return;
      if ("error" in data) return stop(data.error);
      w.terminate();
      if (!("level" in data)) return;
      const go = () => showLevel(w, data.level, data.ms);
      const warning = warningFor(data.level.settings, isPhone());
      if (!warning) return go();
      setBusy(null);
      setHeavy({ warning, button: "Open it anyway", go });
    };
    setPanel(null);
  };
  const saveLevel = async (name: string) => {
    const whole = city.current;
    if (!whole || !made) {
      setMessage("This map is not finished. Press Regenerate first.");
      return;
    }
    setMessage("Saving the level…");
    try {
      const bytes = await packLevel(whole, { settings: made, ...level, name });
      const file = levelFile(name);
      download(file, new Blob([bytes as BlobPart], { type: "application/octet-stream" }));
      setMessage(`Saved as ${file}, ${(bytes.length / 1e6).toFixed(1)} MB.`);
    } catch (error) {
      setMessage(
        error instanceof LevelError ? error.message : "This browser cannot save a map as a level.",
      );
    }
  };
  const noLink = "Not for a level: send its file";
  const locked = "Built-in presets stay as they are";
  const back = lobby && (
    <button type="button" onClick={lobby.onBack}>
      Back
    </button>
  );
  const use = lobby && (
    // One button stands out: this one, or Regenerate when there are changes that are not on the map yet.
    <button
      type="button"
      className={changes === 0 ? "cod-main" : undefined}
      onClick={() => lobby.onUse(values)}
    >
      Use this map
    </button>
  );
  const regenerate = busy ? (
    <button
      type="button"
      className="cod-main"
      onClick={() => {
        worker.current?.terminate();
        worker.current = null;
        setBusy(null);
        setMessage("Stopped.");
      }}
    >
      Stop
    </button>
  ) : (
    <button
      type="button"
      className={alone || changes > 0 ? "cod-main" : undefined}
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
          <span>{levelTitle ?? (current ? title : String(values.seed))}</span>
          <span aria-hidden="true">{panel === "file" ? "▴" : "▾"}</span>
        </button>
        <div className="cod-file" data-open={panel === "file" || undefined}>
          {back && <span className="cod-wide-only">{back}</span>}
          <strong className="cod-title">{lobby?.name ?? "Crime or Die map"}</strong>
          <div className="cod-preset">
            <label className="cod-field">
              <span>Preset</span>
              <select
                value={current?.name ?? ""}
                onChange={(e) => {
                  const p = all.find((q) => q.name === e.target.value);
                  if (p) loadPreset(p);
                }}
              >
                {!current && <option value="">{levelTitle ?? title}</option>}
                <optgroup label="Built-in">
                  {PRESETS.filter((p) => !p.like).map((p) => (
                    <option key={p.name} value={p.name}>
                      {p === current ? title : p.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="In the style of">
                  {PRESETS.filter((p) => p.like).map((p) => (
                    <option key={p.name} value={p.name}>
                      {p === current ? title : `${p.name} (${p.like})`}
                    </option>
                  ))}
                </optgroup>
                {mine.length > 0 && (
                  <optgroup label="Yours">
                    {mine.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p === current ? title : p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <Menu
              label="Preset options"
              className="cod-dots"
              items={[
                {
                  label: "Save…",
                  note: "Keep these settings under a name",
                  onPick: () => setPopup("save"),
                },
                {
                  label: "Rename…",
                  note: own ? undefined : locked,
                  disabled: !own,
                  onPick: () => setPopup("rename"),
                },
                {
                  label: "Reset",
                  note: `Back to ${current?.name ?? "Dusk City"}`,
                  disabled: current !== undefined && !altered,
                  onPick: () => loadPreset(current ?? (PRESETS[0] as Preset), false),
                },
                { label: "Export", note: "Save as a file", onPick: exportPreset },
                {
                  label: "Import…",
                  note: "Open a preset file",
                  onPick: () => picker.current?.click(),
                },
                {
                  label: "Delete…",
                  note: own ? undefined : locked,
                  disabled: !own,
                  onPick: () => setPopup("delete"),
                },
              ]}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="5" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="12" cy="19" r="2" />
              </svg>
            </Menu>
            <input
              ref={picker}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                // Emptied, so the same file can be picked again.
                e.target.value = "";
                if (file) importPreset(file);
              }}
            />
          </div>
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
            onClick={() => {
              choose(null);
              go(surprise(values, locks), true);
            }}
          >
            Surprise me
          </button>
          <span className="cod-wide-only">{regenerate}</span>
          <span className="cod-space" />
          {use && <span className="cod-wide-only">{use}</span>}
          {alone && (
            <>
              <button type="button" aria-expanded={showCode} onClick={() => setShowCode(!showCode)}>
                QR code
              </button>
              <button type="button" onClick={saveImage}>
                Save image
              </button>
              <Menu
                className="cod-main"
                items={[
                  {
                    label: "Link to this spot",
                    note: level ? noLink : "Opens exactly where you look now",
                    disabled: level !== null,
                    onPick: () => share(false),
                  },
                  {
                    label: "Link to the whole map",
                    note: level ? noLink : "Opens with everything in view",
                    disabled: level !== null,
                    onPick: () => share(true),
                  },
                  {
                    label: "Save as level…",
                    note: "This map, in a file, for good",
                    disabled: !info || busy !== null,
                    onPick: () => setPopup("level"),
                  },
                  {
                    label: "Open level…",
                    note: "A .codmap file",
                    disabled: busy !== null,
                    onPick: () => levelPicker.current?.click(),
                  },
                ]}
              >
                Share or save ▾
              </Menu>
            </>
          )}
          <input
            ref={levelPicker}
            // No `accept`: a phone does not know this kind of file, and would let you pick none at all.
            type="file"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Emptied, so the same file can be picked again.
              e.target.value = "";
              if (file) openLevel(file);
            }}
          />
          {showCode && (
            <div className="cod-code">
              {level ? (
                <p className="cod-note">A level does not fit in a QR code. Send the file.</p>
              ) : (
                <>
                  <Code link={linkFor({ changedOnly: true })} />
                  <p className="cod-note">Point your phone's camera here to open this spot.</p>
                </>
              )}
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
          <p className="cod-note">
            {level
              ? "A level does not follow its settings. Regenerate makes a new map from them."
              : "Press Regenerate to apply."}
          </p>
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
        </div>
        <div className="cod-narrow-only cod-foot">{regenerate}</div>
      </aside>

      <main className="cod-map">
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label="The map. Drag to move, scroll or pinch to zoom."
        />
        <div className="cod-signs" aria-hidden="true">
          <canvas ref={signs} />
        </div>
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
          {alone && (
            <>
              <button type="button" onClick={() => lookAt(nearestStreet())}>
                Street
              </button>
              <button
                type="button"
                title="Look below the street, at the stations of the metro"
                aria-pressed={floorOf(values) < 0}
                disabled={!info}
                onClick={() => change("show-level", floorOf(values) < 0 ? "all" : "metro")}
              >
                Metro
              </button>
              <button
                type="button"
                title="Plan a trip by foot, bus, tram, train and metro"
                aria-pressed={trip !== null}
                disabled={!info || busy !== null}
                onClick={() => {
                  setBoard(null);
                  setTrip(trip ? null : { from: null, to: null, next: "from" });
                }}
              >
                Trip
              </button>
              <button
                type="button"
                title="Look at every building up close, also from the inside"
                aria-pressed={buildings}
                disabled={!info || busy !== null}
                onClick={() => {
                  setTour(null);
                  if (floorOf(values) < 0) change("show-level", "all");
                  setBuildings(!buildings);
                }}
              >
                Buildings
              </button>
              <button
                type="button"
                title="Walk around, steal a car and drive it"
                disabled={!info || busy !== null}
                onClick={startPlaying}
              >
                Play
              </button>
            </>
          )}
        </div>
        {playing && view.current && <Play view={view.current} onStop={stopPlaying} />}
        {buildings && !playing && view.current && (
          <Buildings view={view.current} onClose={() => setBuildings(false)} />
        )}
        {info && alone && (
          <Lift
            storeys={storeys}
            value={String(values["show-level"])}
            onChange={(value) => change("show-level", value)}
          />
        )}
        {followed && <FollowBar ride={followed} onStop={letGo} />}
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
                {mapScore && ` · score ${mapScore.total}`}
              </span>
            )
          )}
        </div>
        <div className="cod-narrow-only cod-bottom">
          {back}
          {/* With changes that are not on the map yet, making it comes first. */}
          {lobby && changes === 0 && !busy ? use : regenerate}
        </div>
        {board && boardIsland && (
          <StopBoard
            // A board of its own per stop, so it opens on its first line again.
            key={`${board.island} ${board.stop}`}
            island={boardIsland}
            stop={board.stop}
            onStop={(stop) => goToStop({ island: board.island, stop })}
            onTrip={(end) => {
              const s = boardIsland.transit.stops[board.stop];
              if (!s) return;
              const spot = { x: s.x, y: s.y, name: s.name };
              const none = { from: null, to: null };
              plan({ ...none, [end]: spot, next: end === "from" ? "to" : "from" });
            }}
            onClose={() => setBoard(null)}
          />
        )}
        {trip && city.current && (
          <TripPanel
            trip={trip}
            islands={city.current.islands}
            onNext={(next) => setTrip({ ...trip, next })}
            onSwap={() =>
              plan({ from: trip.to, to: trip.from, next: trip.next === "from" ? "to" : "from" })
            }
            onLeg={(leg) => {
              const { from, to } = leg;
              const [wide, high] = [Math.abs(from.x - to.x), Math.abs(from.y - to.y)];
              const least = 260;
              const [x, y] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
              lookBeside(x, y, Math.max(wide, least), Math.max(high, least));
            }}
            onClose={() => setTrip(null)}
          />
        )}
        {tour && (
          <TourBar
            tour={tour}
            onGo={(at) => (at === null ? setTour(null) : goOnTour(tour.check, at))}
          />
        )}
        {(drift || message) && (
          <div className="cod-message" role="status">
            {drift ? (
              <>
                <p>
                  <strong>This map has changed since the link was made.</strong> The generator now
                  makes another map from the same settings: {drift.was} became {drift.now}.
                </p>
                <button type="button" onClick={() => setDrift(null)}>
                  OK
                </button>
              </>
            ) : (
              message
            )}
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
          {alone && (
            <form
              className="cod-spot"
              onSubmit={(e) => {
                e.preventDefault();
                goToSpot();
              }}
            >
              <label htmlFor="cod-spot">Where you look: x, y, height</label>
              <input
                id="cod-spot"
                ref={spot}
                type="text"
                autoComplete="off"
                spellCheck={false}
                onFocus={(e) => e.target.select()}
              />
              <button type="submit">Go</button>
              <button
                type="button"
                onClick={async () => {
                  const text = view.current ? spotText(view.current.camera) : "";
                  setMessage((await copy(text)) ? `${text} copied.` : `Could not copy: ${text}`);
                }}
              >
                Copy
              </button>
            </form>
          )}
          <section className="cod-group">
            <h3>
              <button
                type="button"
                aria-expanded={open.has("Score")}
                onClick={() => toggleGroup("Score")}
              >
                <span>Score</span>
                {mapScore && <span className="cod-count">{mapScore.total}</span>}
                <span aria-hidden="true">{open.has("Score") ? "−" : "+"}</span>
              </button>
            </h3>
            {open.has("Score") && <Scores score={mapScore} onShow={(c) => goOnTour(c, 0)} />}
          </section>
          <Groups
            settings={alone ? LOOK_SETTINGS : LOOKS_THERE}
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
                <dt>Cars and people</dt>
                <dd>
                  {stats.alive}, in {stats.living.toFixed(1)} ms
                </dd>
                {info && (
                  <>
                    <dt>Islands</dt>
                    <dd>{info.islands}</dd>
                    <dt>Buildings</dt>
                    <dd>{info.buildings.toLocaleString("en")}</dd>
                    <dt>{level ? "Time to open" : "Time to make"}</dt>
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

      {heavy && (
        <SurePopup
          title="A very big map"
          text={heavy.warning}
          button={heavy.button}
          onDone={heavy.go}
          onClose={() => setHeavy(null)}
        />
      )}
      {popup === "save" && (
        <NamePopup
          title="Save preset"
          start={own ? (current?.name ?? "") : ""}
          check={(name) =>
            isBuiltIn(name)
              ? { problem: "A built-in preset has that name.", button: "Save" }
              : { button: isTaken(name, mine) ? "Replace" : "Save" }
          }
          onDone={savePreset}
          onClose={() => setPopup(null)}
        />
      )}
      {popup === "level" && (
        <NamePopup
          title="Save as level"
          start={level?.name ?? current?.name ?? String(values.seed)}
          check={() => ({ button: "Save" })}
          onDone={saveLevel}
          onClose={() => setPopup(null)}
        />
      )}
      {popup === "rename" && current && (
        <NamePopup
          title={`Rename ${current.name}`}
          start={current.name}
          check={(name) => ({
            problem: isTaken(
              name,
              mine.filter((p) => p !== current),
            )
              ? "Another preset has that name."
              : undefined,
            button: "Rename",
          })}
          onDone={renamePreset}
          onClose={() => setPopup(null)}
        />
      )}
      {popup === "delete" && current && (
        <SurePopup
          title={`Delete ${current.name}?`}
          text="It is gone from this browser for good. Export it first if you may want it back."
          button="Delete"
          onDone={deletePreset}
          onClose={() => setPopup(null)}
        />
      )}
    </>
  );
}
