"use client";
/**
 * The small map in the World part of the lobby (row 294): the real city of the settings that are picked, seen as a street
 * map. Every device makes it itself, in the background, and draws the last one until the coasts of the next are there.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { BigMap } from "../draw/bigmap";
import { type Coasts, drawCoasts } from "../draw/coastmap";
import { Squares } from "../draw/squares";
import { mapPart } from "../level/mapparts";
import { warningFor } from "../level/weight";
import { Assembly } from "../map/generate";
import { withQuays } from "../map/quays";
import type { Settings } from "../map/settings";
import type { City } from "../map/types";
import { CUSTOM, chosenFor, settingsOf } from "./config";
import { helper } from "./helper";
import type { FromLobby } from "./lobbymaker";
import type { LobbyPart } from "./Settings";

/** Wait until the typing in a setting stops for so long, ms. */
const PAUSE = 350;

const onPhone = () => matchMedia("(pointer: coarse)").matches;

/**
 * The city of these settings, once it is made. Another one takes its place, and what was being made stops. While it `waits` nothing is made:
 * the map maker lies over the lobby then, and needs the helper itself.
 */
function useCity(
  settings: Settings | null,
  waits: boolean,
): { city: City | null; coasts: Coasts | null; isOld: boolean; busy: boolean; failed: boolean } {
  const [city, setCity] = useState<City | null>(null);
  /** Those of the city that is being made, until that one is there: first the rough ones, and then as they will be. `of`: its settings. */
  const [first, setFirst] = useState<{ of: Settings; coasts: Coasts } | null>(null);
  const [state, setState] = useState<"busy" | "done" | "failed">("busy");
  /** The settings that were tried last, once it is known how that went. */
  const tried = useRef<Settings | null>(null);
  /** Drops the last job. Once its city is here that only stops the file of it. */
  const last = useRef(() => {});
  useEffect(() => helper.stay(), []);
  useEffect(() => {
    if (!settings || waits || tried.current === settings) return;
    last.current();
    tried.current = null;
    setState("busy");
    const timer = setTimeout(() => {
      const parts = new Assembly();
      last.current = helper.ask(
        { make: settings, with: "harbours", shown: true, rough: true },
        ({ step, given }) => {
          const whole = parts.add(step);
          if (step.type === "coast") setFirst({ of: settings, coasts: step });
          if (!whole) return;
          tried.current = settings;
          setCity(withQuays(whole, given?.harbours));
          setFirst(null);
          setState("done");
        },
        () => {
          tried.current = settings;
          setFirst(null);
          setState("failed");
        },
      );
    }, PAUSE);
    return () => {
      clearTimeout(timer);
      // Is the city here, then the helper keeps its file now. At Start that goes on: the game opens it.
      if (tried.current !== settings) last.current();
    };
  }, [settings, waits]);
  const [busy, failed] = [state === "busy", state === "failed"];
  const isOld = failed || (busy && first?.of !== settings);
  return { city, coasts: first?.coasts ?? null, isOld, busy, failed };
}

/** The whole map maker, only for who opens it: it is a page of its own. */
const MapMaker = lazy(() => import("../maker/Designer").then((m) => ({ default: m.MapMaker })));

/** The map maker over the lobby, which cannot be used meanwhile. Escape is the same as Back. */
function Maker({ settings, lobby }: { settings: Settings; lobby: FromLobby }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="cod-lobby-maker"
      aria-label={`The map of ${lobby.name}`}
      onCancel={(e) => {
        // A file that was not picked also says cancel, from its own field.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        lobby.onBack();
      }}
    >
      <Suspense fallback={<p role="status">Opening the map maker…</p>}>
        <MapMaker settings={settings} lobby={lobby} />
      </Suspense>
    </dialog>
  );
}

export function WorldMap({ config, onChange, disabled, roomMeta }: LobbyPart) {
  // Only what decides the map: another mode or day length is the same city.
  const wanted = JSON.stringify(mapPart(settingsOf(config, () => 0)));
  const { map, seed } = config;
  const settings = useMemo(() => JSON.parse(wanted) as Settings, [wanted]);
  const [phone, setPhone] = useState(true);
  useEffect(() => setPhone(onPhone()), []);
  /** Too much for this device, only to look at. */
  const heavy = warningFor(settings, phone) !== null;
  const [open, setOpen] = useState(false);
  // A saved world keeps its city, and only the owner makes one.
  const mine = !disabled && config.goesOn === "";
  const wants = heavy || seed === "" ? null : settings;
  const { city, coasts, isOld, busy, failed } = useCity(wants, open && mine);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const c = el?.getContext("2d");
    if (!el || !c || !(coasts || city)) return;
    const big = !coasts && city && new BigMap(city, new Squares(city));
    let next = 0;
    const draw = () => {
      const [wide, high] = [el.clientWidth, el.clientHeight];
      if (wide === 0 || high === 0) return;
      const dense = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(wide * dense), Math.round(high * dense)];
      if (el.width !== w || el.height !== h) [el.width, el.height] = [w, h];
      if (coasts) drawCoasts(c, [w, h], coasts);
      if (!big) return;
      const { x0, y0, x1, y1 } = big.bounds;
      Object.assign(big.camera, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, height: Infinity });
      // Nobody is in it yet. A square or two at a time, so the page never waits.
      if (big.draw(c, [wide, high], dense, null, [], false)) next = requestAnimationFrame(draw);
    };
    draw();
    const sizes = new ResizeObserver(() => {
      cancelAnimationFrame(next);
      next = requestAnimationFrame(draw);
    });
    sizes.observe(el);
    return () => {
      cancelAnimationFrame(next);
      sizes.disconnect();
    };
  }, [city, coasts]);

  const word = heavy
    ? "This map is very big. It is made when you start."
    : failed
      ? "This map could not be made."
      : busy
        ? "Making the map…"
        : null;
  return (
    <>
      <figure className="cod-lobby-map" data-old={isOld || heavy || undefined}>
        <canvas ref={canvas} role="img" aria-label={`Map of ${map}, seed ${seed}`} />
        {word && (
          <figcaption role="status" className="pill">
            {word}
          </figcaption>
        )}
        {mine && (
          // The whole map is the button. What it does stands below it, in words.
          <button type="button" aria-label="Change the map" onClick={() => setOpen(true)} />
        )}
      </figure>
      {mine && (
        <button type="button" className="btn small cod-lobby-change" onClick={() => setOpen(true)}>
          Change the map
        </button>
      )}
      {open && mine && (
        <Maker
          settings={settingsOf(config, () => 0)}
          lobby={{
            name: roomMeta?.name ?? "Your world",
            preset: map === CUSTOM ? null : map,
            onBack: () => setOpen(false),
            onUse: (made) => {
              setOpen(false);
              onChange({ ...config, ...chosenFor(made) });
            },
          }}
        />
      )}
    </>
  );
}
