/**
 * The cheat app of the phone, only in PR previews and `next dev` (row 279). It is loaded on its own, so a release does
 * not even have the code: see `CHEATS` in `ownapps.tsx` and `scripts/check-test-tools.mjs`.
 */
import { useTestTools } from "@games/react";
import { useState } from "react";
import { JUNGLE } from "../map/jungle/jungle";
import { landsOf } from "../map/lands";
import { ARMS, mostFor } from "../people/arms";
import { FULL } from "../people/health";
import { MOST_HEAT } from "../play/law";
import { shipsOf, teleport } from "../play/places";
import type { World } from "../play/world";
import { visitHighway } from "../play/world/visits";
import { GROUPS } from "../sound/bank";
import { mixer } from "../sound/mixer";
import { CARS, HOURS, LEFTS, SKIES } from "../tools/lists";
import { TEST_LAND, TO_TEST_LAND, testMaker } from "../tools/testland";
import { PlaceList } from "./placelist";
import { Switch } from "./switch";

/** What everybody notices. The owner's device does it, and says in the chat who asked: see `tools/host.ts`. */
const PICKS = [
  { id: "hour", arg: "hour", label: "Change the time", options: HOURS },
  { id: "weather", arg: "sky", label: "Change the weather", options: SKIES },
  {
    ...{ id: "car", arg: "car", label: "Get a car" },
    options: CARS.map(({ name, label }) => ({ value: name, label })),
  },
] as const;

interface Lasting {
  name: string;
  about: string;
  is: (w: World) => boolean;
  set: (w: World, on: boolean) => void;
}
/** All that makes somebody invincible. Each has a switch of its own too. */
const ARMOUR_OF_IRON: readonly Lasting[] = [
  {
    ...{ name: "Endless bullets", about: "Every gun you have, and what you throw" },
    is: ({ fight }) => fight.endless,
    set: ({ fight }, on) => fight.never(on),
  },
  {
    ...{ name: "Endless health", about: "Things still hit you, but you never go down" },
    is: ({ vitals }) => vitals.endless.health,
    set: ({ vitals }, on) => {
      vitals.endless.health = on;
      if (on) vitals.heal(FULL);
    },
  },
  {
    ...{ name: "Endless armour", about: "Your vest is always as good as new" },
    is: ({ vitals }) => vitals.endless.armour,
    set: ({ vitals }, on) => {
      vitals.endless.armour = on;
      if (on) vitals.protect();
    },
  },
  {
    ...{ name: "Never knocked over", about: "No explosion, car, blow or fall gets you down" },
    is: ({ vitals }) => vitals.steady,
    set: ({ vitals }, on) => {
      vitals.steady = on;
    },
  },
];
/** What stays on until they turn it off (feedback 242). */
export const ENDLESS: readonly Lasting[] = [
  {
    ...{ name: "Boilerman", about: "Invincible, in a suit of steel: the next four in one" },
    is: (w) => ARMOUR_OF_IRON.every((e) => e.is(w)),
    set: (w, on) => {
      for (const e of ARMOUR_OF_IRON) e.set(w, on);
    },
  },
  ...ARMOUR_OF_IRON,
  {
    ...{ name: "Nitro everything", about: "Hold the button in any car or boat, also the big ship" },
    is: ({ wild }) => wild,
    set: (w, on) => {
      w.wild = on;
    },
  },
];

/** What only changes whoever plays here. Their own device keeps count of that, so nobody else has to agree. */
const GIFTS: readonly { name: string; does: (w: World) => void }[] = [
  {
    name: "Full health",
    does: ({ vitals }) => {
      vitals.heal(FULL);
    },
  },
  { name: "Full armour", does: ({ vitals }) => vitals.protect() },
  {
    name: "Every weapon",
    does: ({ fight, town }) => fight.wear(ARMS.map((_, n) => mostFor(n, town.carry))),
  },
  {
    name: "Car on a highway",
    does: (w) => {
      visitHighway(w);
    },
  },
  {
    name: "To the jungle",
    does: (w) => {
      const land = landsOf(w.flow.city).all.find((k) => k.land.key === JUNGLE);
      if (!land) return;
      const { middle, reach } = land.land;
      // The beach that looks at the city: in from the sea until there is sand under their feet, and then a bit further.
      let x = middle.x - reach;
      while (x < middle.x && land.soil(x, middle.y) !== "sand") x += 2;
      w.send({ x: x + 5, y: middle.y, h: 0, z: 0 });
    },
  },
  {
    name: TO_TEST_LAND,
    does: (w) => {
      const { middle } = landsOf(w.flow.city).join(TEST_LAND, testMaker).land;
      w.send({ x: middle.x - 60, y: middle.y + 40, h: 0, z: 0 });
    },
  },
];

