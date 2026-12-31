/**
 * What one kind of place in the lists of the phone is, such as the banks: its group in the list, where one of them is, and how the cheat
 * gets there. Only types, and it knows none of the kinds: the lists of them are in `places.ts`.
 *
 * - **A place is an id and what it says.** Somebody picks one, and only then somebody asks where it is. So the same id has to find the
 *   same place, for as long as it is there.
 * - **No two kinds have ids that begin alike,** or the first of them takes those of the other. A test looks at all of them.
 * - **Where it is and where the cheat puts you are not always the same:** beside somebody with a job, and not on top of them.
 * - **What it asks goes through `me`.** Nothing here runs in every step: only when a list opens, and when somebody picks something.
 */
import type { Spot } from "./goal";
import type { World } from "./world";

export interface Place {
  /** What it is called in this list, the same for as long as the city is there. */
  id: string;
  name: string;
  /** What it is, in plain words: most names are jokes. */
  sort?: string | undefined;
}
export interface PlaceGroup {
  name: string;
  places: Place[];
}

/** `One`: what an id stands for, such as a friend. */
export interface PlacePart<One = unknown> {
  /** Its group, with what is in it now. With nothing in it nobody sees it. */
  list(me: World): PlaceGroup;
  /**
   * What only its own ids do. **A building has none of this:** its id is its name in the city, and `places.ts` finds it like a shop. So
   * does what is not there any more, such as a friend who left: nothing is called that, so there is no such place.
   */
  own?: {
    /** How its ids begin. Nobody asks it for another one. */
    begins: readonly string[];
    /** Undefined: it is not there, or not any more. */
    find(me: World, id: string): One | undefined;
    /** Null: this city has none. Without this nobody shows the way to it: only the cheat goes there. */
    spot?(me: World, one: One): Spot | null;
    /** Puts them there, to try it. False: there is none. */
    visit(me: World, one: One): boolean;
  };
}
