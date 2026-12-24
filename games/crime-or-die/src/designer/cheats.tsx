/**
 * The cheat app of the phone, only in PR previews and `next dev` (row 279). It is loaded on its own, so a release does
 * not even have the code: see `CHEATS` in `play.tsx` and `scripts/check-test-tools.mjs`.
 */
import { useMemo, useState } from "react";
import { ARMS } from "../play/arms";
import { FULL } from "../play/health";
import { placesOf, search, teleport } from "../play/places";
import type { World } from "../play/world";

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
    name: "Car on a highway",
    does: (w) => {
      w.visitHighway();
    },
  },
];

export function Cheats({ world, close }: { world: World; close: () => void }) {
  const [words, setWords] = useState("");
  const [done, setDone] = useState<string | null>(null);
  // Which hotel is the closest does not change while they look at their phone.
  const all = useMemo(() => placesOf(world), [world]);
  const found = useMemo(() => search(all, words), [all, words]);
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
      </div>
      <p className="cod-app-note" role="status">
        {done ? `${done}: done` : "Cheats are only in test versions"}
      </p>
      <h3>Teleport</h3>
      <input
        type="search"
        aria-label="Search a place"
        placeholder="Search: gun, burger, hotel"
        autoComplete="off"
        value={words}
        onChange={(e) => setWords(e.target.value)}
      />
      <div className="cod-places">
        {found.map(({ name, places }) => (
          <section key={name} aria-label={name}>
            <h4>{name}</h4>
            {places.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  if (teleport(world, p.id)) close();
                  else setDone(`${p.name} is not in this city`);
                }}
              >
                <b>{p.name}</b>
                {p.sort && <small>{p.sort}</small>}
              </button>
            ))}
          </section>
        ))}
        {found.length === 0 && <p>Nothing here is called that.</p>}
      </div>
    </>
  );
}
