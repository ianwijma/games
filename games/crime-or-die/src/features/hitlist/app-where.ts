/** What a place on their own hit list is called, for the app and for the line at the top. */
import type { World } from "../../play/world";

/** What that part of town is called, and the island when it is another one than they are on. */
export function placeOf({ flow, hero }: World, x: number, y: number): string {
  const { finder } = flow;
  const [there, here] = [finder.areaAt(x, y, true), finder.areaAt(hero.x, hero.y, true)];
  if (!there) return "the waterside";
  const abroad = here !== null && there.island !== here.island;
  return abroad ? `${there.name} on ${there.island}` : there.name;
}
