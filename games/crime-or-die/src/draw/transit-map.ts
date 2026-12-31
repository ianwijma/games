/**
 * The lines over the map, like the map on the wall of a station: a colour per line, a white dot per
 * stop. Always as thick on the screen, however far away you are.
 */
import { floorOfLine } from "../map/floors";
import type { Leg } from "../map/journey";
import { onMap } from "../map/stations";
import type { Transit, TransitLine } from "../map/types";
import { FOAM, LIVERY } from "../traffic/ferries";
import { lineColour } from "../traffic/linecolours";
import type { Colour } from "./solids";

type ToScreen = (x: number, y: number) => [number, number];

/** Thickness in pixels: of the line, and of the dark edge round it. */
const PEN = {
  bus: { wide: 1.5, edge: 1.6 },
  tram: { wide: 3.4, edge: 2 },
  express: { wide: 5, edge: 2.4 },
  metro: { wide: 4.4, edge: 2.4 },
  train: { wide: 6, edge: 2.8 },
};
/** Lines that go on to another island, and meet their other half at sea. */
const goesOn = ({ name, system }: TransitLine): boolean => name === "X" || system === "train";
const INK = "rgba(20, 13, 32, 0.9)";
const css = (c: Colour, alpha = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;

/** The way of the ferry over the water, in dashes: nothing lies there. */
export function drawCrossing(
  c: CanvasRenderingContext2D,
  path: readonly (readonly [number, number])[],
  to: ToScreen,
) {
  c.beginPath();
  for (const [i, [x, y]] of path.entries()) {
    if (i === 0) c.moveTo(...to(x, y));
    else c.lineTo(...to(x, y));
  }
  [c.lineJoin, c.lineCap] = ["round", "round"];
  c.setLineDash([7, 9]);
  for (const [colour, wide] of [
    [INK, 6],
    [css(FOAM), 3],
  ] as const) {
    [c.strokeStyle, c.lineWidth] = [colour, wide];
    c.stroke();
  }
  c.setLineDash([]);
}

export function drawTransit(
  c: CanvasRenderingContext2D,
  all: Transit[],
  to: ToScreen,
  /** Metres of map from the top to the bottom of the screen. */
  height: number,
) {
  c.lineJoin = "round";
  c.lineCap = "round";
  for (const t of all) {
    const rails = t.lines.filter((l) => l.system !== "bus");
    const buses = t.lines.filter((l) => l.system === "bus");
    // Buses go nearly everywhere, so they are thin and all in one colour.
    for (const [colour, more] of [
      [INK, PEN.bus.edge],
      ["rgb(205, 226, 255)", 0],
    ] as const) {
      for (const line of buses) {
        trace(c, line, to, 0);
        c.strokeStyle = colour;
        c.lineWidth = PEN.bus.wide + more;
        c.stroke();
      }
    }
    if (height < 5000) {
      c.fillStyle = "rgba(226, 232, 246, 0.95)";
      for (const s of t.stops) {
        if (s.system !== "bus") continue;
        c.beginPath();
        c.arc(...to(s.x, s.y), 2.1, 0, 7);
        c.fill();
      }
    }
    // Lines that share a road lie next to each other. The one to the next island stays in the middle,
    // or the two halves would not meet at sea.
    const beside = rails.filter((l) => l.system !== "train").length;
    const lane = (i: number) =>
      goesOn(rails[i] as TransitLine) ? 0 : (i - (beside - 1) / 2) * Math.min(3.4, 9000 / height);
    rails.forEach((line, i) => {
      const { wide, edge } = PEN[line.system];
      trace(c, line, to, lane(i));
      c.strokeStyle = INK;
      c.lineWidth = wide + edge;
      c.stroke();
    });
    rails.forEach((line, i) => {
      trace(c, line, to, lane(i));
      c.strokeStyle = css(lineColour(line, t.lines));
      c.lineWidth = PEN[line.system].wide;
      c.stroke();
    });
    if (height < 16_000) {
      for (const s of t.stops) {
        if (s.system === "bus") continue;
        const r = (s.system === "tram" ? 2.6 : 4.2) * (height > 8000 ? 0.75 : 1);
        c.beginPath();
        c.arc(...to(s.x, s.y), r, 0, 7);
        c.fillStyle = "#fff";
        c.fill();
        c.strokeStyle = INK;
        c.lineWidth = 1.5;
        c.stroke();
      }
    }
    if (height < 12_000) for (const line of rails) name(c, line, t, to);
  }
}

/** A planned trip over the map: dots where you walk, the colour of the line where you ride. */
export function drawJourney(
  c: CanvasRenderingContext2D,
  ends: { from: { x: number; y: number } | null; to: { x: number; y: number } | null },
  legs: Leg[],
  all: Transit[],
  to: ToScreen,
) {
  c.lineJoin = "round";
  c.lineCap = "round";
  const follow = (path: Float32Array) => {
    c.beginPath();
    for (let i = 0; i < path.length; i += 2) {
      const [x, y] = to(path[i] as number, path[i + 1] as number);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
  };
  const stroke = (colour: string, wide: number) => {
    c.strokeStyle = colour;
    c.lineWidth = wide;
    c.stroke();
  };
  for (const leg of legs) {
    if (leg.kind === "walk") {
      follow(leg.path);
      c.setLineDash([0, 9]);
      stroke(INK, 8);
      stroke("#fff", 4.5);
      c.setLineDash([]);
      continue;
    }
    const lines = all[leg.island]?.lines ?? [];
    const line = lines[leg.line];
    for (const path of leg.paths) {
      follow(path);
      stroke(INK, 11);
      stroke("#fff", 9);
      stroke(css(line ? lineColour(line, lines) : LIVERY), 6);
    }
  }
  const dot = (x: number, y: number, r: number, colour: string) => {
    c.beginPath();
    c.arc(...to(x, y), r, 0, 7);
    c.fillStyle = colour;
    c.fill();
    stroke(INK, 2);
  };
  for (const leg of legs) {
    if (leg.kind !== "ride") continue;
    for (const p of [leg.from, leg.to]) dot(p.x, p.y, 6, "#fff");
  }
  if (ends.from) dot(ends.from.x, ends.from.y, 9, EXIT);
  if (ends.to) dot(ends.to.x, ends.to.y, 9, "#e0445c");
}

const EXIT = "#1f9d5c";

/**
 * The signs at the stops, always readable: the name of a station, and a green letter at every exit
 * with where it leads. On the street the same letters stand at the stairs.
 */
export function drawStopSigns(
  c: CanvasRenderingContext2D,
  all: Transit[],
  to: ToScreen,
  /** `floor`: the one you look at. On the platforms of the metro there are no exits to see. */
  at: { height: number; wide: number; high: number; floor: number },
) {
  const { height, wide, high, floor } = at;
  const under = floor < 0;
  const exits = floor > -2;
  if (height > (under ? 1600 : 340)) return;
  c.textBaseline = "middle";
  c.textAlign = "left";
  /** Boxes with text next to each other, the whole of it in the middle of x, y. */
  const sign = (x: number, y: number, parts: [text: string, back: string, ink: string][]) => {
    if (x < -160 || y < -40 || x > wide + 160 || y > high + 40) return;
    const sizes = parts.map(([text]) => Math.max(19, c.measureText(text).width + 12));
    let left = x - sizes.reduce((a, b) => a + b, 0) / 2;
    parts.forEach(([text, back, ink], i) => {
      const size = sizes[i] as number;
      c.beginPath();
      c.roundRect(left, y - 10, size, 20, [
        i === 0 ? 5 : 0,
        i === parts.length - 1 ? 5 : 0,
        i === parts.length - 1 ? 5 : 0,
        i === 0 ? 5 : 0,
      ]);
      c.fillStyle = back;
      c.fill();
      c.fillStyle = ink;
      c.fillText(text, left + (size - c.measureText(text).width) / 2, y + 0.5);
      left += size;
    });
  };
  for (const t of all) {
    c.font = "700 12px system-ui, sans-serif";
    for (const k of exits ? t.kerbs : []) {
      const s = t.stops[k.stop];
      if (!s || k.exit === "" || (under && k.system !== "metro")) continue;
      const parts: [string, string, string][] = [[k.exit, EXIT, "#fff"]];
      if (under && height < 330) parts.push([k.leads, "rgba(18, 74, 46, 0.94)", "#fff"]);
      if (!under) {
        const letter = k.system === "metro" ? "M" : k.system === "train" ? "R" : "E";
        parts.unshift([letter, css(lineOf(t, k.stop)), "#170f24"]);
        if (height < 210) parts.push([s.name, "rgba(20, 13, 32, 0.92)", "#fff"]);
      }
      const [x, y] = to(k.x, k.y);
      sign(x, y - 20, parts);
    }
    if (under && exits && height < 200) {
      // In the hall, at every door: which exits lie that way.
      for (const o of t.stations) {
        const doors = new Map<string, { x: number; y: number; letters: string[] }>();
        for (const w of o.ways) {
          const exit = w.leads === undefined ? undefined : t.kerbs[w.leads]?.exit;
          if (!exit) continue;
          const key = `${w.to[0].toFixed(1)} ${w.to[1].toFixed(1)}`;
          const [x, y] = onMap(o, w.to[0], w.to[1]);
          const door = doors.get(key) ?? { x, y, letters: [] };
          door.letters.push(exit);
          doors.set(key, door);
        }
        for (const { x, y, letters } of doors.values()) {
          sign(...to(x, y), [[letters.sort().join(" "), EXIT, "#fff"]]);
        }
      }
    }
    c.font = "700 13px system-ui, sans-serif";
    // On the floor of a line only the stations of that line have their name.
    const here = floor < -1 ? t.lines.filter((l) => floorOfLine(l) === floor) : null;
    t.stops.forEach((s, n) => {
      const metro = s.system === "metro";
      if (metro !== under || (!under && (s.system === "express" || height > 230))) return;
      if (here && !here.some((l) => l.stops.includes(n))) return;
      const [x, y] = to(s.x, s.y);
      sign(x, y, [[s.name, "rgba(20, 54, 95, 0.95)", "#fff"]]);
    });
  }
}

/** The colour of the first line that stops there. */
const lineOf = (t: Transit, stop: number): Colour => {
  const line = t.lines.find((l) => l.stops.includes(stop));
  return line ? lineColour(line, t.lines) : [255, 255, 255];
};

function trace(c: CanvasRenderingContext2D, { path }: TransitLine, to: ToScreen, off: number) {
  c.beginPath();
  for (let i = 0; i < path.length; i += 2) {
    const [h, j] = [Math.max(0, i - 2), Math.min(path.length - 2, i + 2)];
    let nx = -((path[j + 1] as number) - (path[h + 1] as number));
    let ny = (path[j] as number) - (path[h] as number);
    const len = Math.hypot(nx, ny) || 1;
    // The same side for every line, whichever way each runs.
    const side = nx + ny * 0.01 < 0 ? -1 : 1;
    [nx, ny] = [(nx / len) * side, (ny / len) * side];
    const [x, y] = to(path[i] as number, path[i + 1] as number);
    if (i === 0) c.moveTo(x + nx * off, y + ny * off);
    else c.lineTo(x + nx * off, y + ny * off);
  }
}

/** Its name in a box of its own colour, at both ends. */
function name(c: CanvasRenderingContext2D, line: TransitLine, t: Transit, to: ToScreen) {
  if (line.name === "X") return;
  const { path } = line;
  c.font = "800 11px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  const half = c.measureText(line.name).width / 2 + 5;
  for (const i of [0, path.length - 2]) {
    const [x, y] = to(path[i] as number, path[i + 1] as number);
    c.beginPath();
    c.roundRect(x - half, y - 8, half * 2, 16, 4);
    c.fillStyle = css(lineColour(line, t.lines));
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = "#170f24";
    c.fillText(line.name, x, y + 0.5);
  }
}
