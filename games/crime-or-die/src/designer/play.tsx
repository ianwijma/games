/**
 * Walking and driving through the map yourself: what you see, and what listens to you. It puts the parts of the screen together. What
 * they hold down is in `input.ts`, what that means in `wish.ts` and `press.ts`, and what the screen knows of the game in `look.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CityView } from "../draw/index";
import { Squares } from "../draw/squares";
import type { DayNow } from "../play/daynow";
import { Signpost } from "../play/signpost";
import type { World } from "../play/world";
import { clockOf } from "./clock";
import { Watch } from "./coach";
import { Departures, NextStops } from "./departures";
import { Footer } from "./footer";
import { Eyelids, HospitalBed, OnTheGround } from "./healthparts";
import type { HudNow } from "./hudnow";
import { HUD } from "./hudparts";
import { Input } from "./input";
import { lawNews } from "./lawnews";
import { Handcuffs, Police, Sinks } from "./lawparts";
import { listenTo } from "./listen";
import { BEAT, lookAt } from "./look";
import { MapPad, useOwnTouches } from "./mappad";
import { useGuide } from "./navigate";
import { usePad } from "./ownkeys";
import { APP_ICONS, type App, Phone, type Quit } from "./phone";
import { usePhoneSounds } from "./phonesounds";
import { controllerOf, keyboardOf, pressesOf, zoomsOf } from "./press";
import type { Seen } from "./seen";
import { CasinoTable, ForSale, WhichColour, WhoStares } from "./shopparts";
import { EnterSign, FoundThing, RoomHaul, ShutDoor } from "./signs";
import { Hurt } from "./vitals";
import { wishOf } from "./wish";

// These load sheets that come behind those of the casino, which is in the parts above. So they stand below them, in this order: the
// guard has it under `sheets` in `structure.json`.

import { HudTop } from "./hudtop";
import { cheatApps, ownApps } from "./ownapps";

/** No apps of its own. One list, or the phone would be drawn again every time. */
const NONE: readonly App[] = [];

export function Play({
  view,
  onStop,
  apps = NONE,
  quit = null,
  begin,
  day,
}: {
  view: CityView;
  /** On the map page: back to the map. A room has its own way out, in its apps. */
  onStop?: () => void;
  /** What is on the phone here. The cheats come by themselves. */
  apps?: readonly App[];
  /** The way out of a room, below all apps. */
  quit?: Quit | null;
  /** In a room somebody walks around already. Then this gives who, and it goes on when this closes. */
  begin?: () => World | null;
  /** For a game with a quota: how the day stands now. */
  day?: () => DayNow | null;
}) {
  const [seen, setSeen] = useState<Seen | null>(null);
  const today = useRef(day);
  today.current = day;
  /** The phone is out, with this app open or the list of all of them. The keys are for the phone then. */
  const [phone, setPhone] = useState<string | null>(null);
  const busy = useRef(false);
  busy.current = phone !== null;
  const putAway = useCallback(() => setPhone(null), []);
  const whole = useRef<HTMLElement>(null);
  /** Made once, so it is the same one for everybody who holds on to it. */
  const [input] = useState(() => new Input());
  /** With fingers there is a stick and a big button. With keys and a mouse those are only in the way. */
  const [touches, setFingers] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  /** And with a controller it says which button does what, as it does with keys (feedback 252). */
  const brand = usePad();
  const fingers = touches && brand === null;

  useEffect(() => {
    const world = begin ? begin() : view.startPlay();
    if (!world) return;
    view.wish = wishOf(view, world, input);
    const post = new Signpost();
    const now = () => today.current?.() ?? null;
    const hears = listenTo(view, world, now);
    input.listens.current = hears;
    const keepers = { hears, post, watch: new Watch(world), lawOf: lawNews(view, whole) };
    const timer = setInterval(
      () => setSeen(lookAt(world, view, input, keepers, now, busy.current)),
      BEAT,
    );
    const away = () => input.away();
    const opens = (app: string) => {
      away();
      setPhone(app);
    };
    const presses = pressesOf({ view, world, input, hears, opens });
    const typed = () => setFingers(false);
    const { down, up } = keyboardOf({ world, input, presses, opens, busy, onStop, typed });
    const quiet = controllerOf(world, input, presses);
    const wheel = zoomsOf(view, input);
    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", away);
    return () => {
      // At night this is not on the screen. Nobody walks on through it with a key that was still down.
      away();
      quiet();
      clearInterval(timer);
      hears.stop();
      input.listens.current = null;
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", away);
      if (!begin) view.stopPlay();
    };
  }, [view, onStop, begin, input]);
  useOwnTouches(whole);

  const world = view.play;
  // The minimap and the big map draw on the same squares of the city.
  const city = world?.flow.city;
  const squares = useMemo(() => (city ? new Squares(city) : null), [city]);
  const leads = useGuide(world);
  const all: App[] = [];
  if (world && squares && leads) all.push(...ownApps(world, squares, leads, seen, input));
  all.push(...apps);
  const news = all.reduce((sum, a) => sum + (a.news ?? 0), 0);
  usePhoneSounds(phone, news);
  if (world) all.push(...cheatApps(world, seen));
  if (onStop) {
    const icon = APP_ICONS.leave;
    all.push({ id: "stop", name: "To the map", colour: "#ff8a6a", icon, act: onStop });
  }
  const now: HudNow | null = seen && world && { seen, world, view, fingers, input };
  return (
    <section
      className="cod-play"
      aria-label="Walk and drive around"
      ref={whole}
      onPointerDownCapture={(e) => {
        // The first finger on the screen: all others are gone, also those that nobody said that of.
        if (e.pointerType === "touch" && e.isPrimary) input.letsGo();
      }}
    >
      {seen && <Hurt v={seen.vitals} />}
      <MapPad {...{ view, input, setFingers }} />
      {world && squares && (
        <HudTop {...{ seen, world, view, squares, leads, news, fingers, input }} opens={setPhone} />
      )}
      {phone && (
        <Phone
          apps={all}
          first={phone === "apps" ? null : phone}
          quit={quit}
          clock={clockOf(seen?.hour ?? 0)}
          close={putAway}
          lead={(goal) => {
            leads?.go("navigate", goal);
            putAway();
          }}
        />
      )}
      {now && (
        <>
          <Eyelids {...now} />
          <Sinks {...now} />
          <Police {...now} />
          <Handcuffs {...now} />
          <OnTheGround {...now} />
          <HospitalBed {...now} />
          <EnterSign {...now} />
          <ShutDoor {...now} />
          <WhoStares {...now} />
          <FoundThing {...now} />
          <RoomHaul {...now} />
          <CasinoTable {...now} />
          <WhichColour {...now} />
          <ForSale {...now} />
          <NextStops {...now} />
          <Departures {...now} />
        </>
      )}
      {now && HUD.map(({ id, Show }) => <Show key={id} {...now} />)}
      {/* Not in the list: it is on the page before the first look at the game, and what is in the list is not. */}
      <Footer {...{ seen, world, fingers, input }} />
    </section>
  );
}
