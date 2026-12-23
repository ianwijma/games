/**
 * The drawing board. Drag to draw in one go, or tap point by point and press Done. Two fingers, the
 * wheel or the right mouse button move the paper, whatever the tool is.
 */
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { landmarkOf } from "../map/landmarks";
import {
  type Hill,
  type Ring,
  type Shape,
  type Sketch,
  type SketchLandmark,
  simpler,
} from "../sketch/index";
import {
  erase,
  HILL_NAMES,
  isLine,
  ROAD_COLOURS,
  ROAD_WIDE,
  snap,
  type Tool,
  ZONE_COLOURS,
} from "./edit";

/** A picture under the drawing, to trace. It never leaves this browser. */
export interface Picture {
  image: ImageBitmap;
  /** How wide it lies on the map, in metres. */
  width: number;
  see: number;
}

export interface BoardHandle {
  showAll: () => void;
}

interface Props {
  sketch: Sketch;
  tool: Tool;
  road: number;
  zone: number;
  hill: Pick<Hill, "kind" | "high">;
  /** Draw this road under the ground. */
  tunnel: boolean;
  /** Metres from bank to bank. */
  river: number;
  landmark: Pick<SketchLandmark, "kind" | "turn">;
  picture: Picture | null;
  onChange: (sketch: Sketch) => void;
  ref?: React.Ref<BoardHandle>;
}

/** Pixels a finger may move and still be a tap. */
const TAP = 7;
/** Pixels between a new point and an old road for them to join. */
const JOIN = 16;

