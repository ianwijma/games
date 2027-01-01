/**
 * How every weapon is drawn: by itself, in the hands of who plays and of who does not, out of a car and on a bike, on the street, in the
 * air, and where it would come down. In `weapons.json` stands how many boxes each takes, with a code for all that is in them: where they
 * are, how big and in which colour. To see what is another one, print `paper.boxes()` on both sides. How to store it again:
 * `map/testpins.ts`.
 */
import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { FLEET, vehicleOf } from "../drive/vehicles";
import { drawFinds } from "../features/finds/draw";
import { drawShells } from "../features/shells/draw";
import type { Shell } from "../features/shells/types";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { ARMS, type ArmId, armOf } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import type { Tool } from "../people/temper";
import { PLAIN, testSpot } from "../play/testspot";
import { sameStreet } from "../play/teststreet";
import type { World } from "../play/world";
import { FINDS } from "../shops/finds";
import type { Flow } from "../traffic/flow";
import { LOOKS } from "./armlooks";
import { drawAim, drawFlame, drawPools, drawShots } from "./arms";
import { gunner } from "./folk/armed";
import { figure } from "./folk/figure";
import type { Blow } from "./folk/pose";
import { drawGun } from "./gun";
import type { Layers } from "./layers";
import type { Life } from "./life";
import { drawLean } from "./seats";
import { SOLID_BYTES, Solids } from "./solids";

const holds = pinsIn(new URL("./weapons.json", import.meta.url));

/** One layer for everything, and a list of the lights. */
function page(calm = false) {
  const solids = new Solids();
  const glows: number[][] = [];
  const life = {
    ...{ solids, above: solids, dark: 0.5, calm, sea: null },
    layer: () => solids,
    roomAt: () => solids,
    line: (_: Flow, { x, y, h, dir }: { x: number; y: number; h: number; dir: number }) => {
      const at = () => solids.at(x, y, Math.cos(dir), Math.sin(dir), h);
      return { at, box: (...all: Parameters<Solids["box"]>) => at().box(...all) };
    },
    floor: () => 0.05,
    glow: (...all: [number, number, number, number[], number?]) => {
      glows.push(all.flat().map((v) => v ?? 0));
    },
    beams: () => {},
  } as unknown as Layers;
  const boxes = () => {
    const bytes = solids.out.done();
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return Array.from({ length: bytes.length / SOLID_BYTES }, (_, k) =>
      Array.from({ length: 10 }, (_, n) =>
        view.getFloat32(k * SOLID_BYTES + n * 4, true).toFixed(3),
      )
        .concat(`${view.getUint32(k * SOLID_BYTES + 40, true).toString(16)}`)
        .join(" "),
    );
  };
  /** How many boxes and lights, and a code for what is in them. */
  const code = () => {
    const all = boxes();
    const text = JSON.stringify([all, glows.map((g) => g.map((n) => n.toFixed(3)))]);
    const short = createHash("sha256").update(text).digest("hex").slice(0, 10);
    const lights = glows.length > 0 ? ` and ${glows.length} lights` : "";
    return all.length + glows.length === 0 ? "nothing" : `${all.length}${lights} ${short}`;
  };
  return { life, solids, boxes, code };
}
/** For every weapon, by its name. */
const each = (what: (number: number) => string[]): Record<string, string> =>
  Object.fromEntries(ARMS.map((a, n) => [a.id, what(n).join(", ")]));

const look = lookOf(FOLK.find((k) => k.name === "walker") as Kind, 7);
/** Nothing, and then a blow from its first moment to its last. */
const BLOWS: readonly (Blow | null)[] = [
  null,
  ...[0, 0.05, 0.12, 0.3, 0.8].map((part): Blow => ({ part, side: 1 })),
  { part: 0.3, side: -1 },
];
const stands = { steps: 1.3, pace: 1.2, state: "walk", clock: 7.7 } as const;

