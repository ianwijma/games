/** The sky of one picture: the clock, the light and the weather, and what the shaders have to know of it. */
import { hash, hashText, numberOf, type Settings } from "../map/index";
import { type Light, lightAt, type Rgb } from "../sky/day";
import { flashAt, fogOf, type Weather, weatherAt } from "../sky/weather";
import type { Mesh, Program } from "./gl";

/** Where the camera hangs, and who plays. */
export interface Eye {
  x: number;
  y: number;
  /** Metres from the top to the bottom of the screen, and how much wider it is. */
  height: number;
  wide: number;
  /** How high the camera hangs. */
  up: number;
}
export interface Seer {
  x: number;
  y: number;
  speed: number;
  /** Where the headlights point, for who sits in a car. */
  beam: [number, number] | null;
}

/** From higher than this nobody sees a single drop. In metres of map on the screen. */
const [DROPS, FAINT_DROPS] = [900, 450];
/** Drops on a wide screen when it pours, and flakes when it snows. */
const [MOST_DROPS, MOST_FLAKES] = [900, 620];
/** Seconds the slant of the rain takes to follow you, and how much of your speed it shows. */
const [SLOW, SLANT] = [1.6, 0.3];
const fract = (v: number) => v - Math.floor(v);

/** The sun of the pictures under the ground, where there is none. */
const NONE: Light = { ...lightAt(12) };

export class Sky {
  hour = 19.5;
  light: Light = NONE;
  weather: Weather = weatherAt("clear", 0, 0);
  /** How much the lamps have to do, also because of rain and fog. */
  dark = 0;
  /** Lightning, from 0 to 1. Also for who does not want to see it: they can hear it. */
  flash = 0;
  private known = Number.NaN;
  private last = Number.NaN;
  private seen = { x: 0, y: 0 };
  private scroll = { x: 0, y: 0 };
  private slip = { x: 0, y: 0 };
  /** The speed of the camera the slant of the rain knows of. */
  private going = { x: 0, y: 0 };
  private fell = 0;
  private drifted = 0;
  private seconds = 0;
  private fog = fogOf(0);
  private spot: Seer = { x: 0, y: 0, speed: 0, beam: null };
  private haze: Rgb = [0.6, 0.62, 0.66];
  /** Nothing falls and nothing is wet: under the ground. */
  private indoors = false;

  /** The time for the slider. Setting the slider to just that does not count as a change. */
  readHour(): number {
    this.known = Math.round(this.hour * 100) / 100;
    return this.known;
  }

  /** Moves on to a moment, in seconds. */
  move(look: Settings, now: number, eye: Eye, seer: Seer | null, indoors: boolean) {
    const passed = Number.isNaN(this.last) ? 0 : Math.min(0.25, Math.max(0, now - this.last));
    this.last = now;
    this.seconds = now;
    const wanted = numberOf(look, "time-of-day");
    if (wanted !== this.known) [this.hour, this.known] = [wanted, wanted];
    const day = numberOf(look, "day-length");
    if (day > 0) this.hour = (this.hour + (passed * 24) / (day * 60)) % 24;

    const seed = hash(hashText(String(look.seed)), 9, 0, 0);
    this.weather = weatherAt(
      String(look.weather),
      seed,
      now,
      numberOf(look, "weather-strength") / 100,
    );
    this.indoors = indoors;
    const w = this.weather;
    this.light = lightAt(this.hour, w.clouds);
    this.dark = Math.max(this.light.lamps, w.rain * 0.4, w.fog * 0.55, w.snow * 0.3);
    this.flash = flashAt(w, seed, now);
    if (look.lightning === true) {
      const { flash } = this;
      if (flash > 0) {
        const up = (c: Rgb): Rgb => [c[0] + flash * 0.5, c[1] + flash * 0.52, c[2] + flash * 0.6];
        this.light = { ...this.light, light: up(this.light.light), shadow: up(this.light.shadow) };
      }
    }

    // Fog has the colour of the light, and less of it at night.
    const { light } = this.light;
    const deep = 0.5 - 0.17 * this.light.lamps;
    this.haze = [light[0] * deep, light[1] * deep, light[2] * deep];
    this.spot = seer ?? { x: eye.x, y: eye.y, speed: 0, beam: null };
    const fog = fogOf(w.fog, this.spot.speed);
    // Without a player the clear spot fits the screen, or a map from high up would be one grey plane.
    const wider = seer ? 1 : Math.max(1, eye.height / 110);
    const thin = eye.height > 1500 ? Math.max(0.35, 1500 / eye.height) : 1;
    this.fog = {
      least: fog.least * thin,
      most: fog.most * thin,
      from: fog.from * wider,
      to: fog.to * wider,
      top: fog.top,
    };
    const [windX, windY] = w.wind;
    this.drifted += (Math.hypot(windX, windY) * passed) / 40;

    // Drops fall as fast as they look to fall: from high up a real drop would creep.
    const snows = w.snow > w.rain;
    const speed = (snows ? 1.6 : 11) * Math.max(1, eye.up / 60);
    const [vx, vy] = passed > 0 ? this.moved(eye, passed) : [0, 0];
    const box = this.box(eye);
    this.scroll.x = fract(this.scroll.x + ((windX - vx) * passed) / box[0]);
    this.scroll.y = fract(this.scroll.y + ((windY - vy) * passed) / box[1]);
    // The slant follows the way you go slowly and only a bit, or all rain spins when you turn quickly.
    const follow = 1 - Math.exp(-passed / SLOW);
    this.going.x += (vx * SLANT - this.going.x) * follow;
    this.going.y += (vy * SLANT - this.going.y) * follow;
    this.slip = { x: (windX - this.going.x) / speed, y: (windY - this.going.y) / speed };
    this.fell = (this.fell + (speed * passed) / (eye.up * 0.78)) % 64;
    this.seen = { x: eye.x, y: eye.y };
  }

