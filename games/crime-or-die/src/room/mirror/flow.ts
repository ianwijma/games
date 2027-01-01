/**
 * The traffic of a player's page: it stands where the messages say, and nothing in it thinks. And who is in there: something that drives,
 * and somebody who walks, each with what was heard of them. Where they are at a moment is in `traffic.ts` and `street.ts`.
 *
 * It knows nothing of the page, so everybody in here may take it.
 */
import { FLEET, HITCH } from "../../drive/vehicles";
import type { City } from "../../map/types";
import { type Sample, Track } from "../../play/track";
import { type Area, wider } from "../../traffic/areas";
import { Body, type Service } from "../../traffic/body";
import { Flow } from "../../traffic/flow";
import { Walker } from "../../traffic/walker";
import type { Near, NearBody, NearWalker } from "../wire/near";

/** Metres round the screen where traffic lights are known. */
const LIGHTS = 90;

/** Something in the traffic as the owner's device last said. */
export class Puppet extends Body {
  readonly track = new Track<Sample & NearBody>();
  /** Where the lorry in front of a trailer looks, and the trailer. */
  tail = 0;
  /** From the middle of the whole to the middle of the lorry. */
  front = 0;
  /** The middle of the lorry. For everything else that is its own middle. */
  fx = 0;
  fy = 0;
  constructor(
    readonly handle: number,
    look: NearBody["look"],
    service: Service | undefined,
  ) {
    const vehicle = look ? FLEET[look.vehicle] : undefined;
    const long = service?.long ?? (look?.trailer ? 16.5 : (vehicle?.long ?? 4));
    const wide = service?.wide ?? Math.min(vehicle?.wide ?? 1.8, 2.6);
    const kind = service?.kind ?? ((vehicle?.long ?? 0) > 6.9 ? "heavy" : "car");
    super(handle, kind, long, wide, look?.dice ?? 0.5);
    this.vehicle = vehicle;
    this.service = service;
    this.colour = look?.colour ?? service?.colour ?? this.colour;
    this.trailer = look?.trailer ?? null;
    if (this.trailer && vehicle) this.front = long / 2 - vehicle.long / 2;
  }
  override locate(s: number, out: { x: number; y: number }) {
    if (this.service) {
      const spot = this.service.legs[this.leg]?.spot(s);
      if (spot) [out.x, out.y] = [spot[0] as number, spot[1] as number];
      return out;
    }
    const joint = this.front - HITCH.behind;
    if (!this.trailer || s >= joint) {
      const a = s - this.front;
      [out.x, out.y] = [this.fx + this.dx * a, this.fy + this.dy * a];
      return out;
    }
    const [jx, jy] = [this.fx - this.dx * HITCH.behind, this.fy - this.dy * HITCH.behind];
    const a = s - joint;
    [out.x, out.y] = [jx + Math.cos(this.tail) * a, jy + Math.sin(this.tail) * a];
    return out;
  }
  override highAt(): number {
    return this.h;
  }
}

/** Somebody on the street as the owner's device last said. */
export class Shown extends Walker {
  readonly track = new Track<Sample & NearWalker>();
  /** The player hit them: until this moment they fly by themselves. */
  own = Number.NEGATIVE_INFINITY;
  kneels = false;
}

export class MirrorFlow extends Flow {
  /** Puts everybody where they are at a moment. */
  follow: ((now: number) => void) | null = null;
  /** The lines of trams and buses, by their number. */
  readonly timetable: Map<number, Service>;
  /** Trams and buses that are close. */
  readonly riders = new Map<string, Puppet>();
  /** Buses somebody drove off with. */
  absent: Near["missing"] = [];
  /** What the player took out of the traffic themselves. */
  readonly took = new Set<number>();

  constructor(city: City, services: Service[]) {
    super(city, services);
    this.timetable = new Map(services.map((s) => [s.id, s]));
    // Which junctions they come over is for who lets them drive, and that is the owner's device.
    this.lines.length = 0;
    this.rescue.kneels = (w) => w instanceof Shown && w.kneels;
  }
  override advance(now: number, view: Area | readonly Area[]) {
    this.time = now;
    this.now = now;
    this.view = "x0" in view ? [view] : view;
    this.area = wider(this.view, LIGHTS);
    this.follow?.(now);
  }
  override part(): number {
    return 1;
  }
  override riding(service: number, number: number) {
    const b = this.riders.get(`${service}:${number}`);
    return b ? { leg: b.leg, at: b.s } : null;
  }
  override missing(service: number, number: number): boolean {
    return this.absent.some((m) => m.service === service && m.number === number);
  }
  override take(b: Body) {
    this.took.add(b.id);
    this.bodies = this.bodies.filter((o) => o !== b);
  }
}
