/**
 * How the officers of a patrol shoot, and soldiers: on their feet, past each other into a shop, and out of the window of their car. At whom
 * says `police.ts`, and with what `army.ts`. No screen.
 */
import { numberOfArm } from "../../people/arms";
import type { Walker } from "../../traffic/walker";
import { between, towards } from "../afoot";
import { OFFICER, shooterFor } from "../army";
import { carOf } from "../guest";
import { FROM_WINDOW, SHAKY } from "../law";
import { shooterOf } from "../lives";
import type { Loose } from "../loose";
import type { Officer } from "../officer";
import { JOG } from "./numbers";
import { TICK } from "../patroltick";
import type { Side } from "../policecar";
import { sideOf } from "../policecars";
import type { Spot } from "../premises";
import { windowOf } from "../shots";
import type { Patrol } from "../patrol";

/** Metres between two officers who shoot into a shop beside each other. */
const ELBOWS = 1.1;
const ROCKET = numberOfArm("rocket");
/** Who sits beside the driver, and shoots out of the window. In a carrier of the army that is always one with a rifle. */
const BESIDE = { police: "officer", fbi: "agent", army: "soldier" } as const satisfies Record<
  Side,
  string
>;

  /**
   * At heat 3 they shoot, and arrest nobody any more: not who stands still, lies on the ground or stops the car (feedback
   * 197). Every one of them does, at whoever is closest (feedback 255). True while they stand there with a gun in their hands.
   */
  export function shoots(unit: Patrol, o: Officer, w: Walker): boolean {
    const { police } = unit;
    const { floor } = o;
    let gun = shooterFor(w.kind.name);
    const target = police.targetFor(w, floor, gun.far);
    if (!target) {
      o.aims = 0;
      return false;
    }
    const { who } = target;
    const at = carOf(who.hero) ?? who.hero;
    if (!floor && who.shop !== 0 && makesRoom(unit, o, w, at)) return true;
    // Nobody fires a rocket at who stands right before them, or in a shop.
    const rocket = gun.arm === "rocket" && who.shop === 0 && between(w, at) >= gun.near;
    if (gun.arm === "rocket" && !rocket) gun = OFFICER;
    [w.state, w.v] = ["fight", 0];
    [w.dx, w.dy] = towards(w, at);
    unit.breathes(o);
    o.aims += TICK;
    if (o.aims < gun.draws || police.now < o.shot) return true;
    o.shot = police.now + gun.every * (0.8 + police.dice() * 0.5);
    [w.swings, w.swungAt] = [(w.swings + 1) & 255, police.town.flow.now];
    // The first one always goes past: that is the warning (row 325).
    const from = { x: w.x, y: w.y, h: w.low };
    if (rocket) {
      // Where they are now, and not where they will be: whoever drives on is past it.
      const off = (police.dice() - 0.5) * 0.06 + (o.warned ? 0 : police.dice() < 0.5 ? -0.2 : 0.2);
      const dir = Math.atan2(w.dy, w.dx) + off;
      const [x, y] = [w.x + Math.cos(dir), w.y + Math.sin(dir)];
      police.town.bombards(who, ROCKET, { x, y, h: w.low, dir }, gun.far + 6);
    } else {
      police.fires(from, who, o.warned ? 1 : 0, shooterOf(w.kind.name), { floor, gun });
    }
    o.warned = true;
    return true;
  }
  /**
   * They all ran to the same door. Who shoots into a shop from the street stands beside the others, and not on top of them. True
   * while they step aside. Whoever sees nothing there any more goes in.
   */
  function makesRoom(unit: Patrol, o: Officer, w: Walker, at: Spot): boolean {
    const [close] = unit.police.units
      .flatMap((u) => u.inShop(0))
      .filter((p) => p !== w && between(p, w) < ELBOWS)
      .sort((p, q) => between(p, w) - between(q, w));
    if (!close) return false;
    const [ux, uy] = towards(w, at);
    // Away from that one, across the line to who they shoot at.
    const side = (w.y - close.y) * ux - (w.x - close.x) * uy;
    const way = Math.abs(side) > 0.05 ? Math.sign(side) : w.id > close.id ? 1 : -1;
    unit.goes(o, w, { x: w.x - uy * way, y: w.y + ux * way }, JOG);
    return true;
  }
  /** Whoever sits beside the driver shoots out of the window, when there are two of them. */
  export function leansOut(unit: Patrol, car: Loose) {
    const { police } = unit;
    if (police.now < unit.shot || unit.officers.filter((o) => !o.w).length < 2) return;
    const kind = BESIDE[sideOf(car.vehicle.name) as Side];
    const gun = shooterFor(kind);
    const target = police.targetFor(car, null, Math.max(FROM_WINDOW, gun.far));
    if (!target) return;
    const { who } = target;
    const at = carOf(who.hero) ?? who.hero;
    unit.shot = police.now + gun.every * (1 + police.dice() * 0.8);
    const window = windowOf(car, Math.atan2(at.y - car.y, at.x - car.x));
    police.fires({ ...window, h: car.h }, who, SHAKY, shooterOf(kind), { own: car, gun });
  }
