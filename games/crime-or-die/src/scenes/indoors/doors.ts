/**
 * Straight to a door, as the list of places and the cheats do it. A guest is before every kind of shop and building of the city, one after
 * the other: what is the closest depends on where they were before. Every step they say where they are, so two steps at each are enough.
 */
import type { Unit } from "../door";
import type { Scene } from "../kit";
import { QUIET, stallIn } from "./ways";

export const DOORS: Scene = {
  name: "indoors/doors",
  players: 2,
  world: QUIET,
  play(on, door) {
    const me = on.me(1);
    const { SENDS, STEP } = door;
    let places = 0;
    const looks = () => {
      places++;
      on.run(STEP * 2);
    };
    // Part of the shops is worked out already, as when somebody plays for a while.
    me.explore(40);
    for (const kind of ["coffee", "guns", "coffee", "supermarket", "coffee"]) {
      on.sure(`a shop: ${kind}`, me.visit(kind) !== null);
      looks();
    }
    for (const sends of Object.values(SENDS)) if (sends(me)) looks();
    on.sure("most kinds of places are in this city", places > 20);

    // The closest three of each, seen from where the one before was.
    const lists: readonly (() => readonly Unit[])[] = [
      ...[() => me.hospitals, () => me.stations, () => me.prisons, () => me.banks],
      ...[() => me.malls, () => me.hotels, () => me.warehouses],
    ];
    for (const all of lists) {
      for (const u of all().slice(0, 3)) {
        if (me.visitMall(u.key)) looks();
      }
    }
    for (const den of me.dens.slice(0, 3)) {
      const [x, y] = door.denDoor(den, 3);
      me.send({ x, y });
      looks();
    }
    // What the list of places shows is the same spot, before anybody goes there.
    for (const at of [me.shopDoor("arcade"), me.shopDoor("barber"), me.cartSpot("cart-hotdog")]) {
      if (!at) continue;
      me.send(at);
      looks();
    }
    on.sure("nobody has a door for what is not there", !me.visitMall("") && !me.visitCart(""));
    on.sure("no such shop", me.visit("") === null && me.shopDoor("") === null);

    // Whoever is sent out of a station is not in it any more.
    const { island, station, at, kind } = stallIn(on.city);
    door.onPlatform(me, island, station, at.a, at.b, kind);
    on.run(0.1);
    on.sure("in a station", me.travels?.now?.kind === "station");
    on.sure("and out of it", me.visit("coffee") !== null && me.travels?.now === null);
    on.run(0.2);
    // Once every shop is worked out the closest one is still the same.
    for (const kind of ["guns", "coffee"]) {
      on.sure(`again: ${kind}`, me.open.length > 0 && me.visit(kind) !== null);
      looks();
    }
    on.run(0.3);
  },
};
