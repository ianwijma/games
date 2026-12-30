/**
 * Six stars. The guest sits in a tank, so one soldier of the squad takes a rocket launcher, and they fire the cannon at the tank of
 * the army. The owner stands in the street: rifles, a sharpshooter, that tank and the helicopter of the army shoot at them. They
 * shoot a soldier, and the medic helps that one up.
 */
import type { Scene } from "../kit";
import { fires, QUIET } from "./street";

export const ARMY: Scene = {
  name: "law/army",
  players: 2,
  world: QUIET,
  play(on, door) {
    const { accuse, arm, chases, crewOf, flyingOver, inTheAir, neverHurt, SQUAD, squad } = door;
    const { x, y } = on.spot;
    door.policed(on.room);
    door.withoutBuses(on.town);
    // The helicopter needs ten seconds to get here.
    accuse(on.town, on.guest(0), 6);
    // They would not last three seconds here.
    for (const n of [0, 1]) neverHurt(on.me(n), true);
    const own = on.car("army-tank", x + 8, y);
    on.put(1, x + 8, y + own.wide / 2 + 0.6);
    on.put(0, x, y + 3);
    on.run(0.4);
    on.does(1, `Steal ${own.vehicle.label}`);
    arm(on.me(0), "sniper");
    const carrier = squad(on.town, "army-carrier", SQUAD, [x - 24, y, 0]);
    const tank = squad(on.town, "army-tank", ["soldier", "soldier"], [x + 30, y, Math.PI]);
    accuse(on.town, on.guest(1), 6);
    chases(on.town, carrier, on.guest(1));
    chases(on.town, tank, on.guest(0));
    const street = () => crewOf(carrier).flatMap(({ w }) => w ?? []);
    on.until("the whole squad on the street", 5, () => street().length > 4);
    const rocketeer = () => crewOf(carrier).some((o) => o.kind === "rocketeer");
    on.until("one of them with a rocket launcher", 2, rocketeer);

    const all = street();
    const target = all.find((w) => w.kind.name === "soldier");
    if (target) on.wish(0, fires(on.me(0).hero, target));
    on.until("a soldier goes down", 2, () => all.some((w) => w.hurt));
    on.wish(0);
    const down = all.find((w) => w.hurt);
    // Not at the squad: their medic has work to do. The barrel has to turn there first.
    on.wish(1, fires(own, tank.spot));
    const shells = new Set<boolean>();
    const looks = () => {
      for (const s of inTheAir(on.town)) if (s.what === "shell") shells.add(s.by?.police === true);
    };
    on.run(1.5, looks);
    on.wish(1);
    on.run(8, looks);
    on.sure("a shell out of both tanks", shells.size === 2);
    on.sure("the medic helped them up", down?.hurt === false);
    on.until("the helicopter fires", 2, () => flyingOver(on.town)?.gun === "fires");
    // From here on it counts what hits them.
    neverHurt(on.me(0), false);
    on.run(0.7);
    on.sure("that hurts", on.me(0).vitals.health < 100);
  },
};
