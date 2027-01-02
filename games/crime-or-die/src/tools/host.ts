/**
 * The cheats that need the owner's device: money, the clock, the weather, and a car out of thin air. Loaded only by a
 * test build's worker (`room/worker.ts` guards the import). As pure as the rules: no dice and no clock of their own.
 */
import { GameError } from "@games/game";
import { defineHostTools } from "@games/realtime";
import { landsOf } from "../map/lands";
import { MOST_HEAT } from "../play/law";
import { isBag } from "../room/checks";
import type { LiveCity } from "../room/city";
import { hourAt } from "../room/clock";
import type { Scratch } from "../room/game";
import type { Head } from "../room/head";
import { bank } from "../room/run";
import type { TownEvent } from "../room/wire";
import { CARS, LEFTS, MOST_CASH, SKIES } from "./lists";
import { cutsLong, LONG_PATH } from "./paths";
import { TEST_LAND, TO_TEST_LAND, testMaker } from "./testland";

/** Metres from the middle of somebody to the middle of the car they get. */
const BESIDE = 3.2;

export const tools = defineHostTools<Head, TownEvent, Scratch>({
  apply(head, _scratch, actor, id, args, ctx) {
    const city = ctx.world as LiveCity;
    const who = head.players[actor]?.name ?? "Somebody";
    const v = city.guests.get(actor);
    if (!v || !isBag(args)) throw new GameError("Not now");
    const mood = (note: string) => {
      ctx.emit({ k: "mood", later: head.later, sky: head.sky });
      return { note };
    };
    switch (id) {
      case "cash": {
        const { n } = args;
        if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MOST_CASH) {
          throw new GameError("That is no amount of money");
        }
        v.earned(n);
        return { note: `${who} gave themselves $${n.toLocaleString("en")}` };
      }
      case "heat": {
        const { police } = city.town;
        if (police.strength === "off") throw new GameError("There are no police in this world");
        const more = Math.min(MOST_HEAT, police.fileOf(v).heat + 1);
        police.accuse(v, more);
        return { note: `${who} gave themselves heat ${more}` };
      }
      case "calm": {
        city.town.police.forgives(v);
        return { note: `${who} paid off the police` };
      }
      case "call": {
        if (city.town.police.strength === "off") {
          throw new GameError("There are no police in this world");
        }
        city.town.police.reported(v.hero, false);
        return { note: `${who} called the police themselves` };
      }
      case "land": {
        landsOf(city.city).join(TEST_LAND, testMaker);
        return { note: `${who} went to a land far away. ${TO_TEST_LAND}` };
      }
      case "paths": {
        if (cutsLong(city.town.paths, v.hero) === 0) throw new GameError("Go to the jungle first");
        return { note: `${who} cut their way through the forest. ${LONG_PATH}` };
      }
      case "bank":
      case "left": {
        const { run } = head;
        if (run?.phase !== "day") throw new GameError("There is no day with a quota now");
        if (id === "bank") {
          const { n } = args;
          if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MOST_CASH) {
            throw new GameError("That is no amount of money");
          }
          v.earned(n);
          // All they had on them goes along, as at a teller.
          ctx.emit({ k: "banked", by: actor, much: bank(run, { has: v }) });
          ctx.emit({ k: "run", run });
          return { note: `${who} did not even go to the bank` };
        }
        const left = LEFTS.find((l) => l.value === args.left);
        if (!left) throw new GameError("There is no such time");
        run.until = city.time + Number(left.value);
        ctx.emit({ k: "run", run });
        return { note: `${who} turned the clock: ${left.label}` };
      }
      case "hour": {
        const hour = Number(args.hour);
        if (args.hour === "" || !Number.isInteger(hour) || hour < 0 || hour > 23) {
          throw new GameError("There is no such hour");
        }
        // Only the clock goes ahead. Trams and traffic go on as they were.
        head.later = (hour - hourAt(city.settings, city.time) + 24) % 24;
        return mood(`${who} made it ${hour}:00`);
      }
      case "weather": {
        const sky = SKIES.find((s) => s.value === args.sky);
        if (!sky) throw new GameError("There is no such weather");
        head.sky = sky.value;
        return mood(`${who} changed the weather: ${sky.label.toLowerCase()}`);
      }
      case "car": {
        const kind = CARS.find((c) => c.name === args.car);
        if (!kind) throw new GameError("There is no such car");
        const { hero } = v;
        if (v.away) throw new GameError("Not in here. Go outside first");
        const { x, y, dx, dy } = hero;
        // Beside them, looking the way they look, so it never lands on top of them.
        const off = BESIDE + kind.wide / 2 - 1;
        const spot = [x - dy * off, y + dx * off] as const;
        const paint = kind.colours[0]?.[0] ?? [200, 200, 200];
        const car = city.town.free(kind, paint, 0.5, ...spot, Math.atan2(dy, dx));
        // It is theirs, also when it is a police car or a tank.
        Object.assign(car, { driven: false, h: hero.h, by: v });
        return { note: `${who} got a ${kind.label} out of thin air` };
      }
      default:
        throw new GameError("There is no such cheat");
    }
  },
});
