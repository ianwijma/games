/**
 * What begins and ends when somebody presses something: a key of the keyboard, or a button of a controller. Both go through the same
 * `press`. What they hold down is in `input.ts`.
 */
import type { CityView } from "../draw/index";
import { actionsOf, onlyOf } from "../play/actions";
import { nextOfAll } from "../play/groups";
import { DOES, type Does } from "../play/keys";
import type { World } from "../play/world";
import { AT_WHEEL, type Button, DOES_WHAT, HELD_FOR, SLOW } from "./controller";
import type { Input } from "./input";
import type { Listening } from "./listen";
import { doesNow } from "./ownkeys";
import { listenPad } from "./pads";

/** What counts for as long as its key is down. Everything else happens once. */
const HELD: ReadonlySet<Does> = new Set<Does>([
  ...(["up", "down", "left", "right", "hand", "run", "special", "horn"] as const),
]);
/** How far the right stick has to be out to point at a slice of the weapon wheel. */
const POINTS = 0.5;

export interface Presses {
  /** Whatever they press for it: what somebody wants to do begins. `again`: the key is still down. */
  press: (does: Does, again?: boolean) => void;
  lift: (does: Does) => void;
}

export function pressesOf({
  view,
  world,
  input: { keys, arms },
  hears,
  opens,
}: {
  view: CityView;
  world: World;
  input: Input;
  hears: Listening;
  /** Takes the phone out, with this app. */
  opens: (app: string) => void;
}): Presses {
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
        if (!world.deposit() && !world.enters() && !world.sell()) world.overTheSide();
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
      case "lamps":
        world.dims();
        break;
      case "moor":
        world.moors();
        break;
      case "radio":
        hears.turn();
        break;
      default:
        if (DOES[does].group === DOES.apps.group) opens(does);
    }
  };
  return {
    press: (does, again = false) => {
      if (HELD.has(does)) keys.add(does);
      if (does === "closer") view.zoomBy(0.85);
      if (does === "further") view.zoomBy(1 / 0.85);
      if (!again) once(does);
    },
    lift: (does) => {
      keys.delete(does);
      if (does === "use") keys.delete("help");
      if (does === "arms") arms.current?.release();
    },
  };
}

/** The keyboard. Gives what has to hear a key that goes down, and one that goes up. */
export function keyboardOf({
  world,
  input: { casino },
  presses: { press, lift },
  opens,
  busy,
  onStop,
  typed,
}: {
  world: World;
  input: Input;
  presses: Presses;
  opens: (app: string) => void;
  /** The phone is out, so the keys are for that. */
  busy: { readonly current: boolean };
  /** On the page of the map maker: back to the map. */
  onStop?: () => void;
  /** They play with keys now, and not with their fingers. */
  typed: () => void;
}) {
  const down = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || busy.current) return;
    if (world.seat && !e.repeat && (e.code === "Escape" || casino.current?.(e.code))) {
      if (e.code === "Escape") world.getUpFromTable();
      typed();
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
    else return;
    typed();
    e.preventDefault();
    e.stopPropagation();
  };
  const up = (e: KeyboardEvent) => {
    const does = doesNow(e.code);
    if (does) lift(does);
  };
  return { down, up };
}

/** The buttons of a controller. Its sticks and triggers are in `wish.ts`. Gives what stops it. */
export function controllerOf(
  world: World,
  { arms, thumb }: Input,
  { press, lift }: Presses,
): () => void {
  /** What every button of a controller that is down began. */
  const began = new Map<Button, Does>();
  /** And those that have to stay down for a moment first: since when they are. */
  const waits = new Map<Button, number>();
  return listenPad(({ c, pressed, at }) => {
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
}

/** The wheel of a mouse. While the weapons are open it is for those, and otherwise it zooms. */
export const zoomsOf =
  (view: CityView, { arms }: Input) =>
  (e: WheelEvent) => {
    if ((e.target as Element).closest(".cod-play-board, .cod-phone-back")) return;
    e.preventDefault();
    // A mouse counts in lines in some browsers, a touchpad always in pixels.
    const pixels = e.deltaMode === 1 ? e.deltaY * 24 : e.deltaY;
    // While the weapons are open it is for those.
    if (arms.current?.turn(pixels)) return;
    view.zoomBy(Math.exp(Math.max(-120, Math.min(120, pixels)) * (e.ctrlKey ? 0.008 : 0.0016)));
  };
