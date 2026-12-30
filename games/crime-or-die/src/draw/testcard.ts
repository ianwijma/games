/**
 * For tests: a graphics card that draws nothing and writes down what decides the picture. So a test can say that a picture is
 * still made in the same way, without a screen.
 *
 * What counts is how things are **at the moment that something is drawn**: which program, how it blends, what it does with the
 * depth, what the shader was told, and how much of what. Not which calls led to that. So whoever says twice that blending is on,
 * or moves such a line to another function, changes nothing. Whoever draws two things the other way round does, and so does whoever
 * forgets to turn something off again.
 */
import { boundsIn } from "./gl";
import * as shaders from "./shaders";
import * as skies from "./skyshaders";

/** What the shaders are called in the code, by their text. */
const NAMES = new Map(
  [...Object.entries(shaders), ...Object.entries(skies)].flatMap(([name, text]) =>
    typeof text === "string" && name.endsWith("_VERTEX") ? [[text, name.slice(0, -7)]] : [],
  ),
);
const nameOf = (source: string): string => {
  for (const [text, name] of NAMES) if (source.endsWith(text)) return name;
  return "a program without a name";
};

interface Program {
  name: string;
  /** What the shaders of this program can be told, and which of that are pictures. */
  has: Set<string>;
  samplers: Set<string>;
  /** What they were told, by the name it has in there. */
  told: Map<string, string>;
}
/** `uBites[3]` is one of `uBites`. */
const plain = (name: string): string => name.replace(/\[.*/, "");
interface Buffer {
  bytes: number;
  /** Only of what is made again for every picture. */
  data: Uint8Array | null;
  /** That was for a picture before this one. */
  old: boolean;
}
interface Fields {
  buffer: Buffer;
  stride: number;
  end: number;
  each: boolean;
}
interface Place {
  program: Program;
  name: string;
}
type Shader = { source: string };
type Texture = { says: string };

/** Short enough to read, and more than anybody sees. */
const short = (v: number): string => String(Number(v.toPrecision(5)) + 0);
const inShort = (all: Iterable<number>) => Array.from(all, short).join(" ");

/** The rectangle round flat things that are made again for every picture. Each point begins with its x and y. */
function roundOf(data: Uint8Array, stride: number): string {
  if (data.byteLength === 0) return "nowhere";
  const { x0, y0, x1, y1 } = boundsIn(new Uint8Array(data), stride);
  return `(${[x0, y0, x1, y1].map(short).join(",")})`;
}

/** The boxes that were drawn from one list, as they went to the card. */
export interface Drawn {
  program: string;
  /** How many bytes one of them takes: see `SOLID_BYTES` and `TILTED_BYTES`. */
  stride: number;
  data: Uint8Array;
}

/** So many letters on a line. */
const WIDE = 96;

export class Card {
  /** Everything that decided the picture, since `clear`. */
  private lines: string[] = [];
  /** What was drawn from lists that are made again for every picture, in the order in which they first came on the screen. */
  drawn: Drawn[] = [];
  private seen = new Set<Uint8Array>();
  private how = "";
  private told = new Map<string, string>();
  private row: string[] = [];

  private program: Program | null = null;
  private array: Map<number, Fields> | null = null;
  private buffer: Buffer | null = null;
  private unit = 0;
  private readonly units = new Map<number, Texture | null>();
  private readonly on = new Set<string>();
  private blend = "ONE ZERO";
  private faint = "0 0 0 0";
  private depth = "LESS";
  private deep = true;
  private colours = true;
  private offset = "0 0";
  private paint = "0 0 0 0";
  private far = 1;
  private view = "";

  private readonly programs: Program[] = [];
  private readonly buffers = new Set<Buffer>();

  /**
   * Begins a new picture, on a card that something else used in between. So whatever a picture does not say itself, but has from the
   * one before it, can be seen: it looks odd, is not there, or is called old. Only two things are left as they are, because the
   * game counts on it: which colours are written, and to what the depth is cleared.
   */
  clear() {
    [this.lines, this.drawn, this.row, this.how] = [[], [], [], ""];
    this.seen.clear();
    this.told.clear();
    for (const p of this.programs) p.told.clear();
    for (const b of this.buffers) b.old = b.data !== null;
    this.units.clear();
    this.on.clear();
    this.on.add("DEPTH_TEST");
    [this.unit, this.program, this.array] = [15, null, null];
    [this.blend, this.depth, this.deep] = ["ODD ODD", "ODD", false];
    [this.faint, this.offset, this.paint, this.view] = ["odd", "odd", "odd", "odd"];
  }
  /** What was written down. */
  read(): string[] {
    this.ends();
    return this.lines;
  }
  private ends() {
    let line = "";
    for (const word of this.row) {
      if (line.length + word.length > WIDE) {
        this.lines.push(`  ${line.trim()}`);
        line = "";
      }
      line += ` ${word}`;
    }
    if (line) this.lines.push(`  ${line.trim()}`);
    this.row = [];
  }

  private say(name: string, value: string) {
    const p = this.program;
    if (!p) throw new Error(`${name} is set without a program`);
    p.told.set(name, value);
  }
  private readonly uniform = (at: Place | null, values: Iterable<number>) => {
    if (!at) return;
    if (at.program !== this.program) throw new Error(`${at.name} belongs to another program`);
    this.say(at.name, inShort(values));
  };

  private draws(what: string, first: number, count: number, copies: number) {
    const { program, array } = this;
    if (!program || !array) throw new Error("Something is drawn without a program or a shape");
    const own = [...array.values()].find((f) => f.each) ?? [...array.values()][0];
    for (const f of array.values()) {
      const most = f.each ? copies : first + count;
      if (most * f.stride > f.buffer.bytes) throw new Error(`${program.name} draws too much`);
    }
    const blends = this.on.has("BLEND")
      ? `blend ${this.blend}${this.blend.includes("CONSTANT") ? ` ${this.faint}` : ""}`
      : "no blend";
    const depth = this.on.has("DEPTH_TEST")
      ? `depth ${this.depth}${this.deep ? "" : ", kept"}`
      : "no depth";
    const more = [
      ...(this.colours ? [] : ["unseen"]),
      ...(this.on.has("POLYGON_OFFSET_FILL") ? [`offset ${this.offset}`] : []),
    ];
    const how = [program.name, blends, depth, ...more, `${own?.stride} bytes`].join(", ");
    if (how !== this.how) {
      this.ends();
      this.lines.push(how);
      this.how = how;
    }
    const news: string[] = [];
    const known = new Set(Array.from(program.told.keys(), plain));
    const untold = [...program.has].filter((name) => !known.has(name));
    // By name: in which order a shader hears things makes no difference.
    for (const name of [...program.told.keys(), ...untold].sort()) {
      const value = program.told.get(name) ?? "untold";
      const is = program.samplers.has(name)
        ? (this.units.get(Number(value))?.says ?? "nothing")
        : value;
      if (this.told.get(name) !== is) news.push(`${name}=${is};`);
      this.told.set(name, is);
    }
    if (news.length > 0) {
      this.ends();
      this.row = news;
      this.ends();
    }
    const data = own?.buffer.data;
    if (!own || !data) {
      this.row.push(what);
      return;
    }
    const { stride } = own;
    const old = own.buffer.old ? "old " : "";
    if (!own.each) {
      const where = roundOf(data.slice(first * stride, (first + count) * stride), stride);
      this.row.push(`${old}${what} in ${where}`);
      return;
    }
    this.row.push(`${old}${what}`);
    if (this.seen.has(data)) return;
    this.seen.add(data);
    this.drawn.push({ program: program.name, stride, data: data.slice(0, copies * stride) });
  }

  /** What the drawing code thinks is the graphics card. Something that is not in here stops the test, so nothing is missed. */
  readonly gl = this.make() as unknown as WebGL2RenderingContext;
  private make(): object {
    const card = this;
    const { uniform } = this;
    const fill = (data: ArrayBuffer | ArrayBufferView, usage: string) => {
      const { buffer } = card;
      if (!buffer) throw new Error("There is no buffer to fill");
      buffer.bytes = data.byteLength;
      const all = ArrayBuffer.isView(data)
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : new Uint8Array(data);
      buffer.data = usage === "DYNAMIC_DRAW" ? all.slice() : null;
      buffer.old = false;
      if (buffer.data) card.buffers.add(buffer);
    };
    const calls = {
      // Bits, because they are added up.
      ...{ COLOR_BUFFER_BIT: 1, DEPTH_BUFFER_BIT: 2 },
      isContextLost: () => false,

      createShader: (): Shader => ({ source: "" }),
      shaderSource: (s: Shader, source: string) => Object.assign(s, { source }),
      ...{ compileShader() {}, deleteShader() {}, linkProgram() {} },
      ...{ getShaderParameter: () => true, getProgramParameter: () => true },
      createProgram() {
        const p: Program = { name: "", told: new Map(), has: new Set(), samplers: new Set() };
        card.programs.push(p);
        return p;
      },
      attachShader(p: Program, { source }: Shader) {
        if (!p.name) p.name = nameOf(source);
        for (const [, kind, name = ""] of source.matchAll(/uniform (?:highp )?(\w+) (\w+)/g)) {
          p.has.add(name);
          if (kind === "sampler2D") p.samplers.add(name);
        }
      },
      /** As on a real one there is no place for what the shaders do not have. */
      getUniformLocation(program: Program, name: string): Place | null {
        return program.has.has(plain(name)) ? { program, name } : null;
      },
      useProgram(p: Program) {
        card.program = p;
      },
      uniform1i: (at: Place | null, ...v: number[]) => uniform(at, v),
      uniform1f: (at: Place | null, ...v: number[]) => uniform(at, v),
      uniform2f: (at: Place | null, ...v: number[]) => uniform(at, v),
      uniform3f: (at: Place | null, ...v: number[]) => uniform(at, v),
      uniform4f: (at: Place | null, ...v: number[]) => uniform(at, v),

      createTexture: (): Texture => ({ says: "empty" }),
      activeTexture(unit: string) {
        card.unit = Number(unit.slice(7));
      },
      bindTexture(_: string, t: Texture | null) {
        card.units.set(card.unit, t);
      },
      texParameteri() {},
      texImage2D(_: string, __: number, format: string, ...more: unknown[]) {
        const t = card.units.get(card.unit);
        if (!t) throw new Error("There is no texture to fill");
        const own = more.find((v) => typeof v === "object" && v !== null && "width" in v);
        const [wide, high] = own ? [Reflect.get(own, "width"), Reflect.get(own, "height")] : more;
        t.says = `${own ? "picture" : format} ${wide} x ${high}`;
      },

      texSubImage2D() {
        if (!card.units.get(card.unit)) throw new Error("There is no texture to change");
      },

      createBuffer: (): Buffer => ({ bytes: 0, data: null, old: false }),
      deleteBuffer(b: Buffer) {
        // Whatever still draws from it draws too much.
        b.bytes = -1;
        card.buffers.delete(b);
      },
      bindBuffer(_: string, b: Buffer) {
        card.buffer = b;
      },
      bufferData: (_: string, data: ArrayBuffer | ArrayBufferView, usage: string) =>
        fill(data, usage),
      bufferSubData(_: string, at: number, data: ArrayBuffer) {
        const { buffer } = card;
        if (!buffer || at + data.byteLength > buffer.bytes) throw new Error("It does not fit");
        buffer.data ??= new Uint8Array(buffer.bytes);
        buffer.data.set(new Uint8Array(data), at);
        buffer.old = false;
        card.buffers.add(buffer);
      },
      createVertexArray: () => new Map<number, Fields>(),
      deleteVertexArray: (a: Map<number, Fields>) => a.clear(),
      bindVertexArray(a: Map<number, Fields> | null) {
        card.array = a;
      },
      enableVertexAttribArray() {},
      vertexAttribPointer(
        place: number,
        size: number,
        type: string,
        _: boolean,
        stride: number,
        offset: number,
      ) {
        const { array, buffer } = card;
        if (!array || !buffer) throw new Error("A field without a shape or a buffer");
        const end = offset + size * (type === "FLOAT" ? 4 : 1);
        array.set(place, { buffer, stride, end, each: false });
      },
      vertexAttribDivisor(place: number, every: number) {
        const field = card.array?.get(place);
        if (field) field.each = every > 0;
      },

      enable: (what: string) => card.on.add(what),
      disable: (what: string) => card.on.delete(what),
      blendFunc(from: string, to: string) {
        card.blend = `${from} ${to}`;
      },
      blendColor(...all: number[]) {
        card.faint = inShort(all);
      },
      depthFunc(what: string) {
        card.depth = what;
      },
      depthMask(on: boolean) {
        card.deep = on;
      },
      colorMask(...all: boolean[]) {
        card.colours = all.some(Boolean);
      },
      polygonOffset(...all: number[]) {
        card.offset = inShort(all);
      },
      clearColor(...all: number[]) {
        card.paint = inShort(all);
      },
      clearDepth(to: number) {
        card.far = to;
      },
      viewport(...all: number[]) {
        card.view = inShort(all);
      },
      clear(what: number) {
        card.ends();
        const colours = what & 1 && card.colours ? ` colour ${card.paint}` : "";
        // What may not write the depth does not clear it either.
        const deep = what & 2 && card.deep ? ` depth ${short(card.far)}` : "";
        card.lines.push(`clear${colours}${deep || (what & 2 ? " no depth" : "")}, ${card.view}`);
        card.how = "";
      },
      drawArrays: (what: string, first: number, count: number) =>
        card.draws(
          `${what === "TRIANGLES" ? "" : what}${first ? `${first}+` : ""}${count}`,
          first,
          count,
          0,
        ),
      drawArraysInstanced: (what: string, first: number, count: number, copies: number) =>
        card.draws(`${what === "TRIANGLES" ? "" : what}${count}*${copies}`, first, count, copies),
    };
    return new Proxy(calls, {
      get(own, name) {
        if (typeof name !== "string" || name in own) return Reflect.get(own, name);
        // The names of the card stand for themselves.
        if (/^[A-Z][A-Z0-9_]+$/.test(name)) return name;
        throw new Error(`The card of testcard.ts does not know gl.${name}. Add it there`);
      },
    });
  }
}

/** A canvas on which nobody draws anything that a test looks at, such as the sheet with small pictures. */
export function plainCanvas(): HTMLCanvasElement {
  const pen = new Proxy({} as Record<string, unknown>, {
    get: (own, name) => (typeof name === "string" && name in own ? own[name] : () => {}),
  });
  return { width: 0, height: 0, getContext: () => pen } as unknown as HTMLCanvasElement;
}
/** The canvas of the game, of so many pixels, on this card. */
export const canvasOn = (card: Card, wide: number, high: number): HTMLCanvasElement =>
  ({
    ...{ width: 0, height: 0, clientWidth: wide, clientHeight: high },
    getContext: (kind: string) => (kind === "webgl2" ? card.gl : null),
  }) as unknown as HTMLCanvasElement;
