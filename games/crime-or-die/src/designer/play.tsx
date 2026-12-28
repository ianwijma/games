/** Walking and driving through the map yourself: the thumb stick, the keys, the buttons and what you see. */
import {
  lazy,
  type MouseEvent,
  type PointerEvent,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { TableView } from "../casino/table";
import type { CityView } from "../draw/index";
import { Squares } from "../draw/squares";
import { STEP, speedOf } from "../drive/car";
import { lies } from "../drive/heft";
import { isBoat } from "../drive/vehicles";
import { type Action, actionsOf, keysOf, onlyOf, wanted } from "../play/actions";
import { armOf } from "../play/arms";
import { nextOfAll } from "../play/groups";
import type { HintId } from "../play/hints";
import type { Because } from "../play/indoors";
import { DOES, type Does } from "../play/keys";
import { AIR, ALL_OUT, ARMY, noLaw } from "../play/law";
import { type Sign, Signpost } from "../play/signpost";
import type { Find } from "../play/supplies";
import { carOf, type Loose } from "../play/town";
import type { Board } from "../play/travel";
import type { Wish, World } from "../play/world";
import type { Fitting } from "../shops/wear";
import type { Plays } from "../sound/dial";
import { mixer } from "../sound/mixer";
import { ActionWheel } from "./actionwheel";
import { Casino } from "./casino";
import { CasinoEyes, type CasinoSeen, minded } from "./casinoeyes";
import type { CasinoKeys } from "./casinoparts";
import { CityMap } from "./citymap";
import { clockOf } from "./clock";
import { Watch } from "./coach";
import { AT_WHEEL, type Button, DOES_WHAT, HELD_FOR, SLOW, steerOf } from "./controller";
import { GoodsList, type Offered, offered } from "./goods";
import { type Weapons, WeaponWheel, type WheelKey, weaponsOf } from "./gunwheel";
import { HintLine } from "./hints";
import { HitButton } from "./hit";
import { Cuffed, edgeOf, LawLine, type LawSeen, speaks } from "./law";
import { type Listening, listenTo } from "./listen";
import { Navigate, useGuide } from "./navigate";
import { doesNow, Key, usePad, walkWord, wordFor } from "./ownkeys";
import { DEAD, FULL, Pad } from "./pad";
import { listenPad, padFree } from "./pads";
import { APP_ICONS, type App, Phone, type Quit } from "./phone";
import { NOTE, RadioApp, RadioButton, showsRadio } from "./radio";
import { Shades } from "./shades";
import { pointedAt, steersNow, wheelOf } from "./steering";
import { Thumb } from "./thumb";
import { type DayNow, Top } from "./top";
import { TransitApp } from "./transit";
import { Down, Eyes, HealthBar, Hurt, InBed, type Vitals, vitalsOf } from "./vitals";
import { Ammo } from "./wheel";

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: Record<string, string | undefined> };
/** The cheat app. The literal check folds to nothing in a release, and then its code is not there at all. */
const CHEATS =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Cheats }) => ({ default: Cheats })))
    : null;
const TELEPORT =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Teleport }) => ({ default: Teleport })))
    : null;
const SOUNDS =
  process.env.NEXT_PUBLIC_TEST_TOOLS === "1"
    ? lazy(() => import("./cheats").then(({ Sounds }) => ({ default: Sounds })))
    : null;

/** What counts for as long as its key is down. Everything else happens once. */
const HELD: ReadonlySet<Does> = new Set<Does>([
  ...(["up", "down", "left", "right", "hand", "run", "special", "horn"] as const),
]);
/** How far the right stick has to be out to aim, and to point at a slice of the weapon wheel. */
const [AIMING, POINTS] = [0.25, 0.5];
/** Milliseconds they go on looking at the mouse after a blow, that it says they lost the police, and what is new. */
const [LOOKS, LOST, NEWS] = [500, 2600, 4000];
/** Milliseconds between two times that the words and buttons on the screen are looked at. */
const BEAT = 120;
/**
 * Through their own eyes: how far they turn, in radians, for a pixel of the mouse and for one of a thumb, and in a second with
 * the right stick of a controller all the way out.
 */
const [MOUSE_TURN, THUMB_TURN, STICK_TURN] = [0.0022, 0.0062, 2.6];
/** The key for that. It does something only as long as nobody gave it another job. */
const OWN_EYES = "KeyP";

