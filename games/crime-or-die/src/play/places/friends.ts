/** Who plays along, and how far away they are now. */
import type { PlacePart } from "../placepart";
import { farFrom } from "../placewords";
import type { World } from "../world";

export const friends: PlacePart<World["friends"][number]> = {
  list({ friends, hero }) {
    const places = friends.map((f) => {
      return { id: `friend-${f.id}`, name: f.name, sort: farFrom(hero, f) };
    });
    return { name: "Friends", places };
  },
  own: {
    begins: ["friend-"],
    find: (me, id) => me.friends.find((f) => `friend-${f.id}` === id),
    spot: (_, friend) => ({ x: friend.x, y: friend.y, friend: friend.id }),
    visit: (me, friend) => me.visitPavement(friend.x, friend.y),
  },
};
