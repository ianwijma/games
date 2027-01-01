/** The list of all places, friends and bags with a search over it (row 283), for every app that does something with a place. */
import { memo, useCallback, useMemo, useRef, useState } from "react";
import type { Spot } from "../play/goal";
import type { Place, PlaceGroup } from "../play/placepart";
import { movingOf, placesOf, search, spotOf } from "../play/places";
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

export function PlaceList({
  world,
  pick,
  more,
}: {
  world: World;
  /** `where`: looks up where that is now. Null: it is not in this city. */
  pick: (place: Place, where: () => Spot | null) => void;
  /** What moves, and is only in the list of this app. */
  more?: (world: World) => PlaceGroup;
}) {
  const [words, setWords] = useState("");
  // Which hotel is the closest does not change while they look at their phone. How far a friend is does, and who has a bag.
  const all = useMemo(() => placesOf(world), [world]);
  const found = useMemo(() => search(all, words), [all, words]);
  const own = more ? [more(world)].filter((g) => g.places.length > 0) : [];
  const moving = search([...movingOf(world), ...own], words);
  const now = useRef(pick);
  now.current = pick;
  const same = useCallback((p: Place) => now.current(p, () => spotOf(world, p.id)), [world]);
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
        <Groups groups={moving} pick={same} />
        <Groups groups={found} pick={same} />
        {found.length + moving.length === 0 && <p>Nothing here is called that.</p>}
      </div>
    </>
  );
}
