/**
 * For tests: a graphics card that draws nothing and writes down what decides the picture. So a test can say that a picture is
 * still made in the same way, without a screen.
 *
 * What counts is how things are **at the moment that something is drawn**: which program, how it blends, what it does with the
 * depth, which colours it writes, what the shader was told, how its pictures are read, which fields of a point it gets, and how
 * much of what. Not which calls led to that. So whoever says twice that blending is on, or moves such a line to another function,
 * changes nothing. Whoever draws two things the other way round does, and so does whoever forgets to turn something off again.
 *
 * It begins as a real one does, with what the standard says: a texture that nobody gave a filter asks for smaller copies of itself,
 * and without those it is black. What a real one refuses stops the test here.
 */
import { hashText } from "../map/num";
import { boundsIn } from "./gl";
import {
  BUILDING_FRAGMENT,
  BUILDING_VERTEX,
  SHADOW_FRAGMENT,
  SHADOW_VERTEX,
} from "./shaders/building";
import { FIELD_FRAGMENT, FIELD_VERTEX } from "./shaders/field";
import {
  GLOW_FRAGMENT,
  GLOW_VERTEX,
  SIGNS_FRAGMENT,
  SIGNS_VERTEX,
  SPRITE_FRAGMENT,
  SPRITE_VERTEX,
} from "./shaders/flat";
import { GROUND_FRAGMENT, GROUND_VERTEX } from "./shaders/ground";
import { LEAF_FRAGMENT, LEAF_VERTEX } from "./shaders/leaf";
import { ROAD_FRAGMENT, ROAD_VERTEX } from "./shaders/road";
import { SOLID_FRAGMENT, SOLID_SHADOW_VERTEX, SOLID_VERTEX } from "./shaders/solid";
import { FALL_FRAGMENT, FALL_VERTEX } from "./skyshaders";

/** What the shaders are called in the code, by their text. One that is not in here is "a shader without a name", and a pin is red. */
const NAMES = new Map(
  Object.entries({
    ...{ BUILDING_FRAGMENT, BUILDING_VERTEX, FIELD_FRAGMENT, FIELD_VERTEX },
    ...{ GLOW_FRAGMENT, GLOW_VERTEX, GROUND_FRAGMENT, GROUND_VERTEX, ROAD_FRAGMENT, ROAD_VERTEX },
    ...{ SHADOW_FRAGMENT, SHADOW_VERTEX, SIGNS_FRAGMENT, SIGNS_VERTEX },
    ...{ SOLID_FRAGMENT, SOLID_SHADOW_VERTEX, SOLID_VERTEX, SPRITE_FRAGMENT, SPRITE_VERTEX },
    ...{ FALL_FRAGMENT, FALL_VERTEX, LEAF_FRAGMENT, LEAF_VERTEX },
  }).map(([name, text]) => [text, name] as const),
);
const nameOf = (source: string): string => {
  for (const [text, name] of NAMES) {
    if (source.endsWith(text)) return name.replace(/_(?:VERTEX|FRAGMENT)$/, "");
  }
  return "a shader without a name";
};

