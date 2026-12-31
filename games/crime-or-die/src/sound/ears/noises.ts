/** What the rules themselves say can be heard, with `mess.noise`: blasts, blows, things that break, somebody who shouts. */
import { STARS } from "../../play/bang";
import type { Noise } from "../../play/mess";
import type { SoundName } from "../bank";
import type { Ear, Hearing } from "../parts";
import { COINS } from "./money";
import { from, LATE, off, one, REACH } from "./say";

/** From this far away a blast is only a rumble. */
const FAR = 80;
/** What breaks, by what it was made of. All the rest is of iron. */
const BREAKS: Readonly<Record<string, SoundName>> = {
  ...{ glass: "glass", wood: "wood", leaves: "leaves", wall: "stone", pole: "clatter" },
};
const SHOUTS: readonly SoundName[] = ["hey", "heyHigh", "oi", "what"];
/** How hard their own car hits something, in metres per second, from which it crunches, and is as good as gone. */
const [BUMPS, CRASHES] = [3.2, 10];

export const noises = (): Ear => {
  const known = new WeakSet<object>();
  return {
    listen(at) {
      const { mess, now, shop } = at.world;
      for (const n of mess.noises) {
        if (known.has(n)) continue;
        known.add(n);
        // What lies right below the street is another place.
        if (at.first || now - n.since > LATE || n.place !== mess.place) continue;
        noise(at, n, shop !== 0);
      }
    },
  };
};
function noise(at: Hearing, n: Noise, inside: boolean) {
  const { here, out } = at;
  const { what, hard } = n;
  const say = (name: SoundName, reach: number, loud = 1) => from(at, name, n, reach, loud, inside);
  if (what === "blast") {
    const far = Math.hypot(n.x - here.x, n.y - here.y);
    if (far > FAR) from(at, "rumble", n, REACH.rumble, 1.3, true);
    else if (hard >= STARS) say(hard > 9 ? "blast" : "boom", REACH.blast);
    return;
  }
  if (what === "crash") {
    // Their own car: they sit in the middle of it.
    const name = hard < BUMPS ? "bump" : hard < CRASHES ? "crash" : "wreck";
    const loud = hard < BUMPS ? hard / BUMPS : hard < CRASHES ? 0.5 + hard / CRASHES / 2 : 1;
    out.play(name, { loud, rate: off(at, 0.08) });
    return;
  }
  if (what === "money") {
    // Their own comes with what they have on them.
    const own = Math.hypot(n.x - here.x, n.y - here.y) < 2;
    if (!own) say(hard < COINS ? "coin" : "cash", REACH.money);
  } else if (what === "shout") say(one(at, SHOUTS), REACH.voice);
  else if (what === "party") say("party", REACH.blast);
  else if (what === "plunge") say("splash", REACH.body);
  else if (what === "hit") {
    say(hard > 3 ? "body" : "thud", REACH.body, Math.min(1.3, 0.6 + hard / 12));
  } else if (what === "nick") say("thud", REACH.body, 0.8);
  else if (what === "dogs") say("bark", REACH.voice);
  else if (what === "scrape") say("scrape", REACH.breaks);
  else if (what === "punch" || what === "whack" || what === "bump") say(what, REACH.body);
  else say(BREAKS[what] ?? "clatter", REACH.breaks, what === "wall" ? 1.4 : 1);
}