  /** How fast the camera goes. A jump to another place is not a speed. */
  private moved(eye: Eye, passed: number): [number, number] {
    const [vx, vy] = [(eye.x - this.seen.x) / passed, (eye.y - this.seen.y) / passed];
    return Math.hypot(vx, vy) > 90 ? [0, 0] : [vx, vy];
  }
  private box(eye: Eye): [number, number] {
    return [eye.height * eye.wide * 1.3, eye.height * 1.3];
  }

  /** What every shader that colours something needs. `cover`: whether snow stays on it. */
  tell(gl: WebGL2RenderingContext, p: Program, width: number, height: number) {
    const { weather: w, fog, spot, indoors } = this;
    gl.uniform2f(p.at("uScreen"), width, height);
    gl.uniform1f(p.at("uSat"), indoors ? 1 : this.light.saturation);
    if (indoors) gl.uniform4f(p.at("uWet"), 0, 0, 0, 0);
    else gl.uniform4f(p.at("uWet"), w.wet, w.puddles, w.rain, w.cover);
    gl.uniform1f(p.at("uCover"), 1);
    gl.uniform1f(p.at("uTime"), this.seconds % 1000);
    gl.uniform4f(p.at("uFog"), fog.least, indoors ? 0 : fog.most, fog.from, fog.to);
    gl.uniform4f(p.at("uFogMore"), fog.top, spot.x, spot.y, this.drifted);
    gl.uniform3f(p.at("uFogColour"), ...this.haze);
    const [bx, by] = spot.beam ?? [1, 0];
    gl.uniform4f(p.at("uBeam"), bx, by, 42, spot.beam ? 1 : 0);
    gl.uniform2f(p.at("uWall"), ...this.wall());
  }

  /** Walls that look at the sun are lighter, more so when it is out. */
  private wall(): [number, number] {
    if (this.indoors) return [-0.22, -0.14];
    const [x, y] = this.light.sun;
    const long = Math.hypot(x, y) || 1;
    const much = 0.26 * (0.45 + 0.55 * this.strength());
    return [(-x / long) * much, (-y / long) * much];
  }
  /** How hard shadows are, from 0 to 1. */
  private strength(): number {
    const { light, shadow } = this.light;
    return Math.min(1, Math.max(0, (1 - shadow[1] / light[1]) / 0.38));
  }

  /** Tells a shader what falls where the light does not come. */
  shade(gl: WebGL2RenderingContext, p: Program) {
    const { light, shadow, sun, cap } = this.light;
    gl.uniform2f(p.at("uSun"), ...sun);
    gl.uniform1f(p.at("uCap"), cap);
    const part = (i: 0 | 1 | 2) => Math.min(1, (shadow[i] / light[i]) as number) * 0.5;
    gl.uniform3f(p.at("uShadow"), part(0), part(1), part(2));
  }

