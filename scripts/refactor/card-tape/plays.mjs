// For `card-tape.mjs`: every call to the graphics card, in its order and with all it was given, from the first line of the constructor of a
// view on. `TAPE_OF` is the game in the checkout that plays.
import { expect, test, vi } from "vitest";

const from = (path) => import(/* @vite-ignore */ `${process.env.TAPE_OF}/src/${path}.ts`);
const LINES = "tram-and-express-and-metro";
/** One small island with everything on its lines, for the stories, and two with hills and a railway, for the moments. */
const SMALL = { "island-count": 1, "hub-size": 2.5, hilliness: "hilly", seed: "h" };
const HILLS = { ...SMALL, "island-count": 2, railway: true, seed: "k" };

test("every call to the card", { timeout: 1_200_000 }, async () => {
  const { makeCity } = await from("map/generate");
  const { hashText } = await from("map/num");
  const { defaults } = await from("map/settings");
  const { PLAIN } = await from("play/testspot");
  const { Card } = await from("draw/testcard");
  const { explores, MOMENTS } = await from("draw/testmoments");
  const { STORIES } = await from("draw/teststeps");
  const { codeOf, Studio } = await from("draw/testview");
  const { VIEWS, WORLDS } = await from("draw/testworlds");

  const tape = { calls: 0, code: 0 };
  // What the card made has the number of when it came.
  let [ids, next] = [new WeakMap(), 0];
  const says = (v) => {
    if (ArrayBuffer.isView(v)) return `${v.byteLength}:${codeOf(v)}`;
    if (v instanceof ArrayBuffer) return `${v.byteLength}:${codeOf(new Uint8Array(v))}`;
    if (typeof v !== "object" || v === null) return String(v);
    if (!ids.has(v)) ids.set(v, next++);
    return `#${ids.get(v)}`;
  };
  // The same card, with somebody in between who writes everything down.
  const { make } = Card.prototype;
  vi.spyOn(Card.prototype, "make").mockImplementation(function () {
    return new Proxy(make.call(this), {
      get(own, name) {
        const value = Reflect.get(own, name);
        if (typeof value !== "function") return value;
        return (...given) => {
          const back = value.apply(own, given);
          const made = typeof back === "object" && back ? says(back) : "";
          tape.calls++;
          tape.code ^= hashText(`${String(name)}(${given.map(says).join()})${made}`);
          tape.code = Math.imul(tape.code, 0x01000193);
          return back;
        };
      },
    });
  });

  const lines = [];
  const at = (name) => lines.push(`${name}: ${tape.calls} ${(tape.code >>> 0).toString(36)}`);
  const plays = (settings, all, before = () => {}, each = () => {}) => {
    const city = makeCity({ ...defaults(), ...settings, "transit-mix": LINES });
    [ids, next] = [new WeakMap(), 0];
    const studio = new Studio(city);
    at("a view and its city");
    before(studio, city);
    for (const [name, make] of Object.entries(all)) {
      each(studio);
      make(studio, city);
      at(name);
    }
    // Lost, back, forgotten, and the same city again.
    studio.card.lose();
    studio.view.revive();
    at("revive");
    studio.view.clear();
    at("clear");
    studio.view.addCity(city);
    studio.run(0.1);
    at("the city again");
    studio.close();
  };
  plays({}, { ...VIEWS, ...WORLDS });
  plays({ ...PLAIN, ...SMALL }, STORIES);
  plays({ ...PLAIN, ...HILLS }, MOMENTS, explores, (studio) => studio.forgets());
  console.log(`TAPE\n${lines.join("\n")}\nEND`);
  expect(tape.calls).toBeGreaterThan(100_000);
});
