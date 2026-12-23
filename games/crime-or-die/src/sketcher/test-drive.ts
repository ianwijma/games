/** Keys, thumb, camera and speedometer for the test car on the City tab. */
import type { CityView } from "../draw/index";
import { type Car, drive, type Jump, park, STEP, speedOf } from "../drive/car";
import { showCar } from "../drive/show";
import { World } from "../drive/world";
import { type City, type Sky, skyAt } from "../map/index";

const KEYS: Record<string, "up" | "down" | "left" | "right"> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
};
/** Pixels from where the thumb came down to full gas. */
const FULL = 70;
/** Seconds the last jump stays on the screen. */
const CHEER = 3;

export interface TestDrive {
  car: Car;
  world: World;
  frame: (seconds: number) => void;
  stop: () => void;
}

export function startDrive(
  view: CityView,
  city: City,
  pad: HTMLElement,
  meter: HTMLElement,
): TestDrive | null {
  const world = new World(city);
  const parked = park(world, view.camera.x, view.camera.y);
  if (!parked) return null;
  const car = parked;
  const held = new Set<string>();
  let thumb: { id: number; x: number; y: number } | null = null;
  let toward: [number, number] | null = null;
  let left = 0;
  let jump: Jump | null = null;
  let cheer = 0;
  let best = 0;
  let height = Math.min(view.camera.height, 600);

  const key = (e: KeyboardEvent) => {
    const go = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    // A menu keeps its own arrow keys.
    if (!go || (e.target as HTMLElement).closest?.("select, input")) return;
    e.preventDefault();
    if (e.type === "keydown") held.add(go);
    else held.delete(go);
  };
  const down = (e: PointerEvent) => {
    pad.setPointerCapture(e.pointerId);
    thumb = { id: e.pointerId, x: e.offsetX, y: e.offsetY };
    pad.style.setProperty("--x", `${e.offsetX}px`);
    pad.style.setProperty("--y", `${e.offsetY}px`);
    pad.dataset.held = "";
    toward = [0, 0];
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== thumb?.id) return;
    const [dx, dy] = [e.offsetX - thumb.x, e.offsetY - thumb.y];
    const far = Math.max(1, Math.hypot(dx, dy) / FULL);
    toward = [dx / FULL / far, dy / FULL / far];
    pad.style.setProperty("--dx", `${dx / far}px`);
    pad.style.setProperty("--dy", `${dy / far}px`);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== thumb?.id) return;
    thumb = null;
    toward = null;
    delete pad.dataset.held;
    pad.style.setProperty("--dx", "0px");
    pad.style.setProperty("--dy", "0px");
  };
  const lose = () => held.clear();
  window.addEventListener("keydown", key);
  window.addEventListener("keyup", key);
  window.addEventListener("blur", lose);
  pad.addEventListener("pointerdown", down);
  pad.addEventListener("pointermove", move);
  pad.addEventListener("pointerup", up);
  pad.addEventListener("pointercancel", up);

  const frame = (seconds: number) => {
    const has = (k: string) => (held.has(k) ? 1 : 0);
    const steer = {
      gas: has("up") - has("down"),
      turn: has("right") - has("left"),
      toward,
    };
    const sky: Sky =
      view.weather.much > 0.5 ? skyAt(view.weather.sky, city.terrain, car.x, car.y) : "clear";
    left += seconds;
    for (; left >= STEP; left -= STEP) {
      const landed = drive(car, steer, world, sky);
      if (!landed) continue;
      jump = landed;
      cheer = CHEER;
      best = Math.max(best, landed.seconds);
    }
    cheer -= seconds;
    const speed = speedOf(car);
    // Further away with speed and in the air, and looking ahead.
    const wanted = 54 + speed * 1.7 + Math.min(80, car.air * 30);
    const soon = (rate: number) => 1 - Math.exp(-rate * seconds);
    height += (wanted - height) * soon(1.8);
    const { camera } = view;
    view.camera = {
      x: camera.x + (car.x + car.vx * 0.45 - camera.x) * soon(6),
      y: camera.y + (car.y + car.vy * 0.45 - camera.y) * soon(6),
      height,
    };
    view.moving = showCar(car, world, steer.gas < 0);
    view.through = car.tunnel !== null;
    const slope = Math.round(car.pitch * 100);
    const arrow = Math.abs(slope) < 3 ? "→ level" : `${slope > 0 ? "↗" : "↘"} ${Math.abs(slope)}%`;
    const parts = [`${Math.round(speed * 3.6)} km/h`, arrow, `${Math.round(car.z)} m high`];
    if (car.wet > 0) parts.push("Splash!");
    else if (car.tunnel) parts.push("in a tunnel");
    else if (car.air > 0.45) parts.push(`in the air ${car.air.toFixed(1)} s`);
    else if (jump && cheer > 0) {
      parts.push(
        `Jump: ${jump.seconds.toFixed(1)} s, ${Math.round(jump.metres)} m (best ${best.toFixed(1)} s)`,
      );
    }
    const text = parts.join(" · ");
    if (meter.textContent !== text) meter.textContent = text;
  };

  return {
    car,
    world,
    frame,
    stop() {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", lose);
      pad.removeEventListener("pointerdown", down);
      pad.removeEventListener("pointermove", move);
      pad.removeEventListener("pointerup", up);
      pad.removeEventListener("pointercancel", up);
      delete pad.dataset.held;
      view.moving = null;
      view.through = false;
    },
  };
}
