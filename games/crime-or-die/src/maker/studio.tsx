/**
 * The page of the map maker, with all that it remembers. Every state, every ref and every effect is in here, because the order of the
 * effects counts: that is the order in which they begin, and in which they end when somebody leaves. What is on the screen is in the files
 * beside it, and gets what it needs from here. A map comes in through `receiver`, a picture is drawn by `loop.ts`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { attachHands, limitZoom, zoomAt } from "../designer/hands";
import { Play } from "../designer/play";
import { type Camera, CityView, type Stats } from "../draw/index";
import type { Given } from "../draw/lister";
import { Slices } from "../draw/slices";
import type { Level } from "../level/index";
import { mapPart, sameMap } from "../level/mapparts";
import { warningFor } from "../level/weight";
import { wishesOf } from "../map/farislands";
import { floorOf, landOn, type Storeys } from "../map/floors";
import { stepsOf } from "../map/generate";
import { leavingAt, Trips } from "../map/journey";
import { type FromLink, fromQuery, isOurs, toQuery } from "../map/link";
import { PRESETS, type Preset } from "../map/presets";
import { MAP_SETTINGS, type Settings, type Value } from "../map/settings";
import { LOOK_SETTINGS } from "../map/settings/look";
import { BUILDING_STRIDE, type City, type Label, type Step } from "../map/types";
import type { Answer, Job } from "../room/cityworker";
import { helper } from "../room/helper";
import type { FromLobby } from "../room/lobbymaker";
import type { Check, Score } from "../score/common";
import { scoreInBites } from "../score/score";
import { Asks } from "./asks";
import { Bar } from "./bar";
import { type Picked, stopAt } from "./board";
import { Boards } from "./boards";
import { copy, download, isPhone, isSmall } from "./browser";
import { Buildings } from "./buildings";
import { besideTheBoard, boxOf, streetNear } from "./camera";
import { FollowBar, type Followed, Lift } from "./lift";
import { startLoop } from "./loop";
import { backButton, makeButton, takeButton } from "./mainbuttons";
import { MapButtons, Message, Names, Status } from "./onmap";
import { saveAsLevel, shareLink } from "./out";
import { chosenOf, ownPresets } from "./ownpresets";
import { LookPanel, MapPanel } from "./panels";
import type { Tour } from "./scores";
import { presetSettings, readMine, writeMine } from "./shelf";
import type { SpeedResult } from "./speed";
import { readSpot, spotText } from "./spot";
import type { Trip } from "./trip";
import type { Asked, Busy, Heavy, Info, Opened, Panel, TestFlight } from "./types";

/** With more buildings than this the page would stand still for the score. */
const BIG_MAP = 40_000;
/** Metres round the rough coasts for the islands without a bridge, that are not there yet: about what they take in most cities. */
const FAR_ROOM = 1000;
/** Until the first picture is half a second old. */
const NO_STATS: Stats = { calls: 0, triangles: 0, things: 0, waiting: 0, alive: 0, living: 0 };

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/** The set with this key put in, or taken out when it was there. */
function flip(set: Set<string>, key: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(key)) next.add(key);
  return next;
}

/** What there is to know about a map before its first part comes in. */
interface Incoming {
  history: "push" | "keep";
  /** Show the whole map. If not, the camera stays where it is. */
  fit: boolean;
  islands: number;
  level: Opened | null;
}

