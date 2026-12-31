/**
 * Six stars. The guest sits in a tank, so one soldier of the squad takes a rocket launcher, and they fire the cannon at the tank that
 * the army sends. The owner stands in the street: rifles, a sharpshooter, that tank and the helicopter of the army shoot at them. They
 * shoot a soldier, and the medic helps that one up. Lasting so long pays both of them.
 */
import type { Scene } from "../kit";
import { fires, QUIET } from "./street";

export const ARMY: Scene = {
  name: "law/army",
  players: 2,
  world: QUIET,
  play(on, door) {
    const { accuse, arm, chases, crewOf, fileOn, flyingOver, inTheAir, neverHurt } = door;
    const { x, y } = on.spot;
    door.policed(on.room);
    door.withoutBuses(on.town);
    // The helicopter needs ten seconds to get here.
    accuse(on.town, on.guest(0), 6);
    const file = fileOn(on.town, on.guest(0));
    on.sure("the first tank after 25 seconds", Math.abs(file.tank - on.town.now - 25) < 0.1);
    file.tank -= 24.5;
    // They would not last three seconds here.
    for (const n of [0, 1]) neverHurt(on.me(n), true);
    const own = on.car("army-tank", x + 8, y);
    on.put(1, x + 8, y + own.wide / 2 + 0.6);
    on.put(0, x, y + 3);
    on.run(0.4);
    on.does(1, `Steal ${own.vehicle.label}`);
    arm(on.me(0), "sniper");
    const carrier = door.squad(on.town, "army-carrier", door.SQUAD, [x - 24, y, 0]);
    accuse(on.town, on.guest(1), 6);
    chases(on.town, carrier, on.guest(1));
    const shells = new Set<boolean>();
    const looks = () => {
      for (const s of inTheAir(on.town)) if (s.what === "shell") shells.add(s.by?.police === true);
    };
    const until = (what: string, seconds: number, done: () => boolean) => {
      for (let t = 0; t < seconds && !done(); t += 0.1) on.run(0.1, looks);
      on.sure(what, done());
    };
    const street = () => crewOf(carrier).flatMap(({ w }) => w ?? []);
    until("the whole squad on the street", 5, () => street().length > 4);
    const rocketeer = () => crewOf(carrier).some((o) => o.kind === "rocketeer");
    until("one of them with a rocket launcher", 2, rocketeer);

    const all = street();
    const target = all.find((w) => w.kind.name === "soldier");
    if (target) on.wish(0, fires(on.me(0).hero, target));
    until("a soldier goes down", 2, () => all.some((w) => w.hurt));
    on.wish(0);
    const down = all.find((w) => w.hurt);

    // Over the traffic lanes until it sees them, as every car of theirs.
    const tank = () => door.squadsIn(on.town).find((u) => u.tank)?.car;
    until("the tank of the army is there", 5, () => tank() !== undefined && tank() !== null);
    until("it fires", 3, () => shells.has(true));
    const cash = [0, 1].map((n) => on.guest(n).money);
    until("the medic helped them up", 6, () => down?.hurt === false);
    const goal = tank();
    if (goal) on.wish(1, fires(own, goal));
    until("a shell of the guest", 3, () => shells.has(false));
    on.wish(1);
    until("the helicopter aims", 5, () => flyingOver(on.town)?.gun === "aims");
    // The last shell threw them far away from where its bullets come down.
    const it = flyingOver(on.town);
    if (it) on.put(0, it.gx + 2, it.gy);
    until("it fires", 2, () => it?.gun === "fires");
    // From here on it counts what hits them. They burn too, but that is half a point each time.
    neverHurt(on.me(0), false);
    let most = 0;
    for (let k = 0; k < 8; k++) {
      const before = on.me(0).vitals.health;
      on.run(0.1);
      most = Math.max(most, before - on.me(0).vitals.health);
    }
    on.sure("its bullets hit them", most > 2);
    on.sure(
      "ten seconds of six stars pay both of them",
      cash.every((had, n) => on.guest(n).money > had),
    );
  },
};
