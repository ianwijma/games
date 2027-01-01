/**
 * Who of the police goes where: how many cars for whom, which one is close already, who walks there, who comes from out of sight, and who comes
 * out of a station after somebody. Which car comes at which heat says `policecars.ts`. No screen.
 */
import { hash } from "../../map/num";
import { CREW, lookOf } from "../../people/folk";
import { between, type Spot } from "../between";
import type { Guest } from "../guest";
import { ARMY, NEXT, TEAM, UNSEEN, forHeat, type Force } from "../law";
import { Patrol } from "../patrol";
import type { Office } from "./office";
import type { PatrolName } from "../policecar";
import type { File } from "../policefile";

/** Metres from where a patrol car that drives by joins in, for somebody they chase and for a call. */
const [JOINS, HEARS] = [130, 220];
/** Metres from which two officers on foot go after somebody, or to where it bangs. */
const WALKS_TO = 58;

  export function sends(police: Office, force: Force) {
    const { now, units } = police;
    const wanted = [...police.files.values()]
      .filter((f) => f.heat > 0)
      .sort((a, b) => b.heat - a.heat);
    alerts(police, wanted);
    // Those at a closed bridge or with a spike strip come on top, and who walks there already.
    const busy = () => units.filter((u) => !u.post && !u.foot).length;
    // Two players they want bring twice as many (feedback 255).
    const most = Math.min(TEAM, force.most * Math.max(1, wanted.length));
    for (const file of wanted) {
      if (file.heat >= ARMY) {
        police.army.mobilises(file, force);
        continue;
      }
      const own = units.filter((u) => u.file === file && !u.post && !u.foot).length;
      if (own >= forHeat(force.cars, file.heat)) continue;
      const close = joins(police, file.last, JOINS);
      if (close) {
        close.chase(file);
        continue;
      }
      if (now < file.next || busy() >= most) continue;
      file.next = now + NEXT;
      police.dispatch(file.last, police.nextFor(file))?.chase(file);
    }
    for (const job of [...police.jobs]) {
      if (now < job.next) continue;
      job.next = now + NEXT;
      const { place } = job;
      const more = () => (busy() < most ? police.dispatch(place) : null);
      const unit = joins(police, place, HEARS) ?? more();
      if (!unit) continue;
      unit.look(place);
      job.left--;
      if (job.left <= 0) police.jobs.splice(police.jobs.indexOf(job), 1);
    }
  }
  /** Who walks a beat close to somebody they want goes after them too. The closest one first, until the army takes over. */
  function alerts(police: Office, wanted: readonly File[]) {
    for (const u of police.units) {
      if (!u.foot || u.gone || !u.free) continue;
      const [file] = wanted
        .filter((f) => f.heat < ARMY && between(u.spot, f.last) < WALKS_TO && f.hidden < UNSEEN)
        .sort((a, b) => between(a.last, u.spot) - between(b.last, u.spot));
      if (file) u.chase(file);
    }
  }
  /** It bangs, and they did not see who did it. Two of them on foot who hear that go and look. */
  export function hears(police: Office, x: number, y: number) {
    const at = { x, y };
    const [near] = police.units
      .filter((u) => u.foot && u.idle && !u.gone && between(u.spot, at) < WALKS_TO)
      .filter((u) => police.clear(u.spot, at));
    near?.look(at);
  }
  /** One that is close by and has nothing better to do: of theirs, or out of the traffic. */
  function joins(police: Office, to: Spot, far: number): Patrol | null {
    const [own] = police.units
      .filter((u) => u.free && !u.army && !u.foot && !u.gone && between(u.spot, to) < far)
      .sort((a, b) => between(a.spot, to) - between(b.spot, to));
    if (own) return own;
    const { flow } = police.town;
    const [body] = flow.bodies
      .filter((b) => b.vehicle?.name === "patrol" && b.stop === null && between(b, to) < far)
      .sort((a, b) => between(a, to) - between(b, to));
    const car = body && police.town.outOfTraffic(body);
    if (!car) return null;
    const unit = new Patrol(police);
    unit.adopt(car);
    police.units.push(unit);
    return unit;
  }
  /** One from out of sight. Null: there is no way there now. */
  export function dispatch(police: Office, { x, y }: Spot, name: PatrolName = "patrol"): Patrol | null {
    const { flow } = police.town;
    const route = flow.rescue.routeTo(x, y);
    if (!route) return null;
    const unit = new Patrol(police);
    unit.is(name);
    unit.body = flow.dispatch(name, route);
    police.units.push(unit);
    return unit;
  }
  /** An officer in a station saw what they did in there (row 322). */
  export function raided(police: Office, who: Guest, heat: number) {
    police.accuse(who, heat);
    if (who.shop !== 0) police.raids.set(who, null);
  }
  export function follows(police: Office) {
    for (const [who, left] of police.raids) {
      const { x, y } = who.hero;
      if (police.fileOf(who).heat === 0) police.raids.delete(who);
      else if (!left && who.shop === 0) police.raids.set(who, { door: { x, y }, at: police.now + 1.2 });
      else if (left && police.now >= left.at) {
        police.raids.delete(who);
        comeOut(police, who, left.door);
      }
    }
  }
  /** Two officers come out of that door. */
  function comeOut(police: Office, who: Guest, door: Spot) {
    const { people } = police.town.flow;
    const unit = new Patrol(police);
    for (const k of [0, 1]) {
      const look = lookOf(CREW.officer, hash(police.thrown++, k, 3, 77));
      const w = people.join(door.x + (k - 0.5) * 1.2, door.y, look);
      if (!w) continue;
      Object.assign(w, { state: "work", duty: true });
      unit.enlist(look, w);
    }
    if (unit.officers.length === 0) return;
    unit.chase(police.fileOf(who));
    police.units.push(unit);
  }