  /**
   * The sky itself, for who looks at it from the street. The horizon has the colour that everything far away
   * fades to. From above none of this is ever seen.
   */
  get dome() {
    const { light, lamps, sun } = this.light;
    const { clouds, fog } = this.weather;
    // By day pale blue, at dusk what the light is, at night nearly nothing.
    const less = 1 - 0.74 * lamps;
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    const of = (r: number, g: number, b: number): Rgb => [
      light[0] * r * less,
      light[1] * g * less,
      light[2] * b * less,
    ];
    const clear = of(0.46, 0.51, 0.59);
    const thick = Math.min(1, fog * 1.5);
    const horizon = clear.map((c, i) => mix(c, this.haze[i] as number, thick)) as Rgb;
    const zenith = of(0.13, 0.25, 0.47).map((c, i) =>
      mix(c, (horizon[i] as number) * 0.9, Math.max(clouds * 0.7, thick)),
    ) as Rgb;
    const long = Math.hypot(sun[0], sun[1], 1);
    const at: Rgb = [-sun[0] / long, -sun[1] / long, 1 / long];
    const day = lamps < 0.8;
    const hue: Rgb = day ? [light[0] * 0.7, light[1] * 0.55, light[2] * 0.4] : [0.3, 0.34, 0.44];
    return { horizon, zenith, at, hue, air: [clouds, lamps, this.drifted * 0.35] as const };
  }

  /** How many drops or flakes this picture has. */
  private drops(eye: Eye): number {
    const { rain, snow } = this.weather;
    if (this.indoors || eye.height > DROPS) return 0;
    const most = snow > rain ? MOST_FLAKES * snow : MOST_DROPS * rain;
    // A phone held upright shows less street, so it gets fewer.
    return Math.round(most * Math.min(1, 0.45 + eye.wide * 0.3));
  }

  /** Draws what falls. Returns how many. */
  fall(
    gl: WebGL2RenderingContext,
    p: Program,
    square: Mesh,
    eye: Eye,
    width: number,
    height: number,
    /** The shop somebody is in: there it stays dry. */
    dry: { x: number; y: number; ux: number; uy: number; wide: number; deep: number } | null,
    /** Tells the shader through whose eyes this is, when it is not from above. */
    first?: (p: Program) => void,
  ): number {
    const count = this.drops(eye);
    if (count < 1) return 0;
    const snows = this.weather.snow > this.weather.rain;
    // biome-ignore lint/correctness/useHookAtTopLevel: a WebGL call, not a React hook
    gl.useProgram(p.handle);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    const halfH = eye.height / 2;
    if (dry) gl.uniform4f(p.at("uRoom"), dry.x, dry.y, dry.ux, dry.uy);
    gl.uniform2f(p.at("uRoomSize"), dry?.wide ?? 0, dry?.deep ?? 0);
    gl.uniform3f(p.at("uEye"), eye.x, eye.y, eye.up);
    gl.uniform2f(p.at("uZoom"), eye.up / (halfH * eye.wide), eye.up / halfH);
    gl.uniform2f(p.at("uBox"), ...this.box(eye));
    gl.uniform2f(p.at("uScroll"), this.scroll.x, this.scroll.y);
    gl.uniform2f(p.at("uSlip"), this.slip.x, this.slip.y);
    gl.uniform2f(p.at("uPixel"), 2 / width, 2 / height);
    // Seen from above a real streak is a dot, so it is drawn much longer than it is.
    const long = 4.5 * Math.max(0.7, eye.up / 60) * (0.7 + this.weather.rain * 0.6);
    const thick = Math.max(1, height / 520);
    gl.uniform4f(
      p.at("uFall"),
      this.fell,
      snows ? 0.1 : long,
      snows ? 2 * thick : thick,
      snows ? 1 : 0,
    );
    const { light } = this.light;
    const pale = 0.55 + 0.3 * (light[1] / 1.41);
    const faint = Math.min(1, (DROPS - eye.height) / (DROPS - FAINT_DROPS));
    if (snows) gl.uniform4f(p.at("uDrop"), pale, pale * 1.02, pale * 1.08, 0.85 * faint);
    else gl.uniform4f(p.at("uDrop"), pale * 0.82, pale * 0.92, pale * 1.1, 0.42 * faint);
    gl.uniform1f(p.at("uFirst"), 0);
    first?.(p);
    gl.bindVertexArray(square.array);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    gl.depthMask(true);
    return count;
  }
}