interface Seen {
  /** The car they sit in, whether somebody else drives it, and whether the wheel is free. */
  car: string | null;
  along: boolean;
  /** What they have on in it. */
  wears: "seatbelt on" | "helmet on" | null;
  /** Everything they can do here: see `play/actions.ts`. */
  actions: Action[];
  /** It lies on its side or its roof. */
  lies: boolean;
  /** How full the tank with nitro of the car they drive is, from 0 to 1. Null: there is none in it. */
  nitro: number | null;
  /** It is a boat. */
  floats: boolean;
  /** It drove over spikes. */
  flat: boolean;
  speed: number;
  /** They sit in a crane. */
  working: boolean;
  /** What their vehicle can do besides driving. */
  special: string | null;
  damage: number;
  /** What somebody pays for it, when it is wanted today. */
  wish: number | null;
  score: number;
  /** That is so much that others see it. */
  loaded: boolean;
  /** How their combo stands. */
  combo: World["combo"];
  /** What the team has, as long as they can pay with that. */
  team: number | null;
  day: DayNow | null;
  /** How late it is in the city. */
  hour: number;
  swims: boolean;
  /** The shop they are in, and what they can buy when they stand at the till. */
  shop: { name: string; slogan: string } | null;
  /** The place or area they came into last. */
  sign: Sign | null;
  /** What the big button does right before a fence that they can climb, or at the edge of an elevated station. */
  fence: "Climb" | "Jump off" | null;
  goods: readonly Offered[];
  /** What they pick the colour of there, or null. */
  fitting: Fitting | null;
  /** The sign of the stop they stand at. */
  board: Board | null;
  /** A door was just kept shut for them, and why. */
  unwanted: Because | null;
  /** In a casino: what they see of who works there, whether they play, and whether they were just thrown out. */
  casino: CasinoSeen;
  law: LawSeen;
  /** The tram or train they are in, and where it stops next. */
  ride: { title: string; next: string; stops: { name: string; seconds: number }[] } | null;
  station: boolean;
  vitals: Vitals;
  /** What is in their hands, everything they have, and whether there is anything to hit here. */
  weapons: Weapons;
  idle: boolean;
  /** They sit in a car and can shoot out of it. */
  leans: boolean;
  /** Bullets left in it, or null when it needs none, and how often it only clicked. */
  left: number | null;
  clicks: number;
  /** In a tank: see `Fight.loads`. */
  loads: number | null;
  /** What they picked up last. */
  found: World["found"];
  /** What was in the last room of a hotel that they went through. */
  haul: World["haul"];
  /** They sit in a casino to play, in this one, and how it stands there. */
  plays: { name: string; table: TableView | null } | null;
  /** What the radio plays, and whether they are at the wheel of something with a horn. */
  radio: Plays;
  horn: boolean;
  /** What somebody who is new is told now. */
  hint: HintId | null;
}
/** What it says when they pick something up. */
const FOUND: Record<Find, string> = {
  ...{ cash: "Bag of cash", crate: "Crate of cash", health: "First aid", armour: "Armour" },
  ...{ bullets: "Bullets", pistol: "Pistol", smg: "SMG", shotgun: "Shotgun" },
  ...{ molotov: "Molotovs", rocket: "Rockets", flamer: "Flamethrower" },
  ...{ grenade: "Grenades", launcher: "Grenade launcher" },
  ...{ minigun: "Minigun", fireworks: "Fireworks", revolver: "Revolver" },
  ...{ rifle: "Assault rifle", sniper: "Sniper rifle", teddy: "Boom Bear" },
};

/** What it says when a door stays shut for them. */
const SHUT: Readonly<Record<Because, readonly [what: string, so: string]>> = {
  heat: ["You have heat. You are not coming in.", "Lose the police first"],
  cheat: ["They know your face. You are not coming in.", "Wear something else, or wait"],
  night: ["It is night. This door stays shut.", "Walk to NEXT DAY when you are ready"],
  shut: ["Closed for today.", "Somebody emptied the till"],
};

/** The order of the buttons with words, for who has keys. The one they need most is closest to the corner. */
const ORDER: Action["place"][] = ["transit", "deal", "machine", "friend", "pick up", "vehicle"];
/** Dropping your bag is always possible, so it is no button but only a key, beside the cash. */
function wordsOf(all: readonly Action[]): (Action & { does: Does | null })[] {
  const keys = keysOf(all, (does) => wordFor(does) !== null);
  return all
    .map((a, i) => ({ ...a, does: keys[i] ?? null }))
    .filter((a) => a.place !== "put down")
    .sort((a, b) => ORDER.indexOf(a.place) - ORDER.indexOf(b.place))
    .flatMap(({ does, more, ...a }) =>
      more ? more.map((o, i) => ({ ...a, ...o, does: i === 0 ? does : null })) : [{ ...a, does }],
    );
}

/** "now", "40 s", "3 min". */
const waitText = (seconds: number) =>
  seconds < 1
    ? "now"
    : seconds < 60
      ? `${Math.ceil(seconds)} s`
      : `${Math.round(seconds / 60)} min`;

/** What it says under the health: what they are in, and something about it. On foot there is nothing to say. */
function lineOf(s: Seen | null, fingers: boolean): Parameters<typeof Top>[0]["line"] {
  const says = (title: string, about: string, whole: number | null = null) => {
    return { title, about, whole, nitro: s?.nitro ?? null };
  };
  if (!s || s.vitals.condition !== "up") return null;
  if (s.car !== null && s.lies) {
    const keys = `${wordFor("left") ?? "Left"} or ${wordFor("right") ?? "right"} rolls it back`;
    const how = fingers ? "Drag to a side to roll it back, or get out" : keys;
    return says("Upside down", s.along ? "The driver can roll it back" : how, 100 - s.damage);
  }
  if (s.car !== null) {
    const what = s.flat ? `${s.car}, flat tyres` : s.wears ? `${s.car}, ${s.wears}` : s.car;
    const own = s.along ? `Riding along in the ${what}` : what;
    // The price goes on as it gets dented.
    const about = s.wish === null ? own : `${own}, wanted for $${s.wish.toLocaleString("en")}`;
    return says(`${s.speed} km/h`, about, s.damage > 5 ? 100 - s.damage : null);
  }
  if (s.ride) return says(s.ride.title, s.ride.next);
  if (s.team !== null)
    return says(`$${s.team.toLocaleString("en")}`, "of the team, to spend in here");
  if (!s.working) return null;
  const lower = wordFor("hand");
  const keys = `${walkWord()} moves the hook${lower ? `, hold ${lower} to lower it` : ""}`;
  const how = fingers ? "Drag to move the hook" : keys;
  return says("In the crane", how);
}

function rideOf(world: World, view: CityView): Seen["ride"] {
  const now = world.travels?.now;
  if (now?.kind !== "ride") return null;
  const stops = view.nextStops(now.id);
  return { title: now.title, next: stops[0] ? `Next: ${stops[0].name}` : "", stops };
}

