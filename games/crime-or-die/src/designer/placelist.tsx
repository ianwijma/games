/** The list of all places and friends with a search over it (row 283), for every app that does something with a place. */
import { memo, useCallback, useMemo, useRef, useState } from "react";
import { friendsOf, type Place, type PlaceGroup, placesOf, search } from "../play/places";
import type { World } from "../play/world";

/** Hundreds of buttons, so only drawn again when somebody types. */
const Groups = memo(function Groups({
  groups,
  pick,
}: {
  groups: readonly PlaceGroup[];
  pick: (place: Place) => void;
}) {
  return groups.map(({ name, places }) => (
    <section key={name} aria-label={name}>
      <h4>{name}</h4>
      {places.map((p) => (
        <button key={p.id} type="button" onClick={() => pick(p)}>
          <b>{p.name}</b>
          {p.sort && <small>{p.sort}</small>}
        </button>
      ))}
    </section>
  ));
});

export function PlaceList({ world, pick }: { world: World; pick: (place: Place) => void }) {
  const [words, setWords] = useState("");
  // Which hotel is the closest does not change while they look at their phone. How far a friend is does.
  const all = useMemo(() => placesOf(world), [world]);
  const found = useMemo(() => search(all, words), [all, words]);
  const friends = search([friendsOf(world)], words).filter((g) => g.places.length > 0);
  const now = useRef(pick);
  now.current = pick;
  const same = useCallback((p: Place) => now.current(p), []);
  return (
    <>
      <input
        type="search"
        aria-label="Search a place"
        placeholder="Search: gun, burger, hotel"
        autoComplete="off"
        value={words}
        onChange={(e) => setWords(e.target.value)}
      />
      <div className="cod-places">
        <Groups groups={friends} pick={same} />
        <Groups groups={found} pick={same} />
        {found.length + friends.length === 0 && <p>Nothing here is called that.</p>}
      </div>
    </>
  );
}
