/**
 * The lines over the map, like the map on the wall of a station: a colour per line, a white dot per
 * stop. Always as thick on the screen, however far away you are.
 */
import type { Transit, TransitLine } from "../map/index";
import type { Colour } from "./solids";
import { lineColour } from "./transit";

type ToScreen = (x: number, y: number) => [number, number];

/** Thickness in pixels: of the line, and of the dark edge round it. */
const PEN = {
  bus: { wide: 1.5, edge: 1.6 },
  tram: { wide: 3.4, edge: 2 },
  express: { wide: 5, edge: 2.4 },
  metro: { wide: 4.4, edge: 2.4 },
};
const INK = "rgba(20, 13, 32, 0.9)";
const css = (c: Colour, alpha = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha})`;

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
    const lane = (i: number) =>
      rails[i]?.name === "X" ? 0 : (i - (rails.length - 1) / 2) * Math.min(3.4, 9000 / height);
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