interface Shader {
  kind: string;
  source: string;
  compiled: boolean;
}
interface Program {
  shaders: Shader[];
  linked: boolean;
  name: string;
  /** What the shaders of this program can be told, and what kind of thing that is. */
  has: Map<string, string>;
  /** The places of the fields that it reads of every point. */
  reads: number[];
  /** What they were told, by the name it has in there. */
  told: Map<string, string>;
}
/** Which kinds of things a call can tell. For any other kind a real card does nothing. */
const TELLS: Record<string, readonly string[]> = {
  "1i": ["int", "sampler2D"],
  ...{ "1f": ["float"], "2f": ["vec2"], "3f": ["vec3"], "4f": ["vec4"] },
};
/** `uBites[3]` is one of `uBites`. */
const plain = (name: string): string => name.replace(/\[.*/, "");
interface Buffer {
  bytes: number;
  /** Only of what is made again for every picture. */
  data: Uint8Array | null;
  /** That was for a picture before this one. */
  old: boolean;
}
interface Field {
  /** Without this a shader reads the same nothing for every point. */
  on: boolean;
  buffer: Buffer | null;
  /** `4f@16/44`: four floats from byte 16 of every 44. `b` are bytes. */
  what: string;
  stride: number;
  /** One for every copy, and not for every point. It gets a `*`. */
  each: boolean;
}
type Fields = Map<number, Field>;
const fieldIn = (all: Fields | null, place: number): Field => {
  if (!all) throw new Error("A field without a shape");
  const field = all.get(place) ?? { on: false, buffer: null, what: "", stride: 0, each: false };
  all.set(place, field);
  return field;
};
interface Place {
  program: Program;
  name: string;
}
interface Texture {
  /** What is in it: a sheet that was drawn, or numbers. */
  holds: string;
  /** How it is read, by the names of the card. */
  read: Record<string, string>;
}
const READ = {
  TEXTURE_MIN_FILTER: "NEAREST_MIPMAP_LINEAR",
  TEXTURE_MAG_FILTER: "LINEAR",
  TEXTURE_WRAP_S: "REPEAT",
  TEXTURE_WRAP_T: "REPEAT",
};
const saysOf = ({ holds, read }: Texture) => `${holds} ${Object.values(read).join(" ")}`;
/** The numbers in a texture as one number: another one when any of them is another one. */
const codeOf = (data: ArrayLike<number>) => hashText(Array.from(data).join()).toString(36);
/** The game has one kind of texture and one kind of buffer. A new kind would need a place of its own in here. */
const only = (is: string, one: string) => {
  if (is !== one) throw new Error(`The card of testcard.ts knows ${one} and not ${is}`);
};
/** What can be turned on that has words of its own below. */
const TOLD = ["BLEND", "DEPTH_TEST", "POLYGON_OFFSET_FILL"];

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

/** What the card made is of this class, and no plain object: of those `memoryOf` in `testview.ts` puts a copy back, that no card knows. */
class Made {}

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
  private array: Fields | null = null;
  /** Which fields a program got the last time, by its name. */
  private readonly fields = new Map<string, string>();
  private buffer: Buffer | null = null;
  private unit = 0;
  private readonly units = new Map<number, Texture | null>();
  private readonly on = new Set<string>();
  private blend = "ONE ZERO";
  private faint = "0 0 0 0";
  private depth = "LESS";
  private deep = true;
  /** Which of red, green, blue and alpha are written. */
  private colours = "rgba";
  private offset = "0 0";
  private paint = "0 0 0 0";
  private far = 1;
  /** The part of the canvas that is drawn on, now and when it was last written down. */
  private view = "";
  private viewed = "";
  /** The canvas it draws on, and what the game asked for when it got this card. */
  canvas = { width: 0, height: 0 };
  asked = "";

  private programs: Program[] = [];
  private readonly buffers = new Set<Buffer>();
  /** All that was made on it and is still there, and what is from before the card was lost. */
  private readonly things = new Set<object>();
  private readonly gone = new WeakSet<object>();
  /** How many things are on it, and whether this one is. */
  get holds(): number {
    return this.things.size;
  }
  has(one: object | undefined): boolean {
    return one !== undefined && this.things.has(one);
  }

  /**
   * The browser takes the memory of the card back, and gives an empty one. The game still holds everything that it made, and the card
   * knows nothing of it any more. A real one draws nothing with that and does not complain. This one stops the test.
   */
  lose() {
    for (const one of this.things) this.gone.add(one);
    for (const all of [this.things, this.buffers, this.units]) all.clear();
    this.programs = [];
    [this.program, this.array, this.buffer] = [null, null, null];
  }
  private makes<T extends object>(one: T): T {
    if (Object.getPrototypeOf(one) === Object.prototype) Object.setPrototypeOf(one, Made.prototype);
    this.things.add(one);
    return one;
  }
  private there<T extends object | null>(one: T): T {
    if (one === null || this.things.has(one)) return one;
    const why = this.gone.has(one)
      ? "was lost with the card"
      : "the card did not make, or threw away";
    throw new Error(`The game uses what ${why}`);
  }

  /**
   * Begins a new picture, on a card that something else used in between. So whatever a picture does not say itself, but has from the
   * one before it, can be seen: it looks odd, is not there, or is called old. Only two things are left as they are, because the
   * game counts on it: which colours are written, and to what the depth is cleared.
   */
  clear() {
    [this.lines, this.drawn, this.row, this.how] = [[], [], [], ""];
    this.seen.clear();
    this.told.clear();
    this.fields.clear();
    for (const p of this.programs) p.told.clear();
    for (const b of this.buffers) b.old = b.data !== null;
    this.units.clear();
    this.on.clear();
    this.on.add("DEPTH_TEST");
    [this.unit, this.program, this.array] = [15, null, null];
    [this.blend, this.depth, this.deep] = ["ODD ODD", "ODD", false];
    [this.faint, this.offset, this.paint, this.view] = ["odd", "odd", "odd", "odd"];
    this.viewed = "";
  }
  /** What was written down. */
  read(): string[] {
    this.ends();
    const { width, height } = this.canvas;
    return [`canvas ${width} x ${height} ${this.asked}`, ...this.lines];
  }
  private ends() {
    let line = "";
    for (const word of this.row) {
      if (line && line.length + word.length > WIDE) {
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
  private readonly uniform =
    (how: string) =>
    (at: Place | null, ...values: number[]) => {
      if (!at) return;
      if (at.program !== this.program) throw new Error(`${at.name} belongs to another program`);
      const kind = at.program.has.get(plain(at.name)) ?? "";
      if (!TELLS[how]?.includes(kind)) throw new Error(`${at.name} is a ${kind}, not ${how}`);
      this.say(at.name, inShort(values));
    };

  private draws(what: string, first: number, count: number, copies: number) {
    const { program, array } = this;
    if (!program || !array) throw new Error("Something is drawn without a program or a shape");
    const all = [...array.values()];
    const own = all.find((f) => f.each) ?? all[0];
    for (const f of all) {
      if (!f.on) continue;
      if (!f.buffer) throw new Error(`${program.name} reads a field that is nowhere`);
      const most = f.each ? copies : first + count;
      if (most * f.stride > f.buffer.bytes) throw new Error(`${program.name} draws too much`);
    }
    const places = [...new Set([...program.reads, ...array.keys()])].sort((a, b) => a - b);
    const fields = places
      .map((place) => {
        const f = array.get(place);
        return `${place}:${f?.on ? f.what + (f.each ? "*" : "") : "off"}`;
      })
      .join(" ");
    const blends = this.on.has("BLEND")
      ? `blend ${this.blend}${this.blend.includes("CONSTANT") ? ` ${this.faint}` : ""}`
      : "no blend";
    const depth = this.on.has("DEPTH_TEST")
      ? `depth ${this.depth}${this.deep ? "" : ", kept"}`
      : "no depth";
    const more = [
      ...(this.colours === "rgba" ? [] : [this.colours ? `only ${this.colours}` : "unseen"]),
      ...(this.on.has("POLYGON_OFFSET_FILL") ? [`offset ${this.offset}`] : []),
      ...[...this.on].filter((what) => !TOLD.includes(what)).sort(),
      ...(this.view === this.viewed ? [] : [`on ${this.view}`]),
    ];
    const how = [program.name, blends, depth, ...more, `${own?.stride} bytes`].join(", ");
    if (how !== this.how) {
      this.ends();
      this.lines.push(how);
      this.how = how;
    }
    const news: string[] = [];
    if (this.fields.get(program.name) !== fields) news.push(`fields ${fields};`);
    this.fields.set(program.name, fields);
    const known = new Set(Array.from(program.told.keys(), plain));
    const untold = [...program.has.keys()].filter((name) => !known.has(name));
    // By name: in which order a shader hears things makes no difference.
    for (const name of [...program.told.keys(), ...untold].sort()) {
      const value = program.told.get(name) ?? "untold";
      const texture = this.units.get(Number(value));
      const isRead = program.has.get(name) === "sampler2D";
      const is = isRead ? (texture ? saysOf(texture) : "nothing") : value;
      if (this.told.get(name) !== is) news.push(`${name}=${is};`);
      this.told.set(name, is);
    }
    if (news.length > 0) {
      this.ends();
      this.row = news;
      this.ends();
    }
    const data = own?.buffer?.data;
    if (!own || !data) {
      this.row.push(what);
      return;
    }
    const { stride } = own;
    const old = own.buffer?.old ? "old " : "";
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
      // One that does not tell whether its programs are there yet.
      getExtension: () => null,

      createShader: (kind: string): Shader => ({ kind, source: "", compiled: false }),
      shaderSource: (s: Shader, source: string) => Object.assign(s, { source }),
      compileShader: (s: Shader) => Object.assign(s, { compiled: s.source !== "" }),
      deleteShader() {},
      getShaderParameter: (s: Shader) => s.compiled,
      getShaderInfoLog: () => "it was not compiled",
      createProgram() {
        const p: Program = {
          ...{ shaders: [], linked: false, name: "" },
          ...{ has: new Map(), reads: [], told: new Map() },
        };
        card.programs.push(p);
        return card.makes(p);
      },
      attachShader: (p: Program, s: Shader) => p.shaders.push(s),
      linkProgram(p: Program) {
        const [vertex, fragment] = ["VERTEX_SHADER", "FRAGMENT_SHADER"].map((kind) =>
          p.shaders.find((s) => s.kind === kind && s.compiled),
        );
        if (!vertex || !fragment) return;
        p.linked = true;
        const [name, other] = [nameOf(vertex.source), nameOf(fragment.source)];
        p.name = name === other ? name : `${name} with ${other}`;
        for (const { source } of [vertex, fragment]) {
          for (const [, kind = "", told = ""] of source.matchAll(
            /uniform (?:highp )?(\w+) (\w+)/g,
          )) {
            p.has.set(told, kind);
          }
        }
        const places = vertex.source.matchAll(/layout\(location=(\d+)\) in/g);
        p.reads = Array.from(places, ([, place]) => Number(place));
      },
      getProgramParameter: (p: Program) => p.linked,
      getProgramInfoLog: () => "it was not linked",
      /** As on a real one there is no place for what the shaders do not have. */
      getUniformLocation(program: Program, name: string): Place | null {
        return program.has.has(plain(name)) ? { program, name } : null;
      },
      useProgram(p: Program) {
        card.program = card.there(p);
      },
      uniform1i: uniform("1i"),
      uniform1f: uniform("1f"),
      uniform2f: uniform("2f"),
      uniform3f: uniform("3f"),
      uniform4f: uniform("4f"),

      createTexture: (): Texture => card.makes({ holds: "empty", read: { ...READ } }),
      deleteTexture(t: Texture) {
        card.things.delete(t);
      },
      activeTexture(unit: string) {
        card.unit = Number(unit.slice(7));
      },
      bindTexture(kind: string, t: Texture | null) {
        only(kind, "TEXTURE_2D");
        card.units.set(card.unit, card.there(t));
      },
      texParameteri(kind: string, what: string, how: string) {
        only(kind, "TEXTURE_2D");
        const t = card.units.get(card.unit);
        if (!t) throw new Error("There is no texture to say this of");
        if (!(what in READ)) throw new Error(`The card of testcard.ts does not know ${what}`);
        t.read[what] = how;
      },
      texImage2D(kind: string, _: number, format: string, ...more: unknown[]) {
        only(kind, "TEXTURE_2D");
        const t = card.units.get(card.unit);
        if (!t) throw new Error("There is no texture to fill");
        const own = more.find((v) => typeof v === "object" && v !== null && "width" in v);
        const [wide, high] = own ? [Reflect.get(own, "width"), Reflect.get(own, "height")] : more;
        const holds = own ? "drawn" : codeOf(more.at(-1) as Uint8Array);
        t.holds = `${format} ${wide} x ${high} ${holds}`;
      },
      generateMipmap(kind: string) {
        only(kind, "TEXTURE_2D");
        const t = card.units.get(card.unit);
        if (!t || t.holds === "empty") throw new Error("There is no texture to make smaller");
        t.holds += " and smaller";
      },
      /** The game always changes all of a texture. */
      texSubImage2D(kind: string, _: number, x: number, y: number, ...more: unknown[]) {
        only(kind, "TEXTURE_2D");
        const t = card.units.get(card.unit);
        const [wide, high] = more;
        const [format, ...rest] = t?.holds.split(" ") ?? [];
        if (!t || !format) throw new Error("There is no texture to change");
        if (x || y || rest.slice(0, 3).join(" ") !== `${wide} x ${high}`) {
          throw new Error("The card of testcard.ts only knows how to change a whole texture");
        }
        t.holds = `${format} ${wide} x ${high} ${codeOf(more.at(-1) as Uint8Array)}`;
      },

      createBuffer: (): Buffer => card.makes({ bytes: 0, data: null, old: false }),
      deleteBuffer(b: Buffer) {
        // Whatever still draws from it draws too much.
        b.bytes = -1;
        card.buffers.delete(b);
        card.things.delete(b);
      },
      bindBuffer(kind: string, b: Buffer) {
        only(kind, "ARRAY_BUFFER");
        card.buffer = card.there(b);
      },
      bufferData(kind: string, data: ArrayBuffer | ArrayBufferView, usage: string) {
        only(kind, "ARRAY_BUFFER");
        fill(data, usage);
      },
      bufferSubData(kind: string, at: number, data: ArrayBuffer) {
        only(kind, "ARRAY_BUFFER");
        const { buffer } = card;
        if (!buffer || at + data.byteLength > buffer.bytes) throw new Error("It does not fit");
        buffer.data ??= new Uint8Array(buffer.bytes);
        buffer.data.set(new Uint8Array(data), at);
        buffer.old = false;
        card.buffers.add(buffer);
      },
      createVertexArray: (): Fields => card.makes(new Map()),
      deleteVertexArray(a: Fields) {
        a.clear();
        card.things.delete(a);
      },
      bindVertexArray(a: Fields | null) {
        card.array = card.there(a);
      },
      enableVertexAttribArray(place: number) {
        fieldIn(card.array, place).on = true;
      },
      vertexAttribPointer(
        place: number,
        size: number,
        type: string,
        isPart: boolean,
        stride: number,
        offset: number,
      ) {
        const { buffer } = card;
        if (!buffer) throw new Error("A field without a buffer");
        const kind = { FLOAT: "f", UNSIGNED_BYTE: "b" }[type] ?? type;
        const what = `${size}${kind}${isPart ? "%" : ""}@${offset}/${stride}`;
        Object.assign(fieldIn(card.array, place), { buffer, stride, what });
      },
      vertexAttribDivisor(place: number, every: number) {
        fieldIn(card.array, place).each = every > 0;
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
        card.colours = [..."rgba"].filter((_, i) => all[i]).join("");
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
        const part = card.colours === "rgba" ? "" : ` only ${card.colours}`;
        const colours = what & 1 && card.colours ? ` colour ${card.paint}${part}` : "";
        // What may not write the depth does not clear it either.
        const deep = what & 2 && card.deep ? ` depth ${short(card.far)}` : "";
        card.lines.push(`clear${colours}${deep || (what & 2 ? " no depth" : "")}, ${card.view}`);
        [card.how, card.viewed] = ["", card.view];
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
export function canvasOn(card: Card, wide: number, high: number): HTMLCanvasElement {
  const canvas = {
    ...{ width: 0, height: 0, clientWidth: wide, clientHeight: high },
    getContext(kind: string, asked: object = {}) {
      card.asked = Object.entries(asked)
        .map((one) => one.join(" "))
        .join(", ");
      return kind === "webgl2" ? card.gl : null;
    },
  };
  card.canvas = canvas;
  return canvas as unknown as HTMLCanvasElement;
}