export function Studio({ link, lobby }: { link: FromLink; lobby?: FromLobby }) {
  const alone = lobby === undefined;
  const first = link.settings;
  const [values, setValues] = useState(first);
  const [made, setMade] = useState<Settings | null>(null);
  const [locks, setLocks] = useState(() => new Set<string>());
  const [open, setOpen] = useState(
    () => new Set(["Islands", "Main roads", "Show", "Light", "Speed"]),
  );
  const [panel, setPanel] = useState<Panel>(null);
  const [find, setFind] = useState("");
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [message, setMessage] = useState<string | null>(
    isOurs(link.maker) || link.code
      ? null
      : "This link was made with another version of the generator, so the map can differ.",
  );
  /** Set when the generator no longer makes the map this link was made of. */
  const [drift, setDrift] = useState<{ was: string; now: string } | null>(null);
  const [fps, setFps] = useState(0);
  const [stats, setStats] = useState(NO_STATS);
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
  const [popup, setPopup] = useState<Asked>(null);
  const [showCode, setShowCode] = useState(false);
  const [heavy, setHeavy] = useState<Heavy | null>(null);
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
  /** Drops what the helper does for this page. Another one for every job, so it also says which job that is. */
  const drop = useRef(() => {});
  /** The parts of a map that came in, and are not in the view yet. */
  const comes = useRef(new Slices());
  const city = useRef<City | null>(null);
  const test = useRef<TestFlight | null>(null);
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
      /** Where the camera shows all of the rough coasts: as this put it there, and as the button All does. */
      let fitted: Camera[] = [];
      const isThere = (v: CityView, step: Step, ms: number) => {
        const isRough = step.type === "coast" && step.rough === true;
        if (!isRough) done++;
        if (step.type === "coast") {
          // Did somebody move over the rough ones, then it stays where they went.
          const { x, y, height } = v.camera;
          const stays = fitted.some((c) => c.x === x && c.y === y && c.height === height);
          if (fit && (stays || fitted.length === 0)) v.showAll();
          if (fit && isRough) {
            const all = { ...v.camera };
            const { x0, y0, x1, y1 } = v.bounds;
            const more = wishesOf(settings).length > 0 ? FAR_ROOM : 0;
            v.showAll({ x0: x0 - more, y0: y0 - more, x1: x1 + more, y1: y1 + more });
            fitted = [all, { ...v.camera }];
          }
          city.current = null;
          setLevel(level);
          setLabels([]);
          setMapScore(null);
          setTour(null);
          setBoard(null);
          setTrip(null);
          trips.current = null;
          if (!isRough) setBusy({ text: "Laying the roads", part: done / total });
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
      // A bit at a time, and each part behind the one before it, so the page stays smooth.
      return (v: CityView, step: Step, given: Given | undefined, ms: number) =>
        comes.current.add(v.adds(step, given), () => isThere(v, step, ms));
    },
    [linkFor, saveSoon, letGo, alone],
  );

  /** Asks the helper, in the place of what this page asked before. */
  const work = useCallback(
    <J extends Job>(
      job: J,
      text: string,
      hears: (answer: Answer<J>) => void,
      fail: (why: string) => void,
    ) => {
      drop.current();
      setBusy({ text, part: 0 });
      const stop = helper.ask(job, hears, (why) => {
        // What is still on its way in would say that it is busy again, and then that never ends.
        comes.current.stop();
        setBusy(null);
        fail(why || "it is too big for this device");
      });
      drop.current = () => {
        stop();
        comes.current.stop();
      };
    },
    [],
  );

  const make = useCallback(
    (settings: Settings, history: "push" | "keep", fit: boolean) => {
      const v = view.current;
      if (!v) return;
      const islands = Number(settings["island-count"]);
      const take = receiver(settings, { history, fit, islands, level: null });
      work(
        { make: settings, with: "lists", rough: true },
        "Drawing the coast",
        ({ step, given, ms }) => take(v, step, given, ms),
        (why) => setMessage(`The map could not be made: ${why}. Try fewer or smaller islands.`),
      );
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

  // --- The effects, in their order ---

  useEffect(() => helper.stay(), []);
  useEffect(() => {
    if (playing) helper.plays();
  }, [playing]);

  // The canvas, the first map and the drawing loop. Runs once.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let v: CityView;
    const fails = (e: unknown) => setMessage(e instanceof Error ? e.message : String(e));
    try {
      v = new CityView(el);
    } catch (e) {
      fails(e);
      return;
    }
    v.canDraw().catch(fails);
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
    const restored = async () => {
      try {
        v.revive();
        await v.canDraw();
      } catch {
        window.location.reload();
      }
    };
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
    const stopLoop = startLoop(v, {
      ...{ latest, test, tour: tourNow, trip: tripNow, spot, signs, names },
      ...{ setResult, setStoreys, setFps, setStats, setValues },
    });
    return () => {
      stopLoop();
      stop();
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
      drop.current();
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
    const slices = new Slices();
    const timer = setTimeout(() => {
      const [scores, by] = [city.current, madeNow.current];
      if (scores && by) slices.add(scoreInBites(scores, by), setMapScore);
    }, 300);
    return () => {
      clearTimeout(timer);
      slices.stop();
    };
  }, [scored, info]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 7000);
    return () => clearTimeout(timer);
  }, [message]);

  // --- What somebody does ---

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

  const nearestStreet = (): Camera | null =>
    view.current && city.current ? streetNear(view.current, city.current) : null;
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
    if (v) lookAt(besideTheBoard(v, x, y, wide, high));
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
    const [x0, x1, y0, y1] = boxOf(journey);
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
  const copySpot = async () => {
    const text = view.current ? spotText(view.current.camera) : "";
    setMessage((await copy(text)) ? `${text} copied.` : `Could not copy: ${text}`);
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
    const done = await shareLink(url, whole ? "Link to the whole map" : "Link to this spot");
    if (done) setMessage(done);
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

  const changes = made ? MAP_SETTINGS.filter((m) => made[m.name] !== values[m.name]).length : 0;
  const preset = chosenOf(chosen, mine, values, alone);
  const { current, own } = preset;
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
  const presets = ownPresets({
    ...{ mine, current, values, choose, keep },
    ...{ say: setMessage, load: loadPreset },
  });

  /**
   * Its settings come along in the panel, but the map does not follow them. Gives back what takes in the next part, with what the helper
   * made for it.
   */
  const showLevel = ({ city: whole, code: _, ...about }: Level, ms: number) => {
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
    const steps = stepsOf(whole);
    return (given: Given) => {
      const { value: step } = steps.next();
      if (step && view.current) take(view.current, step, given, ms);
    };
  };
  /** The map that is there stays, until the file turns out to be a level. */
  const openLevel = (file: File) => {
    let takes: ReturnType<typeof showLevel> | null = null;
    /** What came while they still think about it. */
    const waits: Given[] = [];
    const opened = (answer: Answer<{ open: Blob; with: "lists" }>) => {
      if ("given" in answer) {
        if (takes) takes(answer.given);
        else waits.push(answer.given);
        return;
      }
      const { level, ms } = answer;
      // This very job. When they say yes the page can have asked for another map already.
      const asked = drop.current;
      const go = () => {
        if (drop.current !== asked || !view.current) return;
        takes = showLevel(level, ms);
        for (const given of waits.splice(0)) takes(given);
      };
      const warning = warningFor(level.settings, isPhone());
      if (!warning) return go();
      setBusy(null);
      // Meanwhile the helper makes what it is drawn with, and that is the most of it. After a no nobody needs it.
      const no = () => {
        if (!takes && drop.current === asked) asked();
      };
      setHeavy({ warning, button: "Open it anyway", go, no });
    };
    const fails = (why: string) => {
      // It can break while they still think about it. After a yes only half of that map would come.
      setHeavy((asks) => (asks?.no ? null : asks));
      setMessage(`${file.name}: ${why}`);
    };
    work({ open: file, with: "lists" }, "Opening the level", opened, fails);
    setPanel(null);
  };
  const saveLevel = async (name: string) => {
    const whole = city.current;
    if (!whole || !made) {
      setMessage("This map is not finished. Press Regenerate first.");
      return;
    }
    setMessage("Saving the level…");
    setMessage(await saveAsLevel(whole, made, level, name));
  };
  const stopMaking = () => {
    drop.current();
    drop.current = () => {};
    setBusy(null);
    setMessage("Stopped.");
  };

  // --- What is on the screen ---

  // These are in the bar, and on a phone at the foot of the page.
  const back = lobby && backButton(lobby);
  const use = lobby && takeButton(lobby, values, changes);
  const regenerate = makeButton({
    ...{ alone, changes, busy: busy !== null },
    ...{ onGo: () => go(values), onStop: stopMaking },
  });
  const below = floorOf(values) < 0;

  return (
    <>
      <Bar
        {...{
          lobby,
          panel,
          setPanel,
          values,
          locks,
          level,
          levelTitle,
          info,
          showCode,
          setShowCode,
        }}
        {...{ picker, levelPicker, regenerate, back, use, linkFor }}
        chosen={preset}
        busy={busy !== null}
        onChange={change}
        onGo={go}
        onPreset={loadPreset}
        onNoPreset={() => choose(null)}
        onAsk={setPopup}
        onExport={presets.saveFile}
        onImport={presets.openFile}
        onShare={share}
        onImage={saveImage}
        onLevel={openLevel}
      />
      <MapPanel
        {...{ level, values, made, locks, open, find, live, regenerate }}
        isOpen={panel === "map"}
        onFind={setFind}
        onLive={setLive}
        onToggle={toggleGroup}
        onChange={change}
        onLock={toggleLock}
      />
      <main className="cod-map">
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label="The map. Drag to move, scroll or pinch to zoom."
        />
        <div className="cod-signs" aria-hidden="true">
          <canvas ref={signs} />
        </div>
        <Names {...{ labels, values, names }} />
        <MapButtons
          {...{ alone, below, buildings }}
          planning={trip !== null}
          ready={info !== null}
          free={info !== null && busy === null}
          onZoom={zoom}
          onAll={showAll}
          onStreet={() => lookAt(nearestStreet())}
          onMetro={() => change("show-level", below ? "all" : "metro")}
          onTrip={() => {
            setBoard(null);
            setTrip(trip ? null : { from: null, to: null, next: "from" });
          }}
          onBuildings={() => {
            setTour(null);
            if (below) change("show-level", "all");
            setBuildings(!buildings);
          }}
          onPlay={startPlaying}
        />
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
        <Status {...{ level, levelTitle, busy, info, fps }} score={mapScore} />
        <div className="cod-narrow-only cod-bottom">
          {back}
          {/* With changes that are not on the map yet, making it comes first. */}
          {lobby && changes === 0 && !busy ? use : regenerate}
        </div>
        <Boards
          {...{ board, trip, tour }}
          city={city.current}
          onBoard={setBoard}
          onStop={goToStop}
          onTrip={setTrip}
          onPlan={plan}
          onLook={lookBeside}
          onTour={(at) => (at === null || !tour ? setTour(null) : goOnTour(tour.check, at))}
        />
        <Message {...{ drift, message }} onRead={() => setDrift(null)} />
      </main>
      <LookPanel
        {...{ alone, values, open, spot, fps, stats, info, level, result }}
        isOpen={panel === "look"}
        score={mapScore}
        onSpot={goToSpot}
        onCopy={copySpot}
        onShow={(check) => goOnTour(check, 0)}
        onToggle={toggleGroup}
        onChange={change}
        onTest={startTest}
      />
      <Asks
        {...{ heavy, mine, current, own, level }}
        asked={popup}
        seed={String(values.seed)}
        onSave={presets.save}
        onRename={presets.rename}
        onDelete={presets.remove}
        onLevel={saveLevel}
        onClose={() => setPopup(null)}
        onLight={() => {
          heavy?.no?.();
          setHeavy(null);
        }}
      />
    </>
  );
}
