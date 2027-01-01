// @vitest-environment jsdom
/** The list of places, for the app that does something with one: `where` is where that place is now, for who looks at the list now. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type Planning, paperFerry, planner, spotAt } from "../features/transit/testtransit";
import type { Spot } from "../play/goal";
import type { Place } from "../play/placepart";
import { PlaceList } from "./placelist";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
let box: HTMLElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});

test("where a place is, is asked at that moment, of who looks at the list: after they walked on, and for somebody else", () => {
  const paper = paperFerry();
  const [ann, bob] = [planner(paper), planner(paper)];
  const found: (Spot | null)[] = [];
  const draws = ({ world }: Planning) =>
    act(() =>
      root.render(
        <PlaceList
          world={world}
          pick={(place: Place, where) => {
            expect(place.name).toBe("Metro");
            found.push(where());
          }}
        />,
      ),
    );
  const press = () => {
    const metro = [...box.querySelectorAll("button")].find((b) => b.textContent === "Metro");
    if (!metro) throw new Error("There is no metro in the list");
    act(() => metro.click());
  };
  const closest = ({ travels, hero }: Planning) => travels.closest("metro", hero.x, hero.y);

  ann.puts(...spotAt(150, 100));
  draws(ann);
  press();
  const first = closest(ann);
  // The same list, and they are somewhere else by now.
  ann.puts(...spotAt(1350, 100));
  press();
  const second = closest(ann);
  // Somebody else looks at it: on the other island.
  bob.puts(...spotAt(4150, 100));
  draws(bob);
  press();
  const third = closest(bob);
  expect(found).toEqual([first, second, third]);
  expect(new Set(found.map((s) => `${s?.x},${s?.y}`)).size).toBe(3);
});

test("the app that has the list now hears of it, and not the one of before", () => {
  const ann = planner(paperFerry());
  const [old, now] = [vi.fn(), vi.fn()];
  for (const pick of [old, now]) {
    act(() => root.render(<PlaceList world={ann.world} pick={pick} />));
  }
  act(() => [...box.querySelectorAll("button")].find((b) => b.textContent === "Metro")?.click());
  expect([old.mock.calls.length, now.mock.calls.length]).toEqual([0, 1]);
});

test("nobody looks it up before the app asks for it", () => {
  const ann = planner(paperFerry());
  const asks = vi.spyOn(ann.travels, "closest");
  const pick = vi.fn();
  act(() => root.render(<PlaceList world={ann.world} pick={pick} />));
  const before = asks.mock.calls.length;
  act(() => [...box.querySelectorAll("button")].find((b) => b.textContent === "Metro")?.click());
  expect(pick).toHaveBeenCalledTimes(1);
  expect(asks).toHaveBeenCalledTimes(before);
  pick.mock.lastCall?.[1]();
  expect(asks).toHaveBeenCalledTimes(before + 1);
});
