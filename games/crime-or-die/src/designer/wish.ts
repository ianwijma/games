/** What whoever plays wants at this moment, out of all that they hold down and point at. The game asks for it in every step. */
import type { CityView } from "../draw/index";
import { STEP } from "../drive/car";
import type { Wish } from "../play/wish";
import type { World } from "../play/world";
import { steerOf } from "./controller";
import type { Input } from "./input";
import { DEAD, FULL } from "./pad";
import { padFree } from "./pads";
import { pointedAt, steersNow, wheelOf } from "./steering";

/** How far the right stick has to be out to aim. */
const AIMING = 0.25;

export function wishOf(view: CityView, world: World, input: Input): () => Wish {
  const { pad, keys, thumb, mouse: m, hand, special, helps, horn } = input;
  return () => {
    // Whoever goes down lets go of everything. The button below their other thumb disappears then, and after that Safari can
    // forget to say that the first one went up: they would walk on by themselves when they wake up (feedback 336).
    if (world.vitals.condition !== "up") input.letsGo();
    const t = pad.stick;
    const goal = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
    // Keys are all or nothing, so the wheel turns there in a moment instead of at once.
    const most = STEP / (goal === 0 ? 0.08 : 0.12);
    input.ease += Math.max(-most, Math.min(most, goal - input.ease));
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
    const eased = pedals ? input.ease : 0;
    const shoots = c !== null && (c.on("rb") || (!drives && c.on("rt")));
    const { fire: pushed, tap, off, ...pushes } = thumb.read(performance.now());
    const fire = pushed || m.down || shoots;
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
      hand: hand.current || keys.has("hand"),
      run: hand.current || keys.has("run"),
      // Nobody runs in a car, so there that key is for the nitro.
      special: special.current || keys.has("special") || (world.nitro !== null && keys.has("run")),
      help: helps.current || keys.has("help"),
      horn: horn.current || keys.has("horn"),
    };
  };
}
