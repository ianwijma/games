/**
 * The cheat app of the phone, only in PR previews and `next dev` (row 279). It is loaded on its own, so a release does
 * not even have the code: see `CHEATS` in `play.tsx` and `scripts/check-test-tools.mjs`.
 */
import { useTestTools } from "@games/react";
import { useState } from "react";
import { ARMS } from "../play/arms";
import { FULL } from "../play/health";
import { teleport } from "../play/places";
import type { World } from "../play/world";
import { CARS, HOURS, LEFTS, SKIES } from "../tools/lists";
import { PlaceList } from "./placelist";

/** What everybody notices. The owner's device does it, and says in the chat who asked: see `tools/host.ts`. */
const PICKS = [
  { id: "hour", arg: "hour", label: "Change the time", options: HOURS },
  { id: "weather", arg: "sky", label: "Change the weather", options: SKIES },
  {
    ...{ id: "car", arg: "car", label: "Get a car" },
    options: CARS.map(({ name, label }) => ({ value: name, label })),
  },
] as const;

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
    does: ({ fight }) => fight.wear(ARMS.map(({ gun }) => gun?.most ?? 0)),
  },
  {
    // There are no police yet. A bank already asks.
    name: "Heat on or off",
    does: (w) => {
      w.heat = w.heat > 0 ? 0 : 2;
    },
  },
  {
    name: "Car on a highway",
    does: (w) => {
      w.visitHighway();
    },
  },
];

export function Cheats({
  world,
  quota,
  close,
}: {
  world: World;
  /** There are days with a quota here. */
  quota: boolean;
  close: () => void;
}) {
  const [done, setDone] = useState<string | null>(null);
  // Only in a room. On the map page there is no owner's device to ask.
  const tools = useTestTools();
  return (
    <>
      <div className="cod-gifts">
        {GIFTS.map(({ name, does }) => (
          <button
            key={name}
            type="button"
            onClick={() => {
              does(world);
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
      <h3>Teleport</h3>
      <PlaceList
        world={world}
        pick={(p) => {
          if (teleport(world, p.id)) close();
          else setDone(`${p.name} is not in this city`);
        }}
      />
    </>
  );
}