/** Nobody is after them. */
const CALM = noLaw();
/** The radio of their phone, before anybody turned it on. */
const SILENT: Plays = { station: 0, loud: 0, dull: 0, from: "phone", own: true };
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
  const stick = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLElement>(null);
  /** The fingers on the map: one steers, two zoom. */
  const [pad] = useState(() => new Pad());
  const held = useRef(new Set<Does | "help">());
  /** The key of the weapon wheel, while there is one. */
  const arms = useRef<WheelKey | null>(null);
  /** The keys of the machine or the table they play at. */
  const casino = useRef<CasinoKeys | null>(null);
  const covers = useCallback(
    (right: number, bottom: number) => {
      view.covered = { right, bottom };
    },
    [view],
  );
  const hand = useRef(false);
  /** The button for what a vehicle can do besides driving is held. */
  const special = useRef(false);
  /** The same for the horn, and what they listen to. */
  const horn = useRef(false);
  const listens = useRef<Listening | null>(null);
  /** The button to help somebody up is held. */
  const helps = useRef(false);
  /** Hitting, with the big button, and with the mouse: where it is, and until when they still look there. */
  const [thumb] = useState(() => new Thumb());
  const mouse = useRef({ x: 0, y: 0, here: false, down: false, until: 0 });
  const ease = useRef(0);
  /** They look through their own eyes. Only in test versions: see docs/crime-or-die/first-person.md. */
  const [first, setFirst] = useState(false);
  /** The thumb that turns their head, and where it was. */
  const gaze = useRef<{ id: number; x: number; y: number } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  /** A mouse has no edge to stop at then. A browser that does not want that says no, and that is fine. */
  const grab = useCallback(() => {
    if (window.matchMedia("(pointer: coarse)").matches || document.pointerLockElement) return;
    Promise.resolve(board.current?.requestPointerLock?.()).catch(() => {});
  }, []);
  const lookThrough = useCallback(
    (on: boolean) => {
      view.lookThrough(on);
      setFirst(on);
      gaze.current = null;
      mouse.current.here = false;
      if (on) grab();
      else if (document.pointerLockElement) document.exitPointerLock();
    },
    [view, grab],
  );
  const turnHead = useCallback(
    (dx: number, dy: number, much = THUMB_TURN) => view.eyes?.turn(dx * much, -dy * much),
    [view],
  );
  /** With fingers there is a stick and a big button. With keys and a mouse those are only in the way. */
  const [touches, setFingers] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  /** And with a controller it says which button does what, as it does with keys (feedback 252). */
  const brand = usePad();
  const fingers = touches && brand === null;

  useEffect(() => {
    const world = begin ? begin() : view.startPlay();
    if (!world) return;
    const { current: keys } = held;
    view.wish = (): Wish => {
      const t = pad.stick;
      const goal = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
      // Keys are all or nothing, so the wheel turns there in a moment instead of at once.
      const most = STEP / (goal === 0 ? 0.08 : 0.12);
      ease.current += Math.max(-most, Math.min(most, goal - ease.current));
      const push = t ? Math.min(1, Math.max(0, Math.hypot(t.dx, t.dy) - DEAD) / FULL) : 0;
      // A controller: with the left stick they walk or steer, with the right one they aim. In a car the triggers are the gas and
      // the brake, and on foot the right one shoots.
      const c = padFree();
      const { car } = world.hero;
      const drives = car !== null;
      const [rt, lt] = c && drives ? [c.rt, c.lt] : [0, 0];
      const walk = c && !drives && c.left.far > 0 ? c.left : null;
      const points = steersNow("stick") === "points" && lt < 0.1;
      const steer = c && car ? steerOf(c.left, points ? car.dir : null) : 0;
      // A thumb as a wheel with pedals, and keys that point where the car should go (rows 21 and 52).
      const wheel = t && car && steersNow("thumb") === "turns" ? wheelOf(t) : null;
      const way = car && steersNow("keys") === "points" ? pointedAt(keys) : null;
      const pedals = steersNow("keys") === "turns" || !car;
      const eased = pedals ? ease.current : 0;
      const shoots = c !== null && (c.on("rb") || (!drives && c.on("rt")));
      const { current: m } = mouse;
      const { fire: pushed, tap, off, ...pushes } = thumb.read(performance.now());
      const fire = pushed || m.down || shoots;
      const others = {
        hand: hand.current || keys.has("hand"),
        run: hand.current || keys.has("run"),
        // Nobody runs in a car, so there that key is for the nitro.
        special:
          special.current || keys.has("special") || (world.nitro !== null && keys.has("run")),
        help: helps.current || keys.has("help"),
        horn: horn.current || keys.has("horn"),
      };
      const { eyes } = view;
      if (eyes) {
        const much = STICK_TURN * STEP;
        if (c && !c.on("lb")) eyes.turn(c.right.x * much, -c.right.y * much);
        if (fire) {
          eyes.hold();
          m.until = performance.now() + LOOKS;
        }
        // Up is where they look, or where their car goes. The rules only know directions on the map.
        const [gas, brake] = [keys.has("up") ? 1 : 0, keys.has("down") ? 1 : 0];
        const keyed = !drives && (goal !== 0 || gas !== brake);
        const side = t
          ? Math.atan2(t.dx, -t.dy)
          : walk
            ? walk.way + Math.PI / 2
            : Math.atan2(goal, gas - brake);
        const looks = !carOf(world.hero) || world.fight.tank !== null;
        const steers = ease.current + (c ? steerOf(c.left, null) : 0) + (wheel?.turn ?? 0);
        return {
          ...{ ...others, fire, tap, off, out: null },
          aim: looks || performance.now() < m.until ? eyes.yaw : null,
          exact: true,
          far: eyes.points,
          toward: (car ? car.dir : eyes.yaw) + side,
          // Just below what makes a thumb run: with keys that takes Shift.
          push: wheel ? 0 : t ? push : walk ? walk.far : keyed ? 0.96 : 0,
          gas: gas || (wheel?.gas ?? rt),
          brake: brake || (wheel?.brake ?? lt),
          turn: drives ? Math.max(-1, Math.min(1, steers)) : goal,
        };
      }
      let { aim, out } = pushes;
      // As long as the weapon wheel is open that stick is for the wheel.
      if (c && c.right.far > AIMING && !c.on("lb")) [aim, out] = [c.right.way, c.right.far];
      // On foot they always look at the mouse (feedback 142). Who drives looks at the road, until they shoot. The turret of a
      // tank follows the mouse all the time.
      const looks = !drives || world.fight.tank !== null;
      const exact = !c && m.here && (m.down || looks || performance.now() < m.until);
      let far = Number.POSITIVE_INFINITY;
      if (exact) {
        const { x: hx, y: hy } = world.hero;
        const [[x, y], [x1]] = [view.toScreen(hx, hy), view.toScreen(hx + 1, hy)];
        aim = Math.atan2(m.y - y, m.x - x);
        // As many metres as there are pixels in one.
        far = Math.hypot(m.x - x, m.y - y) / Math.max(1, x1 - x);
      }
      return {
        fire,
        tap,
        aim,
        exact,
        far,
        out,
        off,
        toward: walk ? walk.way : t ? Math.atan2(t.dy, t.dx) : (way ?? 0),
        push: walk ? walk.far : wheel ? 0 : t ? push : way === null ? 0 : 1,
        gas: pedals && keys.has("up") ? 1 : (wheel?.gas ?? rt),
        brake: pedals && keys.has("down") ? 1 : (wheel?.brake ?? lt),
        turn: drives ? Math.max(-1, Math.min(1, eased + steer + (wheel?.turn ?? 0))) : goal,
        ...others,
      };
    };
    const post = new Signpost();
    const hears = listenTo(view, world, () => today.current?.() ?? null);
    listens.current = hears;
    const watch = new Watch(world);
    /** How much the police wanted them a moment ago, and when they lost them. */
    let [wanted, lostAt] = [0, Number.NEGATIVE_INFINITY];
    /** How many bridges were closed a moment ago, the car that had flat tyres already, and what is new since when. */
    let [shut, limps] = [0, null as Loose | null];
    /** Whether the helicopter found them before, since it came, and how much heat they had a moment ago. */
    let [found, hot] = [false, 0];
    let [news, newsAt] = [null as LawSeen["news"], Number.NEGATIVE_INFINITY];
    const lawOf = (world: World): LawSeen => {
      const { law, arrested, hero, gone, inside, grab, town, security } = world;
      const now = performance.now();
      const said = security.news;
      const guards = said && world.now - said.at < NEWS / 1000 ? said.what : null;
      const free = !law.cuffs && !arrested && !gone;
      const own = carOf(hero);
      if (law.heat > 0 && town.closed.length > shut) [news, newsAt] = ["bridge", now];
      if (own?.flat && own !== limps) [news, newsAt] = ["flat", now];
      [shut, limps] = [town.closed.length, own?.flat ? own : null];
      const lit = town.flying?.sees === true && law.heat >= AIR && law.seen;
      if (lit && !found) [news, newsAt] = [town.flying?.army ? "guns" : "air", now];
      found = (found && town.flying !== null) || lit;
      if (law.heat >= ALL_OUT && hot < ALL_OUT) [news, newsAt] = ["pays", now];
      if (law.heat >= ARMY && hot < ARMY) [news, newsAt] = ["army", now];
      hot = law.heat;
      if (now - newsAt > NEWS) news = null;
      if (wanted > 0 && law.heat === 0 && free && !inside) lostAt = now;
      wanted = free ? law.heat : 0;
      const lost = now - lostAt < LOST;
      const area = whole.current?.getBoundingClientRect();
      const { caller } = law;
      // The edge of the screen says where they are only from above.
      const edge =
        caller && area && !view.eyes
          ? edgeOf(view.toScreen(caller.x, caller.y), [area.width, area.height])
          : null;
      // In a station their own page knows who holds on to them.
      const grip = Math.max(law.grip, grab);
      const by = own ? (isBoat(own) ? "sails" : "drives") : hero.swims ? "swims" : "walks";
      return { ...law, grip, by, lost, arrested, edge, news, guards };
    };
    const timer = setInterval(() => {
      const { rides, swims } = world.hero;
      const radio = hears.plays();
      const car = carOf(world.hero);
      // Who gets out with the button still down does not come back with it held.
      if (!world.special()) special.current = false;
      const actions = actionsOf(world);
      const day = today.current?.() ?? null;
      setSeen({
        hint: watch.look(day?.day ?? null, actions, BEAT / 1000, busy.current),
        car: car?.vehicle.label ?? null,
        along: rides !== null,
        wears: world.belted ? "seatbelt on" : world.helmet ? "helmet on" : null,
        actions,
        lies: car !== null && lies(car),
        floats: car !== null && isBoat(car),
        flat: car?.flat === true && !isBoat(car),
        nitro: world.nitro?.full ?? null,
        speed: car ? Math.round(speedOf(car) * 3.6) : 0,
        working: world.machines.run !== null,
        special: world.special(),
        damage: car?.damage ?? 0,
        wish: world.wish,
        score: world.score,
        loaded: world.loaded === true,
        combo: world.combo,
        team: world.team,
        day,
        hour: view.sky.hour,
        swims,
        shop: world.place(),
        sign: post.look(world.whereabouts(), performance.now() / 1000),
        fence: world.canLeap() ? "Jump off" : world.canClimb() ? "Climb" : null,
        goods: offered(world.offer()?.goods ?? [], world.buyer),
        fitting: world.fitting,
        board: world.board(),
        unwanted: world.unwanted,
        casino: { watched: world.watched, plays: world.seat !== null, evicted: world.evicted },
        law: lawOf(world),
        ride: rideOf(world, view),
        station: world.travels?.now?.kind === "station",
        vitals: vitalsOf(world),
        weapons: weaponsOf(world.fight),
        idle: !world.fight.ready,
        leans: car !== null && world.fight.ready,
        left: world.fight.left,
        clicks: world.fight.clicks,
        loads: world.fight.loads,
        found: world.found,
        haul: world.haul,
        plays: world.seat && { name: world.place()?.name ?? "Casino", table: world.table },
        radio,
        horn: world.hero.car !== null && world.hero.car.damage < 100,
      });
    }, BEAT);
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || busy.current) return;
      if (world.seat && !e.repeat && (e.code === "Escape" || casino.current?.(e.code))) {
        if (e.code === "Escape") world.getUpFromTable();
        setFingers(false);
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const does = doesNow(e.code);
      const number = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1];
      if (does) press(does, e.repeat);
      else if (number) {
        // At a till they buy, anywhere else they pick a group of weapons. The 0 is the tenth: see `keyOf`.
        const place = (Number(number) + 9) % 10;
        if (e.repeat) return;
        if (world.fitting) world.wears(place);
        else if (world.offer()) world.buy(place);
        else world.fight.swap(place);
      } else if (e.code === "Escape") {
        if (world.fitting) world.putsBack();
        else if (onStop) onStop();
        else opens("apps");
        // On another keyboard these are on another key. They zoom there too, as long as that key has nothing else to do.
      } else if (e.key === "+" || e.key === "=") press("closer");
      else if (e.key === "-") press("further");
      else if (CHEATS && e.code === OWN_EYES) {
        if (!e.repeat) lookThrough(!view.firstPerson);
      } else return;
      setFingers(false);
      e.preventDefault();
      e.stopPropagation();
    };
    /** Whatever they press for it: what somebody wants to do begins. `again`: the key is still down. */
    const press = (does: Does, again = false) => {
      if (HELD.has(does)) keys.add(does);
      if (does === "closer") view.zoomBy(0.85);
      if (does === "further") view.zoomBy(1 / 0.85);
      if (!again) once(does);
    };
    const once = (does: Does) => {
      const { fight } = world;
      switch (does) {
        case "hand":
          world.climbOver();
          break;
        case "use": {
          // Beside a friend who is down it helps for as long as they hold it, at a door it forces that, and at a till with a
          // gun in their hands it empties that.
          // And at a locked door of a hotel it picks that, or goes through the room behind it.
          const holds = world.patient() || world.job?.can === "work" || world.tillHere();
          if (holds || world.breakHere()) keys.add("help");
          else if (!world.getOutOfBed()) world.use();
          break;
        }
        case "vehicle":
        case "pick":
        case "ride":
        case "work":
          onlyOf(does, actionsOf(world))?.act();
          break;
        case "leave":
          if (!world.giveUp()) world.discharge();
          break;
        case "arms":
          // In a car it first does what is on the screen there. Otherwise it opens the weapon wheel.
          if (!world.takeWheel() && !world.drop()) arms.current?.press();
          break;
        case "next":
        case "previous":
          fight.take(nextOfAll(fight.armed, fight.gear, fight.only, does === "next" ? 1 : -1));
          break;
        case "deal":
          if (!world.deposit()) world.sell();
          break;
        case "drop":
          if (!world.hauls || !world.handles()) world.putDown();
          break;
        case "rob":
          world.rob();
          break;
        case "wear":
          world.wear();
          break;
        case "radio":
          hears.turn();
          break;
        default:
          if (DOES[does].group === DOES.apps.group) opens(does);
      }
    };
    const lift = (does: Does) => {
      keys.delete(does);
      if (does === "use") keys.delete("help");
      if (does === "arms") arms.current?.release();
    };
    const opens = (app: string) => {
      away();
      setPhone(app);
    };
    const up = (e: KeyboardEvent) => {
      const does = doesNow(e.code);
      if (does) lift(does);
    };
    /** What every button of a controller that is down began. */
    const began = new Map<Button, Does>();
    /** And those that have to stay down for a moment first: since when they are. */
    const waits = new Map<Button, number>();
    const quiet = listenPad(({ c, pressed, at }) => {
      if (pressed.has("rb") || (pressed.has("rt") && !world.hero.car)) thumb.click();
      const now = new Set(pressed);
      for (const b of SLOW) {
        if (now.delete(b)) waits.set(b, at);
        if (!c.on(b)) waits.delete(b);
        if (at - (waits.get(b) ?? at) < HELD_FOR) continue;
        waits.delete(b);
        now.add(b);
      }
      for (const b of now) {
        const wheel = world.hero.car ? AT_WHEEL[b] : undefined;
        const does = wheel ?? (b === "b" ? (world.special() ? "special" : "leave") : DOES_WHAT[b]);
        if (!does) continue;
        began.set(b, does);
        press(does);
      }
      // Something over the game can have heard that a button went up.
      for (const [b, does] of began) {
        if (c.on(b)) continue;
        began.delete(b);
        if (does === "arms") arms.current?.release(true);
        else lift(does);
      }
      if (c.on("lb") && c.right.far > POINTS) arms.current?.point(c.right.way);
      return false;
    });
    const away = () => {
      keys.clear();
      pad.clear();
      for (const held of [hand, special, helps, horn]) held.current = false;
      thumb.cancel();
      mouse.current.down = false;
      gaze.current = null;
      // The phone needs the mouse.
      if (document.pointerLockElement) document.exitPointerLock();
    };
    const wheel = (e: WheelEvent) => {
      if ((e.target as Element).closest(".cod-play-board, .cod-phone-back")) return;
      e.preventDefault();
      // A mouse counts in lines in some browsers, a touchpad always in pixels.
      const pixels = e.deltaMode === 1 ? e.deltaY * 24 : e.deltaY;
      // While the weapons are open it is for those.
      if (arms.current?.turn(pixels)) return;
      view.zoomBy(Math.exp(Math.max(-120, Math.min(120, pixels)) * (e.ctrlKey ? 0.008 : 0.0016)));
    };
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
      listens.current = null;
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", away);
      view.lookThrough(false);
      if (document.pointerLockElement) document.exitPointerLock();
      if (!begin) view.stopPlay();
    };
  }, [view, onStop, begin, thumb, pad, lookThrough]);

  // Safari begins to select text or shows its magnifier when a thumb stays down, whatever the styles say.
  // Only stopping the touch itself helps, and React cannot do that. Buttons and lists keep theirs, but not those for the
  // right thumb: a finger that stays down there seems to end the touch of the other one as well (feedback 194).
  useEffect(() => {
    const el = whole.current;
    if (!el) return;
    const stop = (e: TouchEvent) => {
      const on = e.target as Element;
      const main = on.closest(".cod-play-thumb, .cod-play-held, .cod-wheel") !== null;
      if (on.closest(".cod-phone-back")) return;
      if (e.cancelable && (main || !on.closest("button, select"))) e.preventDefault();
    };
    el.addEventListener("touchstart", stop, { passive: false });
    return () => el.removeEventListener("touchstart", stop);
  }, []);

  /** Shows the stick where the thumb went down. */
  const show = () => {
    const t = pad.stick;
    const [box, dot] = [stick.current, knob.current];
    if (!box || !dot) return;
    box.hidden = t === null;
    if (!t) return;
    const area = box.parentElement?.getBoundingClientRect();
    box.style.translate = `${t.x - (area?.left ?? 0)}px ${t.y - (area?.top ?? 0)}px`;
    const far = Math.max(1, Math.hypot(t.dx, t.dy) / FULL);
    dot.style.translate = `${t.dx / far}px ${t.dy / far}px`;
  };
  /** The mouse is here, and its button is down or not. */
  const aimAt = (e: PointerEvent, down: boolean) => {
    const area = e.currentTarget.getBoundingClientRect();
    const { current: m } = mouse;
    // For a moment after a blow they still look that way.
    if (down || m.down) m.until = performance.now() + LOOKS;
    Object.assign(m, { x: e.clientX - area.left, y: e.clientY - area.top, here: true, down });
  };
  const end = (id: number) => {
    mouse.current.down = false;
    if (gaze.current?.id === id) gaze.current = null;
    pad.lift(id);
    show();
  };
  const world = view.play;
  const inCar = seen?.car !== null && seen !== null;
  /** What the big button says at the wheel. */
  const stops = seen?.floats ? "Brake" : "Hand­brake";
  const { vitals } = seen ?? {};
  const holds = vitals?.holds ?? null;
  // The minimap and the big map draw on the same squares of the city.
  const city = world?.flow.city;
  const squares = useMemo(() => (city ? new Squares(city) : null), [city]);
  const leads = useGuide(world);
  const all: App[] = [];
  if (world && squares && leads) {
    const own = { world, leads };
    all.push(
      {
        ...{ id: "map", name: "Map", colour: "#f0c33c", icon: APP_ICONS.map, wide: true },
        screen: () => <CityMap {...own} squares={squares} />,
      },
      {
        ...{ id: "navigate", name: "Navigate", colour: "#ff5cc8", icon: APP_ICONS.navigate },
        screen: (close, open) => <Navigate {...own} close={close} openMap={() => open("map")} />,
      },
      {
        ...{ id: "transit", name: "Transit", colour: "#ff9f43", icon: APP_ICONS.transit },
        screen: (_, open) => <TransitApp {...own} openMap={() => open("map")} />,
      },
      {
        ...{ id: "station", name: "Radio", colour: "#ff9fd0", icon: NOTE },
        screen: () => (
          <RadioApp plays={seen?.radio ?? SILENT} pick={(n) => listens.current?.pick(n)} />
        ),
      },
    );
  }
  all.push(...apps);
  const news = all.reduce((sum, a) => sum + (a.news ?? 0), 0);
  // The phone comes out and goes away, and somebody says something.
  const out = useRef(false);
  const heard = useRef(news);
  useEffect(() => {
    if (out.current !== (phone !== null)) mixer.play(phone === null ? "shut" : "open");
    out.current = phone !== null;
  }, [phone]);
  useEffect(() => {
    if (news > heard.current) mixer.play("message");
    heard.current = news;
  }, [news]);
  if (CHEATS && TELEPORT && SOUNDS && world) {
    const [Screen, List, All] = [CHEATS, TELEPORT, SOUNDS];
    const one = { colour: "#c98bff", icon: APP_ICONS.cheats };
    const wait = <p>One moment</p>;
    all.push(
      {
        ...{ id: "cheats", name: "Cheats", ...one },
        screen: (close, open) => (
          <Suspense fallback={wait}>
            <Screen
              {...{ world, close, first, lookThrough, quota: seen?.day != null }}
              teleport={() => open("teleport")}
              sounds={() => open("sounds")}
            />
          </Suspense>
        ),
      },
      {
        ...{ id: "teleport", name: "Teleport", ...one, under: "cheats" },
        screen: (close) => (
          <Suspense fallback={wait}>
            <List world={world} close={close} />
          </Suspense>
        ),
      },
      {
        ...{ id: "sounds", name: "Every sound", ...one, under: "cheats" },
        screen: () => (
          <Suspense fallback={wait}>
            <All />
          </Suspense>
        ),
      },
    );
  }
  if (onStop) {
    const icon = APP_ICONS.leave;
    all.push({ id: "stop", name: "To the map", colour: "#ff8a6a", icon, act: onStop });
  }
  /** Not down, and not in a bed of a hospital. */
  const awake = vitals?.condition === "up" && !vitals.bed;
  /** On their own feet, with their hands free. */
  const walks = seen !== null && !inCar && !seen.working && awake;
  /** In a car the button to shoot is there with a gun, and small for who drives. */
  const leans = seen?.leans === true;
  const armed = walks || leans;
  /** The big button has another job than hitting. */
  const other =
    fingers && !seen?.along && awake && (!walks || holds !== null || seen.fence !== null);
  const swap = (group: number) => world?.fight.swap(group);
  /** Does what they want most, as it is at this moment. */
  const most = () => {
    const a = world && wanted(actionsOf(world));
    a?.act();
    return Boolean(a);
  };
  /** For a button that counts as long as somebody holds it. */
  const hold = (what: { current: boolean }) => ({
    onPointerDown: (e: PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      what.current = true;
    },
    onPointerUp: () => {
      what.current = false;
    },
    onPointerCancel: () => {
      what.current = false;
    },
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  });
  return (
    <section className="cod-play" aria-label="Walk and drive around" ref={whole}>
      {vitals && <Hurt v={vitals} />}
      <div
        className="cod-play-pad"
        ref={board}
        onPointerDown={(e) => {
          setFingers(e.pointerType !== "mouse");
          if (e.pointerType === "mouse" && e.button !== 0) return;
          if (view.eyes && e.pointerType === "mouse") {
            // The first click only takes the mouse.
            if (!document.pointerLockElement) return grab();
            mouse.current.down = true;
            thumb.click();
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          // The left thumb walks, and the right one turns their head.
          if (view.eyes && (pad.stick || e.clientX > window.innerWidth * 0.45)) {
            gaze.current ??= { id: e.pointerId, x: e.clientX, y: e.clientY };
            return;
          }
          if (e.pointerType === "mouse") {
            aimAt(e, true);
            thumb.click();
            return;
          }
          // A finger: whatever mouse there was does not count any more.
          mouse.current.here = false;
          pad.press(e.pointerId, e.clientX, e.clientY, performance.now());
          show();
        }}
        onPointerMove={(e) => {
          if (view.eyes && e.pointerType === "mouse") {
            if (document.pointerLockElement) turnHead(e.movementX, e.movementY, MOUSE_TURN);
            return;
          }
          const { current: g } = gaze;
          if (g?.id === e.pointerId) {
            turnHead(e.clientX - g.x, e.clientY - g.y);
            [g.x, g.y] = [e.clientX, e.clientY];
            return;
          }
          if (e.pointerType === "mouse") aimAt(e, mouse.current.down);
          const closer = pad.move(e.pointerId, e.clientX, e.clientY);
          if (closer !== 1) view.zoomBy(closer);
          show();
        }}
        onPointerUp={(e) => end(e.pointerId)}
        onPointerCancel={(e) => end(e.pointerId)}
      >
        <div className="cod-play-stick" ref={stick} hidden>
          <i ref={knob} />
        </div>
        {first && armed && <i className="cod-play-cross" aria-hidden="true" />}
      </div>
      {world && squares && (
        <Top
          world={world}
          squares={squares}
          cash={seen?.score ?? 0}
          loaded={seen?.loaded === true}
          combo={seen?.combo ?? null}
          drops={!fingers && seen?.actions.some((a) => a.place === "put down") === true}
          day={seen?.day ?? null}
          law={seen?.law ?? CALM}
          hour={seen?.hour ?? view.sky.hour}
          health={vitals && <HealthBar v={vitals} />}
          line={lineOf(seen, fingers)}
          radio={
            seen && awake && showsRadio(seen.radio) ? (
              <RadioButton
                plays={seen.radio}
                keys={!fingers}
                turn={() => listens.current?.turn()}
              />
            ) : null
          }
          hint={
            seen?.hint && (
              // Another one is another box, so it comes in again.
              <HintLine
                key={seen.hint}
                {...{ id: seen.hint, thumbs: fingers, quota: seen.day !== null }}
              />
            )
          }
          news={news}
          guide={leads?.guide ?? null}
          going={leads?.going ?? null}
          open={() => setPhone("apps")}
          openMap={() => setPhone("map")}
          openGuide={setPhone}
          keys={!fingers}
        />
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
      {vitals && <Eyes v={vitals} />}
      {seen && <LawLine law={seen.law} />}
      {seen && <Cuffed law={seen.law} keys={!fingers} yields={() => world?.giveUp()} />}
      {vitals && <Down v={vitals} keys={!fingers} giveUp={() => world?.giveUp()} />}
      {vitals && (
        <InBed
          v={vitals}
          keys={!fingers}
          getUp={() => world?.getOutOfBed()}
          goOutside={() => world?.discharge()}
        />
      )}
      {seen?.sign && !speaks(seen.law) && !minded(seen.casino) && (
        // Another place is another label, so it comes up again.
        <p
          className={seen.sign.small ? "cod-play-enter cod-play-room" : "cod-play-enter"}
          key={seen.sign.key}
          role="status"
        >
          {!seen.sign.small && <small>{seen.sign.over}</small>}
          <strong>{seen.sign.name}</strong>
          {seen.sign.under && <span>{seen.sign.under}</span>}
        </p>
      )}
      {seen?.unwanted && (
        <p className="cod-play-refused" role="alert">
          <strong>{SHUT[seen.unwanted][0]}</strong>
          <span>{SHUT[seen.unwanted][1]}</span>
        </p>
      )}
      {seen && !seen.unwanted && !speaks(seen.law) && <CasinoEyes {...seen.casino} />}
      {seen?.found && (
        <p className="cod-play-found" key={`found ${seen.found.times}`} role="status">
          + {FOUND[seen.found.what]}
        </p>
      )}
      {seen?.haul && (
        <p className="cod-play-found" data-haul key={`haul ${seen.haul.times}`} role="status">
          {seen.haul.text}
        </p>
      )}
      {seen?.plays && (
        <Casino
          {...seen.plays}
          {...{ covers, cash: seen.score, handle: casino, mates: view.others }}
          keys={!fingers && !brand}
          bet={(what, much) => world?.bet(what, much)}
          leave={() => world?.getUpFromTable()}
        />
      )}
      {seen?.fitting && (
        <Shades
          fitting={seen.fitting}
          funds={seen.team ?? seen.score}
          keys={!fingers && !brand}
          pick={(n) => world?.wears(n)}
          back={() => world?.putsBack()}
        />
      )}
      {seen && !seen.fitting && seen.goods.length > 0 && (
        <GoodsList
          goods={seen.goods}
          score={seen.team ?? seen.score}
          keys={!fingers && !brand}
          buy={(n) => world?.buy(n)}
        />
      )}
      {seen?.ride && (
        <section className="cod-play-board" aria-label="Next stops">
          <ol>
            {seen.ride.stops.map((s, i, all) => (
              // At the end of its line it turns round, and then the same stop comes twice.
              <li key={`${s.name} ${all.slice(0, i).filter((o) => o.name === s.name).length}`}>
                <span>{s.name}</span>
                <time>{waitText(s.seconds)}</time>
              </li>
            ))}
          </ol>
        </section>
      )}
      {seen?.board && (
        <section className="cod-play-board" aria-label="Departures">
          <strong>{seen.board.name}</strong>
          <ul>
            {seen.board.list.slice(0, 5).map((d) => (
              <li key={`${d.title} ${d.towards}`}>
                <b style={{ background: `rgb(${d.colour.join(" ")})` }}>{d.title}</b>
                <span>{d.towards}</span>
                <time>{waitText(d.in)}</time>
                {d.via.length > 0 && <small>{d.via.join(" · ")}</small>}
              </li>
            ))}
          </ul>
          {seen.board.list.length === 0 && (
            <span>
              {seen.board.ends ? "Last stop. Get on at the other side" : "Nothing comes here now"}
            </span>
          )}
        </section>
      )}
      <footer data-thumbs={fingers || undefined}>
        {vitals?.gown && !vitals.bed && (
          <button type="button" onClick={() => world?.discharge()}>
            {!fingers && <Key does="leave" />} Go outside
          </button>
        )}
        {!fingers && holds && (
          <button type="button" className="cod-play-help" {...hold(helps)}>
            <i style={{ scale: `${holds.part} 1` }} />
            <Key does="use" /> <span>{holds.label}</span>
          </button>
        )}
        {fingers && seen?.horn && awake && (
          <button type="button" className="cod-play-held" {...hold(horn)}>
            Horn
          </button>
        )}
        {seen?.special && (
          <button type="button" className="cod-play-held" {...hold(special)}>
            {!fingers && <Key does="special" />} {seen.special}
          </button>
        )}
        {/* With thumbs all of these are on the wheel (row 341). */}
        {!fingers &&
          wordsOf(seen?.actions ?? []).map(({ does, sign, label, off, act }) => (
            <button key={label} type="button" data-sign={sign} disabled={off} onClick={act}>
              {does && <Key does={does} />} {label}
            </button>
          ))}
        {!fingers && seen?.fence && (
          <button type="button" onClick={() => world?.climbOver()}>
            <Key does="hand" /> {seen.fence}
          </button>
        )}
        {/* These stay together, so whatever comes up beside them never moves them from under a thumb. */}
        <div className="cod-play-thumb">
          {seen && awake && !seen.law.cuffs && (
            <div className="cod-play-hands">
              {armed && (!fingers || seen.left !== null || seen.loads !== null) && (
                <Ammo
                  armed={seen.weapons.armed}
                  {...{ left: seen.left, clicks: seen.clicks, loads: seen.loads }}
                />
              )}
              {fingers ? (
                <ActionWheel
                  {...{ swap, weapons: seen.weapons }}
                  actions={seen.actions}
                  tap={most}
                />
              ) : (
                <WeaponWheel
                  {...{ swap, weapons: seen.weapons }}
                  take={(n) => world?.fight.take(n)}
                  handle={arms}
                />
              )}
            </div>
          )}
          {fingers && armed && !holds && !seen.fence && (
            <HitButton
              arm={armOf(seen.weapons.armed)}
              idle={seen.idle}
              thumb={thumb}
              small={leans && !seen.along}
              turn={first ? turnHead : null}
            />
          )}
          {other && (
            // Another job is another button, so a thumb that is still down does not run on.
            <button
              type="button"
              key={holds ? "help" : "main"}
              className="cod-play-main"
              data-help={holds !== null || undefined}
              {...hold(holds ? helps : hand)}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                if (holds) helps.current = true;
                // Before a fence it climbs, and does not run on as well.
                else if (!world?.climbOver()) hand.current = true;
              }}
            >
              {holds && <i style={{ scale: `1 ${holds.part}` }} />}
              <span>
                {holds?.short ??
                  (inCar ? stops : seen?.working ? "Lower" : (seen?.fence ?? "Climb"))}
              </span>
            </button>
          )}
        </div>
      </footer>
    </section>
  );
}