test("by itself: as it is, bigger, and with its barrels turned", () => {
  const drawn = each((n) =>
    (
      [
        [1, 0],
        [1.7, 0],
        [1, 0.5],
      ] as const
    ).map(([k, turn]) => {
      const { solids, code } = page();
      drawGun(solids.at(5, 3, 0.8, 0.6, 1), armOf(n).id, 0.2, 0.1, 1.2, k, turn);
      return code();
    }),
  );
  holds("by itself", drawn);
});

test("in the hands of who plays, before a blow and during it", () => {
  const drawn = each((arm) =>
    BLOWS.map((blow) => {
      const { solids, code } = page();
      figure(solids.at(5, 3, 0.8, 0.6, 1), look, { ...stands, arm, blow });
      return code();
    }),
  );
  holds("in their hands", drawn);
});

test("what they have on their back for it is there however they hold it", () => {
  const shows = (id: ArmId) => {
    const { solids, boxes } = page();
    gunner(solids.at(5, 3, 0.8, 0.6, 1), look, id, null);
    return boxes();
  };
  const ways = new Set<string>();
  for (const { id } of ARMS) {
    const own = LOOKS[id];
    if (!own) continue;
    const [was, before] = [own.worn, shows(id)];
    try {
      own.worn = (o) => {
        was?.(o);
        o.box([-0.5, -0.3], [-0.1, 0.1], [0.8, 1.2], [1, 2, 3]);
      };
      const more = shows(id).filter((box) => !before.includes(box));
      expect(more, `${id}, ${own.held}`).toHaveLength(1);
    } finally {
      own.worn = was;
    }
    ways.add(own.held);
  }
  expect([...ways].sort()).toEqual(["hip", "long", "short", "shoulder", "throws"]);
});

test("in the hands of who does not play", () => {
  const tools: Tool[] = [
    ...(["fists", "cane", "bat", "knife", "pistol", "shotgun", "rifle", "sniper"] as const),
    "rocket",
  ];
  const drawn = tools.map((tool) => {
    const moments = [null, { part: 0.3, side: 1 } as const].map((blow) => {
      const { solids, code } = page();
      figure(solids.at(5, 3, 0.8, 0.6, 1), look, { ...stands, tool, blow });
      return code();
    });
    return [tool, moments.join(", ")];
  });
  holds("tools", Object.fromEntries(drawn));
});

test("out of the window of a car, and on a bike", () => {
  const city = makeCity({ ...defaults(), ...PLAIN });
  const spot = testSpot(city);
  const { me, town } = sameStreet(city, spot)();
  const bike = FLEET.find((v) => v.family === "bike");
  // Not where they are in this city, or another map would draw another gun.
  const cars = [vehicleOf("merrow"), bike ?? vehicleOf("bobber")].map((vehicle) =>
    Object.assign(town.free(vehicle, [200, 60, 50], 0.5, spot.x, spot.y, 0.3), { x: 40, y: 30 }),
  );
  const drawn = each((arm) =>
    cars.map((car) => {
      const { life, code } = page();
      drawLean(life as Life, me, car, 1.1, look, arm, null, 2.2, 1);
      return code();
    }),
  );
  holds("out of a car and on a bike", drawn);
});

/** A world with nothing in it but what is asked of it here. */
const worldOf = (more: object) => ({ shop: 0, now: 3, safe: false, ...more }) as unknown as World;
const flow = {} as Flow;

test("everything that lies on the street", () => {
  const drawn = FINDS.map((what) => {
    const all = [{ id: 4, what, x: 5, y: 3, h: 1, shop: 0, much: 90, from: "" }];
    const { life, code } = page();
    drawFinds(life, flow, worldOf({ town: { systems: { finds: { all } } } }), 2.2);
    return [what, code()];
  });
  holds("on the street", Object.fromEntries(drawn));
});

