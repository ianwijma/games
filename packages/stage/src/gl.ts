/** The few things that every drawing on the graphics card needs. */
export type Gl = WebGL2RenderingContext;

export function program(gl: Gl, vertex: string, fragment: string) {
  const handle = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("WebGL could not make a shader");
    gl.shaderSource(shader, source);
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
  return {
    use: () => gl.useProgram(handle),
    at(name: string) {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(handle, name));
      return known.get(name) ?? null;
    },
  };
}
export type Program = ReturnType<typeof program>;

/** Floats after each other in the buffer that is bound: how many for every place in the shader. */
export function fields(gl: Gl, sizes: readonly number[], first = 0, each = 0) {
  const stride = sizes.reduce((a, b) => a + b, 0) * 4;
  let offset = 0;
  for (const [i, size] of sizes.entries()) {
    gl.enableVertexAttribArray(first + i);
    gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(first + i, each);
    offset += size * 4;
  }
}

export interface Triangles {
  vertices: Float32Array;
  indices: Uint16Array;
}

const sum = (sizes: readonly number[]) => sizes.reduce((a, b) => a + b, 0);

/**
 * One shape in many places. `point`: how many numbers a point of the shape has for every place in the
 * shader, and `place`: the same for each of those that are drawn, right after them.
 */
export function many(
  gl: Gl,
  shape: Triangles,
  { point, place }: { point: readonly number[]; place: readonly number[] },
) {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, shape.vertices, gl.STATIC_DRAW);
  fields(gl, point);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shape.indices, gl.STATIC_DRAW);
  const places = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, places);
  fields(gl, place, point.length, 1);
  gl.bindVertexArray(null);
  const each = sum(place);
  let count = 0;
  return {
    set(data: Float32Array, n: number) {
      count = n;
      gl.bindBuffer(gl.ARRAY_BUFFER, places);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * each), gl.DYNAMIC_DRAW);
    },
    draw() {
      if (count === 0) return;
      gl.bindVertexArray(array);
      gl.drawElementsInstanced(gl.TRIANGLES, shape.indices.length, gl.UNSIGNED_SHORT, 0, count);
    },
  };
}

/** Binds a picture to a place that a shader can ask for. */
export const seat = (gl: Gl, unit: number, target: number, texture: WebGLTexture) => {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(target, texture);
};
