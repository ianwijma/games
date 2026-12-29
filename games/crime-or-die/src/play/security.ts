/**
 * Who guards a hospital (feedback 268). Somebody who makes trouble in there gets the guard after them, with a stick. When that
 * is not enough more guards come, and whoever goes on after that gets the police as well. Only the page of who plays there knows
 * where those guards stand, as in a police station. No screen.
 */
import type { Inside } from "../shops/inside";
import { HELP } from "../shops/shift";
import { BRAWLS } from "../traffic/temper";
import type { World } from "./world";

/** - after: they come for you. calls: they ask for more of them. police: those are on their way too. */
export type Alarm = "after" | "calls" | "police";

/** Seconds that they stay after somebody who does nothing any more, and until nobody in the building remembers it. */
const [ANGRY, FORGETS] = [15, 50];
/**
 * When they call for help: after so many seconds of it, or after so many things that somebody did. Seconds until the first of
 * them is there, and between two of them.
 */
const [LONG, OFTEN, COMES, NEXT] = [6, 4, 3.5, 0.9];
/** Seconds with more guards there before whoever still goes on gets the police, and how much those want them then. */
const [WARNED, WANTED] = [3, 2];
/** Seconds between two looks round, and between two blows of all of them together. */
const [LOOKS, RESTS] = [0.5, 0.6];

const isGuarded = (inside: Inside): boolean => inside.unit.mall?.civic?.site.what === "hospital";
const houseOf = ({ unit }: Inside): string => `${unit.house.island}:${unit.house.index}`;

export class Security {
  /** The building it is about, and the floor they are on. */
  private house: string | null = null;
  private floor: Inside | null = null;
  /** Seconds that they are still after them, that it goes on already, and since nobody saw them there. */
  private angry = 0;
  private lasts = 0;
  private gone = 0;
  /** How many things they did, and how many of those with more guards there. */
  private did = 0;
  private worse = 0;
  /** Seconds until the next one of them comes. Null: nobody called. How many came to this floor, and since when. */
  private comes: number | null = null;
  private came = 0;
  private here = 0;
  private told = false;
  private looks = 0;
  private rests = 0;
  /** What happened last, for the screen and for who listens. */
  news: { what: Alarm; at: number } | null = null;

  constructor(private readonly me: World) {}

  private says(what: Alarm) {
    this.news = { what, at: this.me.now };
  }
  /** On another floor are other guards, so there somebody has to call again. */
  private enters(floor: Inside | null) {
    this.floor = floor;
    [this.worse, this.comes, this.came, this.here] = [0, null, 0, 0];
  }
  private forget() {
    this.enters(null);
    [this.house, this.angry, this.lasts, this.gone, this.did] = [null, 0, 0, 0, 0];
    this.told = false;
  }

  /** They hit somebody in there, number `person`, or it banged. Whatever they only take is no trouble. */
  offends(inside: Inside, person: number | null, loud: boolean) {
    const { me } = this;
    if (!isGuarded(inside) || (person === null && !loud) || me.vitals.condition !== "up") return;
    const house = houseOf(inside);
    if (this.house !== house) this.forget();
    if (this.floor !== inside) this.enters(inside);
    const first = this.angry <= 0;
    Object.assign(this, { house, angry: ANGRY, gone: 0, did: this.did + 1 });
    if (this.came > 0) this.worse++;
    const works = person !== null && inside.people[person]?.duty?.crew.works === true;
    const at = inside.toRoom(me.hero.x, me.hero.y);
    // Whoever works there shouts for them.
    if (inside.alert(at, loud || works) > 0 && first) this.says("after");
  }

  /** One step of `dt` seconds. */
  step(dt: number) {
    if (this.house === null) return;
    const { me } = this;
    const { inside } = me;
    if (!inside || houseOf(inside) !== this.house) {
      // Outside nobody comes after them. But for a while they still know who it was.
      this.gone += dt;
      this.angry = 0;
      if (this.floor) this.enters(null);
      if (this.gone > FORGETS) this.forget();
      return;
    }
    if (this.floor !== inside) this.enters(inside);
    if (this.angry <= 0) return;
    this.angry -= dt;
    this.lasts += dt;
    // Back to work, and who came to help goes home.
    if (this.angry <= 0 || me.vitals.condition !== "up") {
      inside.dismiss();
      this.forget();
      return;
    }
    const at = inside.toRoom(me.hero.x, me.hero.y);
    this.looks -= dt;
    if (this.looks <= 0) {
      this.looks = LOOKS;
      inside.alert(at);
    }
    this.strikes(inside, dt);
    this.calls(inside, dt);
    this.warns(dt);
  }

  private strikes(inside: Inside, dt: number) {
    const { me } = this;
    const { hero } = me;
    const { hurts, push, reach, every } = BRAWLS.bat;
    this.rests -= dt;
    const at = inside.toRoom(hero.x, hero.y);
    const p = inside.strikes(at, dt, reach * 0.8, every, this.rests <= 0);
    if (!p) return;
    this.rests = RESTS;
    const [x, y] = inside.toMap(p.a, p.b);
    const far = Math.hypot(hero.x - x, hero.y - y) || 1;
    const [c, s] = [(hero.x - x) / far, (hero.y - y) / far];
    me.mess.noise("whack", hero.x, hero.y);
    me.fight.beaten(hurts * 0.75, c * push, s * push, "guard");
  }
  /** Somebody asks for more of them: it takes too long, one of them is down, or there is nobody on this floor. */
  private calls(inside: Inside, dt: number) {
    if (this.comes === null) {
      const { up, down } = inside.guards;
      if (this.lasts < LONG && this.did < OFTEN && down === 0 && up > 0) return;
      this.comes = COMES;
      this.says("calls");
      return;
    }
    if (this.came === HELP) return;
    this.comes -= dt;
    if (this.comes > 0) return;
    inside.callsHelp();
    this.comes = NEXT;
    this.came++;
  }
  /** Whoever goes on with more of them there gets the police. */
  private warns(dt: number) {
    if (this.came === 0 || this.told) return;
    this.here += dt;
    if (this.worse === 0 || this.here < WARNED) return;
    this.told = true;
    const { town } = this.me;
    if (!town.policed()) return;
    town.suspects(this.me, WANTED);
    this.says("police");
  }
}