export function Board(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef(props);
  now.current = props;
  const camera = useRef({ x: 0, y: 0, height: 0 });
  const pending = useRef<Ring>([]);
  const dirty = useRef(true);
  const [count, setCount] = useState(0);
  dirty.current = true;

  const showAll = () => {
    const el = canvas.current;
    if (!el) return;
    const { width, height } = now.current.sketch;
    // Hidden, so there is no size to fit it in yet. 0 means: do it when the board comes up.
    const hidden = el.clientHeight === 0 || el.clientWidth === 0;
    const wide = hidden ? 1 : el.clientWidth / el.clientHeight;
    camera.current = { x: 0, y: 0, height: hidden ? 0 : Math.max(height, width / wide) * 1.08 };
    dirty.current = true;
  };
  useImperativeHandle(props.ref, () => ({ showAll }));

  const setPending = (ring: Ring) => {
    pending.current = ring;
    dirty.current = true;
    setCount(ring.length / 2);
  };
  /** Turns the points so far into a road or a shape. */
  const finish = () => {
    const { sketch, tool, road, zone, onChange } = now.current;
    const el = canvas.current;
    const points = pending.current;
    setPending([]);
    if (!el || (isLine(tool) ? points.length < 4 : points.length < 6)) return;
    const metres = camera.current.height / el.clientHeight;
    const line = simpler(points, metres * 2).map((v) => Math.round(v * 10) / 10);
    const { tunnel, river } = now.current;
    if (tool === "road") {
      const next = tunnel ? { road, line, tunnel: true as const } : { road, line };
      onChange({ ...sketch, roads: [...sketch.roads, next] });
    } else if (tool === "river") {
      onChange({ ...sketch, rivers: [...(sketch.rivers ?? []), { line, wide: river }] });
    } else if (line.length < 6) return;
    else if (tool === "zone") {
      onChange({ ...sketch, areas: [...sketch.areas, { zone, shape: [line] }] });
    } else if (tool === "water") onChange({ ...sketch, cuts: [...sketch.cuts, [line]] });
    else if (tool === "beach") onChange({ ...sketch, beaches: [...sketch.beaches, [line]] });
    else if (tool === "hill") {
      onChange({
        ...sketch,
        hills: [...(sketch.hills ?? []), { ...now.current.hill, ring: line }],
      });
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: another tool starts afresh
  useEffect(() => setPending([]), [props.tool]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once and reads the newest props
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const fingers = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0 };
    let stroke: Ring | null = null;
    let panning = false;
    let moved = false;
    const scale = () => camera.current.height / Math.max(1, el.clientHeight);
    const toMap = (x: number, y: number): [number, number] => [
      camera.current.x + (x - el.clientWidth / 2) * scale(),
      camera.current.y + (y - el.clientHeight / 2) * scale(),
    ];
    const at = (e: MouseEvent) => {
      const box = el.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const zoom = (factor: number, x: number, y: number) => {
      const before = toMap(x, y);
      const { width, height } = now.current.sketch;
      const most = Math.max(width, height) * 4;
      camera.current.height = Math.min(most, Math.max(60, camera.current.height * factor));
      const after = toMap(x, y);
      camera.current.x += before[0] - after[0];
      camera.current.y += before[1] - after[1];
      dirty.current = true;
    };
    /** A point of the drawing. A road joins the road it starts or ends on. */
    const pointAt = (x: number, y: number): [number, number] => {
      const spot = toMap(x, y);
      if (now.current.tool !== "road") return spot;
      return snap(now.current.sketch, ...spot, JOIN * scale()) ?? spot;
    };

    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      const p = at(e);
      fingers.set(e.pointerId, p);
      if (fingers.size > 1) {
        // A second finger: this is moving the paper, not drawing.
        stroke = null;
        panning = true;
        dirty.current = true;
        return;
      }
      start = p;
      moved = false;
      panning = now.current.tool === "move" || e.button > 0;
      if (!panning && now.current.tool !== "erase") stroke = [...pointAt(p.x, p.y)];
    };
    const move = (e: PointerEvent) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const p = at(e);
      if (Math.hypot(p.x - start.x, p.y - start.y) > TAP) moved = true;
      if (panning) {
        const part = fingers.size;
        camera.current.x -= ((p.x - was.x) / part) * scale();
        camera.current.y -= ((p.y - was.y) / part) * scale();
        const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
        if (other) {
          const before = Math.hypot(was.x - other.x, was.y - other.y);
          const after = Math.hypot(p.x - other.x, p.y - other.y);
          if (before > 5 && after > 5) {
            zoom(before / after, (p.x + other.x) / 2, (p.y + other.y) / 2);
          }
        }
        fingers.set(e.pointerId, p);
        dirty.current = true;
      } else if (stroke && moved && Math.hypot(p.x - was.x, p.y - was.y) > 4) {
        stroke.push(...toMap(p.x, p.y));
        fingers.set(e.pointerId, p);
        dirty.current = true;
      }
    };
    const up = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      const p = at(e);
      if (panning) {
        if (fingers.size === 0) panning = false;
        return;
      }
      const { tool, sketch, onChange } = now.current;
      if (tool === "erase" && !moved) {
        const next = erase(sketch, ...toMap(p.x, p.y), 10 * scale());
        if (next) onChange(next);
        return;
      }
      if (tool === "landmark") {
        stroke = null;
        dirty.current = true;
        if (moved) return;
        const [x, y] = toMap(p.x, p.y).map((v) => Math.round(v)) as [number, number];
        const { width, height } = sketch;
        if (Math.abs(x) > width / 2 || Math.abs(y) > height / 2) return;
        const next = { ...now.current.landmark, x, y };
        onChange({ ...sketch, landmarks: [...(sketch.landmarks ?? []), next] });
        return;
      }
      if (!stroke) return;
      const drawn = stroke;
      stroke = null;
      if (moved) {
        drawn.push(...pointAt(p.x, p.y));
        const whole = pending.current.length === 0;
        setPending([...pending.current, ...drawn]);
        // One line in one go is finished when you let go.
        if (whole) finish();
        return;
      }
      const old = pending.current;
      const close = (i: number) => {
        if (old.length < i + 2) return false;
        const [x, y] = [old.at(i) as number, old.at(i + 1) as number];
        return Math.hypot(x - (drawn[0] as number), y - (drawn[1] as number)) < 12 * scale();
      };
      // A tap on the last point, or on the first one of a shape, means done.
      if (old.length >= 4 && (close(old.length - 2) || (!isLine(tool) && close(0)))) finish();
      else setPending([...old, ...drawn]);
    };
    const cancel = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      stroke = null;
      panning = false;
      dirty.current = true;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const { x, y } = at(e);
      const lines = e.deltaMode === 1 ? 30 : 1;
      zoom(Math.exp(e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0015)), x, y);
    };
    const menu = (e: Event) => e.preventDefault();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter") finish();
      else if (e.key === "Escape") setPending([]);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", menu);
    window.addEventListener("keydown", key);
    const watch = new ResizeObserver(() => {
      if (camera.current.height === 0) showAll();
      dirty.current = true;
    });
    watch.observe(el);

    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      if (!dirty.current || el.clientHeight === 0) return;
      dirty.current = false;
      const sharp = Math.min(2, window.devicePixelRatio || 1);
      const [w, h] = [Math.round(el.clientWidth * sharp), Math.round(el.clientHeight * sharp)];
      if (el.width !== w || el.height !== h) {
        el.width = w;
        el.height = h;
      }
      const c = el.getContext("2d");
      if (c)
        paint(
          c,
          now.current,
          camera.current,
          stroke ? [...pending.current, ...stroke] : pending.current,
        );
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener("keydown", key);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", menu);
    };
  }, []);

  return (
    <div className="cos-board">
      <canvas ref={canvas} data-tool={props.tool} aria-label="The drawing board" />
      {count > 0 && (
        <div className="cos-done">
          <button type="button" onClick={() => setPending(pending.current.slice(0, -2))}>
            Point back
          </button>
          <button type="button" className="cod-main" onClick={finish}>
            Done
          </button>
        </div>
      )}
    </div>
  );
}

