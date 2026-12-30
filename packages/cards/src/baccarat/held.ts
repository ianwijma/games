/**
 * One big card in your hand, over the table. You bend it open with a finger or by tapping, or you see somebody else do
 * it. It has a small drawing of its own on the graphics card, on nothing, so the table stays in sight below it.
 *
 * It knows of the card only what it is told, and it asks before it shows more: see `HeldOptions`.
 */
import { finish, type Gl, type Paint, painted, program } from "@games/stage";
import { clamp, mix, smooth } from "../motion/move";
import {
  type Dot,
  type Edges,
  EYE,
  edgeOf,
  farthest,
  follow,
  grab,
  LONG,
  LONGSIDE,
  ROLL,
  SHORT,
  spanOf,
  type Way,
  WIDE,
} from "./bend";
import { bentFace, type Known } from "./face";

const f = (v: number) => v.toFixed(4);
const VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec2 aAt;
uniform vec2 uWay, uScreen, uShift, uSoft;
uniform float uFold, uStart, uRoll, uShade;
uniform vec3 uPlace;   // x and y in pixels, and pixels for a centimetre
out vec2 vUv;
out vec3 vNormal, vAt;
out float vPast;
const float PI = 3.14159265;
const vec3 EYE = vec3(${f(EYE[0])}, ${f(EYE[1])}, ${f(EYE[2])});
void main() {
  // The same as \`bentAt\`.
  float deep = dot(aAt, uWay) - uStart, off = uFold - deep, along = deep, up = 0.0;
  vec2 n = vec2(0.0, 1.0);
  if (off > 0.0) {
    float a = min(off / uRoll, PI);
    along = off > PI * uRoll ? uFold + off - PI * uRoll : uFold - uRoll * sin(a);
    up = uRoll * (1.0 - cos(a));
    n = vec2(sin(a), cos(a));
  }
  vPast = deep - uFold;
  vec2 flat2 = aAt + uWay * (along - deep) + uShift;
  vec3 p = vec3(flat2.x, up, flat2.y);
  vNormal = vec3(uWay.x * n.x, n.y, uWay.y * n.x);
  if (uShade > 0.5) {
    p.xz += vec2(0.25, 0.35) * (up + 0.22) + uSoft * (0.12 + up * 0.35);
    p.y = -0.01;
  }
  vAt = p;
  vUv = vec2(0.5 - aAt.x / ${f(WIDE)}, 0.5 + aAt.y / ${f(LONG)});
  vec2 look = (p.xz - EYE.xz) * (EYE.y / (EYE.y - p.y)) + EYE.xz;
  vec2 px = uPlace.xy + look * uPlace.z;
  // What came over always lies on top, also when it is nearly flat: else the two flicker.
  float over = clamp(off / max(uRoll, 1e-3) - 1.5, 0.0, 1.0) * 0.05;
  gl_Position = vec4(px.x / uScreen.x * 2.0 - 1.0, 1.0 - px.y / uScreen.y * 2.0, -p.y * 0.02 - over, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vNormal, vAt;
in float vPast;
uniform sampler2D uFace, uBack;
uniform float uShade, uCover;
out vec4 colour;
const vec3 EYE = vec3(${f(EYE[0])}, ${f(EYE[1])}, ${f(EYE[2])});
void main() {
  vec2 q = abs(vUv - 0.5) * vec2(${f(WIDE)}, ${f(LONG)}) - vec2(${f(WIDE / 2 - 0.36)}, ${f(LONG / 2 - 0.36)});
  float edge = length(max(q, 0.0)) - 0.36, soft = fwidth(edge);
  float inside = 1.0 - smoothstep(-soft, soft, edge);
  if (uShade > 0.5) { colour = vec4(0.0, 0.0, 0.0, 0.022 * inside); return; }
  vec3 n = normalize(vNormal), eye = normalize(EYE - vAt), sun = normalize(vec3(-0.35, 1.0, -0.45));
  bool back = dot(n, eye) > 0.0;
  if (!back) n = -n;
  vec3 base = back ? texture(uBack, vec2(1.0 - vUv.x, vUv.y)).rgb : texture(uFace, vUv).rgb;
  float lit = 0.5 + 0.56 * max(dot(n, sun), 0.0);
  if (back) {
    // The part that came over throws its shadow on the rest.
    if (vPast > 0.0) lit *= 1.0 - 0.5 * (1.0 - smoothstep(uCover - 0.35, uCover + 0.7, vPast)) * step(0.02, uCover);
    lit += 0.2 * pow(max(dot(reflect(-sun, n), eye), 0.0), 18.0);
  }
  colour = vec4(base * lit, 1.0) * inside;
}`;
/** Many thin shadows a bit apart, along a spiral, are one soft one. */
const SHADES = 20;
/** Dots for a centimetre of its face. */
const DOTS = 100;
const PAPER = "#fffaf0";

/** The card, for the graphics card: a net of small squares, so it can bend. */
function build(gl: Gl, backPaint: Paint) {
  const look = program(gl, VERTEX, FRAGMENT);
  const [wide, long] = [36, 50];
  const points: number[] = [];
  const triangles: number[] = [];
  for (let j = 0; j <= long; j++) {
    for (let i = 0; i <= wide; i++) points.push((i / wide - 0.5) * WIDE, (j / long - 0.5) * LONG);
  }
  for (let j = 0; j < long; j++) {
    for (let i = 0; i < wide; i++) {
      const a = j * (wide + 1) + i;
      const under = a + wide + 1;
      triangles.push(a, a + 1, under, a + 1, under + 1, under);
    }
  }
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(triangles), gl.STATIC_DRAW);
  const paint = (texture: WebGLTexture, own: Paint) => {
    const [w, h] = [Math.round(WIDE * DOTS), Math.round(LONG * DOTS)];
    const picture = painted(w, h, DOTS, own, PAPER);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    finish(gl, gl.TEXTURE_2D);
  };
  const [face, back] = [gl.createTexture(), gl.createTexture()];
  paint(back, backPaint);
  return {
    look,
    face: (own: Paint) => paint(face, own),
    back: (own: Paint) => paint(back, own),
    draw() {
      gl.bindVertexArray(array);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, face);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, back);
      gl.uniform1i(look.at("uFace"), 0);
      gl.uniform1i(look.at("uBack"), 1);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST);
      gl.uniform1f(look.at("uShade"), 1);
      for (let k = 0; k < SHADES; k++) {
        const [r, a] = [Math.sqrt((k + 0.5) / SHADES), k * 2.4];
        gl.uniform2f(look.at("uSoft"), r * Math.cos(a), r * Math.sin(a));
        gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
      }
      gl.uniform1f(look.at("uShade"), 0);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
    },
  };
}

/** Where a card is on the screen: its middle, and how high it is, in CSS pixels. */
export interface Place {
  x: number;
  y: number;
  height: number;
}
/** A card in the hand, and what this page knows of it. */
export interface Grip extends Known {
  id: string;
  /** A finger on this page may bend it. */
  yours: boolean;
  /** And bend it so far that it falls open. */
  opens: boolean;
}
export interface HeldOptions {
  /** Paints in centimetres. */
  back: Paint;
  /** The same for its face. Only what is known of it, or it tells a secret. */
  face?: (known: Known) => Paint;
  /** Nothing flies or falls: for who does not want that. */
  calm: boolean;
  /** You begin to look at this edge. It only shows what is there once `know` has said it. */
  onEdge(edge: typeof SHORT | typeof LONGSIDE): void;
  /** You bent it so far that it wants to fall open. It does when `know` has said which card it is. */
  onWants(): void;
}
/** comes: on its way to your hand. held: it lies there. falls: it is falling open. open: it lies open. leaves: it goes. */
export type Stage = "none" | "comes" | "held" | "falls" | "open" | "leaves";
export interface Held {
  readonly grip: Grip | null;
  readonly stage: Stage;
  /** How fast the paper goes, in centimetres a second. For its sound. */
  readonly speed: number;
  /** The edge that can be read at this moment. 0: none. */
  readonly reads: 0 | typeof SHORT | typeof LONGSIDE;
  /** Where it lies in your hand. */
  readonly home: Place;
  resize(size: { width: number; height: number }, dots: number, home: Place): void;
  /** Comes from there. The one before is gone. */
  take(grip: Grip, from: Place): void;
  /** There is more to know of it now. */
  know(more: Partial<Pick<Grip, "may" | "suit" | "card" | "opens">>): void;
  /** It bends by itself until this edge can be read. Null: it lies down again. For a card that somebody else has. */
  lift(edge: typeof SHORT | typeof LONGSIDE | null): void;
  /** Falls open now. It has to be known. */
  open(): void;
  /** It may not open now after all: it lies down again, and a finger can try once more. */
  relax(): void;
  /** Goes there, and is gone. */
  leave(to: Place, seconds?: number): void;
  drop(): void;
  /** A finger, in CSS pixels. False: there is nothing to hold there. */
  press(x: number, y: number): boolean;
  move(x: number, y: number): void;
  release(): void;
  /** Without a finger: the short edge, the long edge, and open. */
  tap(): void;
  /** Draws it, `dt` seconds later. */
  frame(dt: number): void;
  repaint(): void;
  dispose(): void;
}

/** Seconds that it takes to come, to fall open, and to go. */
const [COMES, FALLS, LEAVES] = [0.32, 0.36, 0.28] as const;
/** Around the card a finger may be so many centimetres off. On a phone that is what goes wrong with this. */
const AROUND = 2;
/** So far a finger moves before it is no tap any more. */
const MOVED = 0.22;
/** The edge goes a bit ahead of the thumb, or the thumb lies on what you want to see. */
const AHEAD = 1.3;
/** It gets heavy so close to where it falls open, and that is so much further. So nobody opens it by accident. */
const [HEAVY, FURTHER] = [0.5, 1.15] as const;
/** When it may bend further than this, what is at that edge is known. */
const READS = 2;
/** So many seconds a flick counts after the finger is gone: over a slow line the edge is only known then. */
const FLICK = 0.9;
const NEAR: Way = [0, -1];
const SIDE: Way = [-1, 0];

/** It fails when there is no WebGL 2. */
export function createHeld(canvas: HTMLCanvasElement, options: HeldOptions): Held {
  const { back, face = bentFace, calm, onEdge, onWants } = options;
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
  });
  if (!gl) throw new Error("This browser has no WebGL 2");
  let kit = build(gl, back);
  let size = { width: 1, height: 1 };
  let home: Place = { x: 0, y: 0, height: 1 };
  let at: Place = { ...home };

  let grip: Grip | null = null;
  let stage: Stage = "none";
  let way: Way = NEAR;
  let aim: Way = NEAR;
  let [fold, target, speed] = [0, 0, 0];
  /** What this page has asked about, and whether it asked to open. */
  let asked: Edges = 0;
  let wants = false;
  let taps = 0;
  /** From 0 to 1 on its way, or falling open. */
  let t = 0;
  let from: Place = home;
  let to: Place = home;
  let lasts: number = COMES;
  let begins = { fold: 0, angle: 0 };
  /** `wants`: how far it would bend if nothing held it back. */
  let finger: { hold: Dot; x: number; y: number; moved: boolean; wants: number } | null = null;
  /** Where the finger let go of it, and how long ago. */
  let flick: { way: Way; wants: number; since: number } | null = null;

  const paint = () => grip && kit.face(face(grip));
  const clear = () => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  };
  const lost = (event: Event) => event.preventDefault();
  const restored = () => {
    kit = build(gl, back);
    paint();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);

  const ask = (edge: typeof SHORT | typeof LONGSIDE) => {
    if ((asked & edge) !== 0) return;
    asked = (asked | edge) as Edges;
    onEdge(edge);
  };
  const wish = () => {
    if (!grip?.opens || wants) return;
    wants = true;
    [finger, flick] = [null, null];
    onWants();
    if (grip?.card !== null) api.open();
  };
  /** Bent so far over what may be seen that it opens. Only after this edge could be read, so never by accident in one go. */
  const opensAt = (from: Way, wanted: number) => {
    const end = grip ? farthest(from, grip.may) : 0;
    if (end > READS && wanted > end + FURTHER) wish();
  };
  /**
   * Where a finger has it. It gets heavy at the end, and far over that it wants to open. What may be seen can become
   * more while a finger holds it still, so this is worked out for every picture.
   */
  function pulled(wanted: number, may: Grip["may"]): number {
    const end = farthest(aim, may);
    const heavy = end - HEAVY;
    return wanted < heavy ? wanted : end - HEAVY * Math.exp(-(wanted - heavy) / 0.7);
  }

  function bends(dt: number) {
    if (!grip) return;
    if (finger?.moved) target = pulled(finger.wants, grip.may);
    // It has some weight: it comes after your finger, quickly. To another side it goes down first.
    const turns = way[0] * aim[0] + way[1] * aim[1] < 0.6;
    const goes = turns ? 0 : Math.min(target, farthest(aim, grip.may));
    fold += (goes - fold) * (calm ? 1 : Math.min(1, dt * (finger ? 24 : 11)));
    if (turns) {
      if (fold < 0.12) way = aim;
    } else {
      const k = Math.min(1, dt * 16);
      const [x, y] = [mix(way[0], aim[0], k), mix(way[1], aim[1], k)];
      const l = Math.hypot(x, y) || 1;
      way = [x / l, y / l];
    }
    fold = Math.min(fold, farthest(way, grip.may));
  }
  function falls(dt: number) {
    t = calm ? 1 : Math.min(1, t + dt / FALLS);
    // It ends straight, whatever corner it was held at.
    const quarter = Math.PI / 2;
    const straight = Math.round(begins.angle / quarter) * quarter;
    const a = mix(begins.angle, straight, smooth(t * 1.6));
    way = [Math.cos(a), Math.sin(a)];
    fold = mix(begins.fold, spanOf(way) + Math.PI * ROLL, t ** 1.5);
    if (t >= 1) stage = "open";
  }
  function flies(dt: number) {
    t = calm ? 1 : Math.min(1, t + dt / lasts);
    const part = smooth(t);
    at = {
      x: mix(from.x, to.x, part),
      y: mix(from.y, to.y, part),
      height: mix(from.height, to.height, part),
    };
    if (t < 1) return;
    if (stage === "comes") stage = "held";
    else api.drop();
  }
  /** On its way to another place, open or not. */
  const goesTo = (next: Place, seconds: number) => {
    [from, to, lasts, t] = [{ ...at }, next, seconds, 0];
  };

  function draw() {
    if (!gl || gl.isContextLost()) return;
    clear();
    const whole = spanOf(way);
    const open = stage === "falls" ? t : stage === "open" || isOpen ? 1 : 0;
    // Flat at the end, and back in the middle.
    const roll = ROLL * Math.max(0.02, 1 - open ** 5);
    const bent = Math.min(fold, whole + Math.PI * roll);
    const back = smooth(open) * (2 * bent - Math.PI * roll - whole);
    const { look } = kit;
    look.use();
    gl.uniform2f(look.at("uWay"), way[0], way[1]);
    gl.uniform1f(look.at("uFold"), bent);
    gl.uniform1f(look.at("uStart"), -whole / 2);
    gl.uniform1f(look.at("uRoll"), roll);
    gl.uniform2f(look.at("uShift"), -way[0] * back, -way[1] * back);
    gl.uniform3f(look.at("uPlace"), at.x, at.y, at.height / LONG);
    gl.uniform2f(look.at("uScreen"), size.width, size.height);
    gl.uniform1f(look.at("uCover"), Math.max(0, bent - Math.PI * roll));
    kit.draw();
  }
  /** It fell open, and is on its way now. */
  let isOpen = false;

  const onCard = (x: number, y: number): Dot => {
    const one = at.height / LONG || 1;
    return [(x - at.x) / one, (y - at.y) / one];
  };

  const api: Held = {
    get grip() {
      return grip;
    },
    get stage() {
      return stage;
    },
    get speed() {
      return speed;
    },
    get reads() {
      if (!grip || stage !== "held") return 0;
      const end = farthest(way, grip.may);
      return end > READS && fold > end - HEAVY * 1.6 ? edgeOf(way) : 0;
    },
    get home() {
      return home;
    },
    resize(next, dots, place) {
      size = next;
      home = place;
      canvas.width = Math.max(1, Math.round(next.width * dots));
      canvas.height = Math.max(1, Math.round(next.height * dots));
      if (stage === "comes") to = home;
      else if (stage !== "leaves") at = { ...home };
    },
    take(next, start) {
      grip = next;
      [stage, way, aim, fold, target, asked, wants, taps] = [
        "comes",
        NEAR,
        NEAR,
        0,
        0,
        0,
        false,
        0,
      ];
      isOpen = false;
      [finger, flick] = [null, null];
      at = { ...start };
      goesTo(home, COMES);
      canvas.style.visibility = "visible";
      paint();
    },
    know(more) {
      if (!grip) return;
      const before = grip;
      grip = { ...grip, ...more };
      const same = before.may.join() === grip.may.join() && before.card === grip.card;
      if (!same || before.suit !== grip.suit) paint();
      if (wants && grip.card !== null && stage === "held") api.open();
      // They pulled it over long ago, and only now it is known what is there.
      if (finger?.moved) opensAt(aim, finger.wants);
      else if (flick) opensAt(flick.way, flick.wants);
    },
    lift(edge) {
      if (stage !== "held" && stage !== "comes") return;
      if (edge !== null) aim = edge === SHORT ? NEAR : SIDE;
      target = edge === null ? 0 : Number.POSITIVE_INFINITY;
    },
    open() {
      if (!grip || grip.card === null || (stage !== "held" && stage !== "comes")) return;
      if (stage === "comes") at = { ...home };
      if (fold < 0.05) way = NEAR;
      begins = { fold, angle: Math.atan2(way[1], way[0]) };
      [stage, t] = ["falls", 0];
      isOpen = true;
      finger = null;
    },
    relax() {
      if (stage !== "held") return;
      [wants, target, taps] = [false, 0, 0];
    },
    leave(place, seconds = LEAVES) {
      if (!grip || stage === "leaves") return;
      if (stage === "falls") [fold, way] = [spanOf(NEAR) + Math.PI * ROLL, NEAR];
      if (!isOpen) target = 0;
      stage = "leaves";
      finger = null;
      goesTo(place, seconds);
    },
    drop() {
      grip = null;
      stage = "none";
      finger = null;
      speed = 0;
      canvas.style.visibility = "hidden";
    },
    press(x, y) {
      if (!grip?.yours || stage !== "held" || wants) return false;
      const [cx, cy] = onCard(x, y);
      if (Math.abs(cx) > WIDE / 2 + AROUND || Math.abs(cy) > LONG / 2 + AROUND) return false;
      finger = { hold: grab([cx, cy]), x: cx, y: cy, moved: false, wants: 0 };
      flick = null;
      return true;
    },
    move(x, y) {
      if (!finger || !grip) return;
      const [cx, cy] = onCard(x, y);
      const [dx, dy] = [cx - finger.x, cy - finger.y];
      if (!finger.moved && Math.hypot(dx, dy) < MOVED) return;
      finger.moved = true;
      taps = 0;
      const [hx, hy] = finger.hold;
      const next = follow(finger.hold, [hx + dx * AHEAD, hy + dy * AHEAD]);
      aim = next.way;
      finger.wants = next.wants;
      if (next.wants > 0.2) ask(edgeOf(aim));
      opensAt(aim, next.wants);
    },
    release() {
      if (!finger) return;
      const { moved, wants: wanted } = finger;
      finger = null;
      if (!moved) return api.tap();
      flick = { way: aim, wants: wanted, since: 0 };
      target = 0;
    },
    tap() {
      if (!grip?.yours || stage !== "held" || wants) return;
      if (grip.opens && taps >= 2) return wish();
      const edge = taps++ % 2 === 0 ? SHORT : LONGSIDE;
      api.lift(edge);
      ask(edge);
    },
    frame(dt) {
      if (!grip) return;
      const before = fold;
      if (flick) flick.since += dt;
      if (flick && flick.since > FLICK) flick = null;
      if (stage === "comes" || stage === "leaves") flies(dt);
      if (!grip) {
        clear();
        return;
      }
      if (stage === "falls") falls(dt);
      else if (!isOpen) bends(dt);
      speed = Math.abs(fold - before) / Math.max(dt, 0.001);
      draw();
    },
    repaint() {
      kit.back(back);
      paint();
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      grip = null;
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
  api.drop();
  return api;
}
export const placeBetween = (a: Place, b: Place, part: number): Place => ({
  x: mix(a.x, b.x, clamp(part)),
  y: mix(a.y, b.y, clamp(part)),
  height: mix(a.height, b.height, clamp(part)),
});
