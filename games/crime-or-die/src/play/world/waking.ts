/**
 * What time does to them, and getting up again: a friend helped them, they wake up in a hospital, a cell or the prison, or another day
 * begins. Lying in that bed: `indoors.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import type { Gear } from "../../people/arms";
import { BURNS, HELP_WINDOW } from "../../people/health";
import type { Unit } from "../../shops/unit";
import { carOf } from "../guest";
import { Part } from "../part";
import { POOL_HURTS } from "../shells";

export class Waking extends Part {
  /** A friend helped them up. */
  getUp() {
    if (this.me.vitals.condition !== "down") return;
    this.me.vitals.rise();
    Object.assign(this.me.hero, { down: 0, vx: 0, vy: 0 });
    this.me.mess.fires.delete(this.me.hero);
  }
  /** They were here before, and this is how they were and what they had. */
  comeBack(health: number, armour: number, gear: Gear) {
    this.me.vitals.resume(health, armour);
    this.me.fight.wear(gear);
    if (health <= 0) this.me.hero.down = 1;
  }
  /** What time does to them: they burn, it gets better, or nobody came. */
  recover() {
    const { vitals, hero } = this.me;
    if (vitals.condition === "up") {
      if (this.me.mess.burns(hero) && !hero.swims) this.me.hurt(BURNS * STEP, "fire");
      const walks = !carOf(hero) && !this.me.aboard && !this.me.safe && hero.z < 0.5;
      const { shells, friendlyFire } = this.me.town;
      const whose = friendlyFire ? null : this.me;
      if (walks && shells.holds(hero.x, hero.y, hero.h, this.me.shop, whose)) {
        this.me.mess.ignite(hero, 2.5);
        this.me.hurt(POOL_HURTS * STEP, "fire");
      }
      const inBoat = carOf(hero) !== null;
      // Oil that burns hurts everybody, whoever lit it (row 485).
      const heat = this.me.away || hero.z > 1 ? 0 : this.me.town.systems.oil.heat(hero, inBoat);
      if (heat > 0) {
        if (!inBoat && !hero.swims) this.me.mess.ignite(hero, 2.5);
        this.me.hurt(heat * STEP, "fire");
      }
    } else if (!this.me.arrested) hero.down = Math.max(hero.down, 0.5);
    // Everybody else left. Who just came in does not know yet who is here.
    const alone = this.me.friends.length === 0 && vitals.left < HELP_WINDOW - 2;
    if (vitals.condition === "down" && alone) this.me.giveUp();
    const gone = vitals.condition === "gone";
    if (!vitals.step(STEP)) return;
    if (gone) this.wake();
    else this.me.giveUp();
  }
  /** They went down with so much heat that they wake up in the prison (row 541). Stays true until they do. */
  sentenced = false;
  /** The prison with its cells, when this city has one that did not burn down. */
  get cells(): Unit | undefined {
    return this.me.prisons.find(
      (u) => u.mall?.civic?.site.id === "prison" && !this.me.town.stands.isScorched(u.house),
    );
  }
  /**
   * In a bed of the closest hospital that is open (row 307): on an island without one they wake up before the door of the
   * closest. Or in a cell of the closest station that is open, on whatever island that is (row 321). Or in the prison.
   */
  private wake() {
    const { hero, arrested } = this.me;
    const cells = this.sentenced ? this.cells : undefined;
    this.sentenced = false;
    [this.me.arrested, this.me.helmet] = [false, false];
    // They are not after who they had already, nor after who was that badly hurt.
    this.me.town.police.forgives(this.me);
    const what = arrested ? "police" : "hospital";
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - hero.x, p.y - hero.y);
    const [near] = this.me.flow.city.islands
      .flatMap((i, island) =>
        i.places.flatMap((p) => (p.kind === what ? [{ x: p.x, y: p.y, island }] : [])),
      )
      .sort((a, b) => far(a) - far(b));
    // Not in one that burns, or that burnt down.
    const whole = (u: Unit) => !this.me.town.stands.isScorched(u.house);
    const open = arrested ? this.me.stations : this.me.hospitals;
    const own = open.find((u) => u.house.island === near?.island && whole(u));
    // The police drive on until there is a station with a cell.
    const ward = cells ?? own ?? (arrested ? open.find(whole) : undefined);
    const { x, y } = ward ?? near ?? hero;
    this.wakeAt(x, y);
    if (ward) this.me.wakeIn(ward);
    this.me.woke++;
  }
  /** How often they woke up after an ambulance or the police took them: for who shows it. */
  woke = 0;
  /** On their feet on the pavement there, as good as new, out of whatever they were in. */
  private wakeAt(x: number, y: number) {
    const { hero, mess } = this.me;
    const still = { down: 0, h: 0, z: 0, vz: 0, vx: 0, vy: 0, swims: false, flails: false };
    this.me.send({ ...this.me.town.ground.pavement(x, y), ...still, rides: null });
    mess.fires.delete(hero);
    mess.gotUp(hero);
    this.me.vitals.wake();
    this.me.style.sober = 0;
  }
  /** Another day begins, in a city that is whole again. What they wear, their armour and their weapons they keep. */
  dawn(x: number, y: number) {
    const { machines } = this.me;
    machines.stop();
    machines.holds = null;
    [this.me.climbs.climbing, this.me.climbs.above, this.me.tending, this.me.last] = [
      null,
      0,
      null,
      null,
    ];
    this.me.shut = null;
    this.me.style.sober = 0;
    this.me.shops.clear();
    this.me.arrive(x, y);
    this.me.score = 0;
  }
  /** They come into the city there, with all they had. */
  arrive(x: number, y: number) {
    const { armour } = this.me.vitals;
    this.wakeAt(x, y);
    this.me.vitals.armour = armour;
  }
}
