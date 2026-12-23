/** The few WebGL 2 calls the map drawer needs. */

export interface Program {
  handle: WebGLProgram;
  at: (name: string) => WebGLUniformLocation | null;
}

export function makeProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const handle = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("WebGL could not make a shader");
    gl.shaderSource(
      shader,
      `#version 300 es\nprecision highp float;\nprecision highp int;\n${source}`,
    );
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(`Shader: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.attachShader(handle, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`Program: ${gl.getProgramInfoLog(handle)}`);
  }
  const known = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    let u = known.get(name);
    if (u === undefined) {
      u = gl.getUniformLocation(handle, name);
      known.set(name, u);
    }
    return u;
  };
  return { handle, at };
}

/** One attribute: its place in the shader, how many numbers, and whether they are bytes. */
export interface Field {
  place: number;
  size: number;
  bytes?: boolean;
}

const strideOf = (fields: Field[]) =>
  fields.reduce((n, f) => n + (f.bytes ? f.size : f.size * 4), 0);

function describe(gl: WebGL2RenderingContext, fields: Field[], perInstance: boolean) {
  const stride = strideOf(fields);
  let offset = 0;
  for (const f of fields) {
    gl.enableVertexAttribArray(f.place);
    gl.vertexAttribPointer(
      f.place,
      f.size,
      f.bytes ? gl.UNSIGNED_BYTE : gl.FLOAT,
      false,
      stride,
      offset,
    );
    if (perInstance) gl.vertexAttribDivisor(f.place, 1);
    offset += f.bytes ? f.size : f.size * 4;
  }
}

/** A shape on the graphics card: either plain triangles, or one shape drawn many times. */
export interface Mesh {
  array: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
  /** Triangles: the number of points. Copies: the number of copies. */
  count: number;
}

export interface Shape {
  buffer: WebGLBuffer;
  fields: Field[];
  count: number;
}

export function makeShape(gl: WebGL2RenderingContext, data: Float32Array, fields: Field[]): Shape {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return { buffer, fields, count: data.byteLength / strideOf(fields) };
}

export function makeMesh(
  gl: WebGL2RenderingContext,
  data: ArrayBuffer | ArrayBufferView<ArrayBuffer>,
  fields: Field[],
  shape?: Shape,
): Mesh {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  if (shape) {
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer);
    describe(gl, shape.fields, false);
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  describe(gl, fields, shape !== undefined);
  gl.bindVertexArray(null);
  return { array, buffer, count: data.byteLength / strideOf(fields) };
}

export function dropMesh(gl: WebGL2RenderingContext, mesh: Mesh) {
  gl.deleteVertexArray(mesh.array);
  gl.deleteBuffer(mesh.buffer);
}

/** Collects numbers and bytes side by side, growing as needed. */
export class Packer {
  private buffer = new ArrayBuffer(1 << 14);
  private floats = new Float32Array(this.buffer);
  private bytes = new Uint8Array(this.buffer);
  private length = 0;
  /** Flat shapes are cut into triangles with no side longer than this, so they can follow hills. */
  constructor(readonly finest = Number.POSITIVE_INFINITY) {}
  private room(extra: number) {
    if (this.length + extra <= this.buffer.byteLength) return;
    const bigger = new ArrayBuffer(Math.max(this.buffer.byteLength * 2, this.length + extra));
    new Uint8Array(bigger).set(this.bytes.subarray(0, this.length));
    this.buffer = bigger;
    this.floats = new Float32Array(bigger);
    this.bytes = new Uint8Array(bigger);
  }
  f(...values: number[]) {
    this.room(values.length * 4);
    let at = this.length / 4;
    for (const v of values) this.floats[at++] = v;
    this.length += values.length * 4;
  }
  /** Always four at once, so the numbers after them stay aligned. */
  b(a: number, b: number, c: number, d: number) {
    this.room(4);
    this.bytes[this.length++] = a;
    this.bytes[this.length++] = b;
    this.bytes[this.length++] = c;
    this.bytes[this.length++] = d;
  }
  get size() {
    return this.length;
  }
  done(): Uint8Array<ArrayBuffer> {
    return new Uint8Array(this.buffer, 0, this.length);
  }
}