/** On the map page there is no owner's device, and no police until somebody asks for them. */
const LAW: readonly { id: string; name: string; does: (w: World) => void }[] = [
  {
    ...{ id: "heat", name: "One more heat" },
    does: (w) => {
      const { police } = w.town;
      police.strength = "normal";
      police.accuse(w, Math.min(MOST_HEAT, w.heat + 1));
    },
  },
  { ...{ id: "calm", name: "No heat" }, does: (w) => w.town.police.forgives(w) },
  {
    ...{ id: "call", name: "Call the police" },
    does: ({ town, hero }) => {
      town.police.strength = "normal";
      town.police.reported(hero, false);
    },
  },
];

export function Cheats({
  world,
  quota,
  close,
  teleport: openList,
  sounds,
}: {
  world: World;
  /** There are days with a quota here. */
  quota: boolean;
  close: () => void;
  /** To the list of places, and to that of all sounds. Both have a screen of their own. */
  teleport: () => void;
  sounds: () => void;
}) {
  const [done, setDone] = useState<string | null>(null);
  const [endless, setEndless] = useState(() => ENDLESS.map((e) => e.is(world)));
  // Only in a room. On the map page there is no owner's device to ask.
  const tools = useTestTools();
  return (
    <>
      <button type="button" className="cod-app-main" onClick={openList}>
        Teleport
      </button>
      <button type="button" className="cod-app-main" onClick={sounds}>
        Every sound
      </button>
      {ENDLESS.map(({ name, about, set }, n) => (
        <Switch
          key={name}
          id={`cod-cheat-${n}`}
          {...{ name, about, on: endless[n] === true }}
          set={(on) => {
            set(world, on);
            setEndless(ENDLESS.map((e) => e.is(world)));
          }}
        />
      ))}
      <div className="cod-gifts">
        {GIFTS.map(({ name, does }) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              // The owner's device has to know that land too. A moment later is fine: each page says itself whether its player swims.
              if (name === TO_TEST_LAND) tools?.run("land", {});
              does(world);
              setDone(name);
            }}
          >
            {name}
          </button>
        ))}
        {LAW.map(({ id, name, does }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (tools) tools.run(id, {});
              else does(world);
              setDone(name);
            }}
          >
            {name}
          </button>
        ))}
        {tools && (
          <>
            {[1000, 10_000].map((n) => (
              <button key={n} type="button" onClick={() => tools.run("cash", { n })}>
                + ${n.toLocaleString("en")}
              </button>
            ))}
            {quota && (
              <>
                <button type="button" onClick={() => tools.run("bank", { n: 5000 })}>
                  Bank $5,000
                </button>
                {LEFTS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => tools.run("left", { left: value })}
                  >
                    {label}
                  </button>
                ))}
              </>
            )}
            {PICKS.map(({ id, arg, label, options }) => (
              // It chooses something to do, not a setting: so it always goes back to its name.
              <select
                key={id}
                aria-label={label}
                value=""
                onChange={(e) => tools.run(id, { [arg]: e.target.value })}
              >
                <option value="">{label}</option>
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ))}
            <button
              type="button"
              onClick={() => {
                close();
                tools.open();
              }}
            >
              Speed and ping
            </button>
          </>
        )}
      </div>
      <p className="cod-app-note" role="status">
        {done ? `${done}: done` : "Cheats are only in test versions"}
      </p>
    </>
  );
}

/** Every sound of the game by its name, to say which one is not right. What goes on and on plays for two seconds. */
export function Sounds() {
  const [last, setLast] = useState<string | null>(null);
  return (
    <>
      <p className="cod-app-note" role="status">
        {last ? `Played: ${last}` : "Tap one to hear it. Tell which name does not sound right."}
      </p>
      {GROUPS.map(([title, names]) => (
        <section key={title}>
          <h3>{title}</h3>
          <div className="cod-sounds">
            {names.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={last === name}
                onClick={() => {
                  mixer.try(name);
                  setLast(name);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

/** The third button for a spot on the big map (feedback 319): they are there at once, also in the water. */
export function Jump({
  world,
  spot,
  close,
}: {
  world: World;
  spot: { x: number; y: number };
  close: () => void;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        world.visitSpot(spot.x, spot.y);
        close();
      }}
    >
      Teleport
    </button>
  );
}

/** Every place of the city, on a screen of its own: hundreds of them, so the cheats are there at once (feedback 243). */
export function Teleport({ world, close }: { world: World; close: () => void }) {
  const [missing, setMissing] = useState<string | null>(null);
  return (
    <>
      {missing && (
        <p className="cod-app-note" role="status">
          {missing} is not in this city
        </p>
      )}
      <PlaceList
        world={world}
        more={shipsOf}
        pick={(p) => {
          if (teleport(world, p.id)) close();
          else setMissing(p.name);
        }}
      />
    </>
  );
}