test("everything that flies: just out of it, on its way, and while it lies there", () => {
  const kinds = [...new Set(ARMS.flatMap(({ gun }) => (gun ? [gun.shot] : [])))].filter(
    (shot): shot is Shell["what"] => shot !== "bullets" && shot !== "flame",
  );
  const moments = [
    { gone: 0.4, lies: 0 },
    { gone: 7, lies: 0 },
    { gone: 12, lies: 0.2 },
    { gone: 12, lies: 1.1 },
  ];
  // And for who does not want flashes. Only the first one, when that makes no difference.
  const drawn = kinds.map((what) => {
    const both = [false, true].map((calm) =>
      moments.map((moment) => {
        const own = { x: 5, y: 3, h: 1, dir: 0.6, far: 12, shop: 0, rests: 0 };
        const { life, code } = page(calm);
        const all = [{ ...own, what, ...moment }];
        drawShells(life, flow, worldOf({ town: { systems: { shells: { all } } } }), 2.2);
        return code();
      }),
    );
    return [what, [...new Set(both.map((all) => all.join(", ")))]];
  });
  holds("in the air", Object.fromEntries(drawn));
});

test("the light of what lies there blinks faster and faster, and the fire of a tank goes out", () => {
  const shows = (what: Shell["what"], more: Partial<Shell>) => {
    const own = { x: 5, y: 3, h: 1, dir: 0.6, far: 12, shop: 0, rests: 0, gone: 12, lies: 0 };
    const { life, code } = page();
    const shells = { all: [{ ...own, what, ...more }] };
    drawShells(life, flow, worldOf({ town: { systems: { shells } } }), 2);
    return code();
  };
  const blinks = (what: Shell["what"], until: number) =>
    Array.from({ length: 48 }, (_, k) =>
      shows(what, { lies: ((k + 1) / 48) * until }).includes("lights") ? "*" : ".",
    ).join("");
  expect(blinks("grenade", 1.2)).toBe("***********.......****....****...**...**...**..*");
  // A bear lies there twice as long, and does the same in that time.
  expect(blinks("teddy", 2.4)).toBe(blinks("grenade", 1.2));
  expect([12, 16.1].map((gone) => shows("shell", { gone }).split(" ")[0])).toEqual(["8", "2"]);
  // What flies in a shop is only seen in there.
  expect(shows("rocket", { shop: 77 })).toBe("nothing");
});

test("the line of a bullet with the light at the end of the gun, and the fire where a bottle broke", () => {
  const trace = { x: 5, y: 3, h: 1, dir: 0.6, far: 12, arm: 2, car: null, hard: false };
  const shot = (since: number, first: boolean, calm = false) => {
    const { life, code } = page(calm);
    const fight = { traces: [{ ...trace, since, first }] };
    drawShots(life, flow, worldOf({ fight, hero: { rides: null } }));
    return code();
  };
  const fire = (left: number, wide: number) => {
    const { life, code } = page();
    const flames = [{ x: 5, y: 3, h: 1, left, wide, shop: 0, by: null }];
    drawPools(life, flow, worldOf({ town: { flames, together: () => true } }), 2.2);
    return code();
  };
  holds("a bullet and a fire", {
    "just now": shot(2.99, true),
    "a moment ago": shot(2.94, true),
    "not the first one": shot(2.99, false),
    "without flashes": shot(2.99, true, true),
    "long ago": shot(2.8, true),
    "a bottle": fire(5, 2.6),
    "almost out": fire(0.4, 2.6),
    "one thing in a shop": fire(5, 1.1),
  });
});

test("its flame, and where it would hit or come down", () => {
  const from = { x: 5, y: 3, h: 1, dir: 0.6 };
  const hero = { ...from, car: null, rides: null };
  const drawn = each((n) => {
    const flame = page();
    drawFlame(flame.life, flow, worldOf({ fight: { flame: () => 5 } }), from, n, 2.2);
    const aims = [null, { dir: 0.6, far: 9 }].map((winds) => {
      const { life, code } = page();
      const fight = { aims: 0.6, arm: armOf(n), winds, sight: () => ({ far: 9 }) };
      drawAim(life, flow, worldOf({ hero, fight }));
      return code();
    });
    return [flame.code(), ...aims];
  });
  holds("its flame, its aim, and held back", drawn);
  expect(Object.values(drawn).filter((line) => !line.startsWith("nothing"))).toHaveLength(1);
});
