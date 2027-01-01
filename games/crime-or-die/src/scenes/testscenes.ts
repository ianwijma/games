/** For the tests of the kit, `scenes*.test.ts`: the smallest scene that there is, and how to read what it kept. */
import { EMPTY, type Film, PLAIN, type Scene } from "./kit";


/** In the city of the example, and warm: most of what is tested here has nothing to do with that. */
export const WALK: Scene = {
  name: "example/walk",
  players: 1,
  warm: true,
  world: { ...PLAIN, ...EMPTY },
  play(on) {
    on.wish(0, { toward: 0, push: 0.6 });
    on.run(1.5);
    on.sure("further down the road", on.me(0).hero.x > on.spot.x + 2);
  },
};
interface Travelled {
  deliveries: { step: number; events: { k: string }[] }[];
}
export type Read = Record<string, Record<string, unknown>> & { step: number };
export const read = ({ prints }: Film) => prints.map((p) => JSON.parse(p) as Read);
export const heardBy = (id: string, print?: Read) => print?.hears?.[id] as Travelled;
