/**
 * What everybody has on their own list in a round (row 50): another one every morning, and what became of each job. The rules of such a
 * list: `play/hitlist.ts`. Where the jobs are: `aims.ts`.
 */
import { isBag, text } from "../../room/checks";
import { NEW_LIST } from "../../room/clock";
import type { RoundPart } from "../../room/roundpart";
import { isDay } from "../../room/run";
import { isDone, lookAt, readHits } from "./rules";

/** Every so many ticks it looks at the lists, and how many of those looks later also at which shops burned. */
const [LOOKS, BURNT] = [3, 15] as const;

export const HITS = {
  name: "hits",
  begins: () => ({}),
  // Whatever is no bag of lists counts as none: then everybody gets one. A list in there that has the wrong shape is refused.
  reads(raw) {
    const lists = Object.entries(isBag(raw) ? raw : {});
    return Object.fromEntries(lists.map(([id, list]) => [text(id, 80), readHits(list)]));
  },
  hears(own, { id, list }) {
    own[id] = list;
    return own;
  },
  reseats: (own, seats) =>
    Object.fromEntries(Object.entries(own).map(([id, list]) => [seats.get(id) ?? id, list])),
  travels: () => ({}),
  // Only their own. The owner's device has those of everybody, and no use for them in the town.
  shows(page, own, me) {
    page.hits = own[me]?.hits ?? [];
  },

  steps(head, ctx) {
    const { world: city, random, tick } = ctx;
    const { run } = head;
    if (tick % LOOKS !== 0) return;
    const robbed = city.robbed.length;
    const dice = () => random.int(1_000_000) / 1_000_000;
    let made = false;
    for (const id of isDay(run) ? ctx.seats : []) {
      const v = city.guests.get(id);
      // Before they are in the city nobody knows what they have with them.
      if (!v?.pose) continue;
      const before = head.hits[id];
      const known = Object.entries(head.hits).flatMap(([o, l]) => {
        return !run || l.nr === run.day ? (o === id ? [] : [...l.hits]) : [];
      });
      const nr = run?.day ?? (before?.nr ?? 0) + 1;
      /** When they did the last one. Who roams free has no morning, so then the new ones come a while after that. */
      const last = Math.max(0, ...(before?.hits ?? []).map((h) => h.until));
      const again = before && isDone(before) && city.time - last > NEW_LIST;
      if (!before || before.nr === 0 || (run ? before.nr !== nr : again)) {
        // Finding all those places takes a moment, so one player at a time.
        if (made) continue;
        made = true;
        // In the first moment of a day their page can still say where they stood before it.
        const from = run ? city.home : v.hero;
        const list = city.aims.list(v, nr, from, known, head.police !== "off", dice);
        head.hits[id] = list;
        ctx.emit({ k: "hits", id, list });
        continue;
      }
      const whole = tick % (LOOKS * BURNT) === 0;
      const hits = before.hits.map((hit) => {
        if (hit.state === "done") return hit;
        const [now, what] = lookAt(hit, city.time, city.aims.facts(hit, v, whole));
        if (what === "done") {
          // Also when the bang that wrecked it knocked them over.
          v.earned(hit.pays);
          city.town.show({ kind: "money", x: v.hero.x, y: v.hero.y, h: 0, size: hit.pays });
          v.tally.hits++;
        }
        const all = [...known, ...before.hits];
        const next = what === "gone" ? city.aims.again(hit, v, all, dice) : now;
        // Nowhere to put another one: then it looks again in a moment, and nobody has to know.
        if (!next) return hit;
        if (what) ctx.emit({ k: "hit", to: id, hit, what });
        return city.aims.follow(next);
      });
      v.fell = false;
      if (hits.every((h, k) => h === before.hits[k])) continue;
      const list = { nr: before.nr, hits };
      head.hits[id] = list;
      ctx.emit({ k: "hits", id, list });
    }
    city.robbed.splice(0, robbed);
  },
} satisfies RoundPart<"hits">;
