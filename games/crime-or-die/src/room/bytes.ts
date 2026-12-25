/** Numbers in as few bytes as they need, and back. On the wire they are base64 text. */

export class Writer {
  private view = new DataView(new ArrayBuffer(4096));
  length = 0;

  private room(more: number): DataView {
    if (this.length + more > this.view.byteLength) {
      const bigger = new Uint8Array(this.view.byteLength * 2 + more);
      bigger.set(new Uint8Array(this.view.buffer, 0, this.length));
      this.view = new DataView(bigger.buffer);
    }
    return this.view;
  }
  u8(v: number) {
    this.room(1).setUint8(this.length, clamp(v, 0, 255));
    this.length += 1;
  }
  i8(v: number) {
    this.room(1).setInt8(this.length, clamp(v, -128, 127));
    this.length += 1;
  }
  u16(v: number) {
    this.room(2).setUint16(this.length, clamp(v, 0, 65535));
    this.length += 2;
  }
  i16(v: number) {
    this.room(2).setInt16(this.length, clamp(v, -32768, 32767));
    this.length += 2;
  }
  u32(v: number) {
    this.room(4).setUint32(this.length, clamp(v, 0, 0xffffffff));
    this.length += 4;
  }
  i32(v: number) {
    this.room(4).setInt32(this.length, clamp(v, -0x80000000, 0x7fffffff));
    this.length += 4;
  }
  /** A direction in radians, in 256 or 65,536 steps. */
  turn8(dir: number) {
    this.u8(Math.round((round(dir) / TAU) * 256) & 255);
  }
  turn16(dir: number) {
    this.u16(Math.round((round(dir) / TAU) * 65536) & 65535);
  }
  colour(c: readonly [number, number, number]) {
    for (const part of c) this.u8(part);
  }
  /** Plain letters and signs only, such as JSON. */
  string(text: string) {
    this.u16(text.length);
    for (let i = 0; i < text.length; i++) this.u8(text.charCodeAt(i));
  }
  /** Writes a number over an old one, for a count that is only known later. */
  patch16(at: number, v: number) {
    this.view.setUint16(at, clamp(v, 0, 65535));
  }
  /** Everything from here on is forgotten again. */
  back(to: number) {
    this.length = to;
  }
  text(): string {
    const bytes = new Uint8Array(this.view.buffer, 0, this.length);
    let out = "";
    // In parts: a call takes only so many arguments.
    for (let i = 0; i < bytes.length; i += 4096) {
      out += String.fromCharCode(...bytes.subarray(i, i + 4096));
    }
    return btoa(out);
  }
}

/** Reads what a `Writer` wrote. Past the end it throws, so a damaged message is dropped whole. */
export class Reader {
  private readonly view: DataView;
  at = 0;
  constructor(text: string) {
    const raw = atob(text);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    this.view = new DataView(bytes.buffer);
  }
  get left(): number {
    return this.view.byteLength - this.at;
  }
  private take(n: number): number {
    const { at } = this;
    this.at += n;
    return at;
  }
  u8 = () => this.view.getUint8(this.take(1));
  i8 = () => this.view.getInt8(this.take(1));
  u16 = () => this.view.getUint16(this.take(2));
  i16 = () => this.view.getInt16(this.take(2));
  u32 = () => this.view.getUint32(this.take(4));
  i32 = () => this.view.getInt32(this.take(4));
  turn8 = () => (this.u8() / 256) * TAU;
  turn16 = () => (this.u16() / 65536) * TAU;
  colour = (): [number, number, number] => [this.u8(), this.u8(), this.u8()];
  string = (): string => {
    let text = "";
    for (let left = this.u16(); left > 0; left--) text += String.fromCharCode(this.u8());
    return text;
  };
}

const TAU = Math.PI * 2;
const round = (dir: number) => dir - Math.floor(dir / TAU) * TAU;
const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : 0;