const WATER = "#2c4f7c";
const LAND = "#3a3046";

function paint(
  c: CanvasRenderingContext2D,
  { sketch, picture, tool, road, zone, river }: Props,
  camera: { x: number; y: number; height: number },
  drawing: Ring,
) {
  const scale = c.canvas.height / camera.height;
  const { width, height } = sketch;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = "#0c0a14";
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.setTransform(
    scale,
    0,
    0,
    scale,
    c.canvas.width / 2 - camera.x * scale,
    c.canvas.height / 2 - camera.y * scale,
  );
  const trace = (rings: Shape, closed: boolean) => {
    c.beginPath();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const [x, y] = [ring[i] as number, ring[i + 1] as number];
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      if (closed) c.closePath();
    }
  };
  c.save();
  c.beginPath();
  c.rect(-width / 2, -height / 2, width, height);
  c.clip();
  const sea = sketch.base === "water";
  c.fillStyle = sea ? WATER : LAND;
  c.fillRect(-width / 2, -height / 2, width, height);
  if (sketch.wild !== undefined && !sea) {
    c.globalAlpha = 0.4;
    c.fillStyle = ZONE_COLOURS[sketch.wild] as string;
    c.fillRect(-width / 2, -height / 2, width, height);
    c.globalAlpha = 1;
  }
  if (sketch.guess) {
    // What the real buildings say. Faint, because a drawn zone wins from it.
    const { cell, across, zones } = sketch.guess;
    c.globalAlpha = 0.3;
    zones.forEach((kind, k) => {
      if (kind < 0) return;
      c.fillStyle = ZONE_COLOURS[kind] as string;
      const [i, j] = [k % across, Math.floor(k / across)];
      c.fillRect(i * cell - width / 2, j * cell - height / 2, cell, cell);
    });
    c.globalAlpha = 1;
  }
  c.fillStyle = sea ? LAND : WATER;
  for (const shape of sketch.cuts) {
    trace(shape, true);
    c.fill("evenodd");
  }
  c.fillStyle = "#e2bd86";
  for (const shape of sketch.beaches) {
    trace(shape, true);
    c.fill("evenodd");
  }
  c.globalAlpha = 0.62;
  for (const a of sketch.areas) {
    c.fillStyle = ZONE_COLOURS[a.zone] as string;
    trace(a.shape, true);
    c.fill("evenodd");
  }
  c.globalAlpha = 1;
  for (const { ring, kind, high } of sketch.hills ?? []) {
    // Like on a paper map: the foot, two lines further up, and how high the top is.
    let [x, y] = [0, 0];
    for (let i = 0; i < ring.length; i += 2) {
      x += ((ring[i] as number) * 2) / ring.length;
      y += ((ring[i + 1] as number) * 2) / ring.length;
    }
    c.strokeStyle = kind === "volcano" ? "#ff8a5c" : "#d9c7a0";
    c.lineWidth = 1.5 / scale;
    for (const part of [1, 0.66, 0.33]) {
      trace([ring.map((v, i) => (i % 2 ? y + (v - y) * part : x + (v - x) * part))], true);
      c.stroke();
    }
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.font = `600 ${13 / scale}px system-ui, sans-serif`;
    c.fillText(`${HILL_NAMES[kind]} ${high} m`, x, y);
  }
  if (picture) {
    // Over the ground and under the roads, so you see what you trace.
    const high = (picture.width * picture.image.height) / picture.image.width;
    c.globalAlpha = picture.see;
    c.drawImage(picture.image, -picture.width / 2, -high / 2, picture.width, high);
    c.globalAlpha = 1;
  }
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = "#5b9be0";
  for (const { line, wide } of sketch.rivers ?? []) {
    c.lineWidth = Math.max(wide, 2 / scale);
    trace([line], false);
    c.stroke();
  }
  // Under the ground: only dashes.
  c.setLineDash([10 / scale, 9 / scale]);
  for (const r of sketch.roads) {
    if (!r.tunnel) continue;
    c.strokeStyle = ROAD_COLOURS[r.road] as string;
    c.lineWidth = Math.max((ROAD_WIDE[r.road] as number) * 0.6, 2 / scale);
    trace([r.line], false);
    c.stroke();
  }
  c.setLineDash([]);
  for (const kind of [4, 3, 2, 1]) {
    c.strokeStyle = ROAD_COLOURS[kind] as string;
    // From far away a street would be thinner than a pixel.
    c.lineWidth = Math.max(ROAD_WIDE[kind] as number, ((5 - kind) * 0.4) / scale + 1 / scale);
    c.beginPath();
    for (const r of sketch.roads) {
      if (r.road !== kind || r.tunnel) continue;
      for (let i = 0; i < r.line.length; i += 2) {
        const [x, y] = [r.line[i] as number, r.line[i + 1] as number];
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
    c.stroke();
  }
  for (const { kind, x, y, turn } of sketch.landmarks ?? []) {
    const { label, plot } = landmarkOf(kind);
    c.save();
    c.translate(x, y);
    c.rotate((turn * Math.PI) / 180);
    c.fillStyle = "rgb(240 173 74 / 0.55)";
    c.strokeStyle = "#fff";
    c.lineWidth = 1.5 / scale;
    c.beginPath();
    c.rect(-plot[0], -plot[1], plot[0] * 2, plot[1] * 2);
    c.fill();
    c.stroke();
    c.restore();
    c.fillStyle = "#fff";
    c.textAlign = "center";
    c.font = `600 ${12 / scale}px system-ui, sans-serif`;
    c.fillText(label, x, y - Math.max(...plot) - 6 / scale);
  }
  c.restore();
  c.strokeStyle = "#f0ad4a";
  c.lineWidth = 2 / scale;
  c.strokeRect(-width / 2, -height / 2, width, height);
  if (drawing.length === 0) return;
  if (tool === "landmark") return;
  const shape = !isLine(tool);
  const wide = tool === "river" ? river : (ROAD_WIDE[road] as number);
  const colour = shape
    ? tool === "water"
      ? sea
        ? "#8a7a9c"
        : "#5b9be0"
      : tool === "beach" || tool === "hill"
        ? "#e2bd86"
        : (ZONE_COLOURS[zone] as string)
    : tool === "river"
      ? "#5b9be0"
      : (ROAD_COLOURS[road] as string);
  trace([drawing], shape);
  if (shape) {
    c.fillStyle = colour;
    c.globalAlpha = 0.45;
    c.fill();
    c.globalAlpha = 1;
  }
  c.strokeStyle = shape ? "#fff" : colour;
  c.lineWidth = shape ? 2 / scale : Math.max(wide, 3 / scale);
  c.stroke();
  c.fillStyle = "#fff";
  const last = drawing.length - 2;
  for (const i of [0, last]) {
    c.beginPath();
    c.arc(drawing[i] as number, drawing[i + 1] as number, 6 / scale, 0, Math.PI * 2);
    c.fill();
  }
}
