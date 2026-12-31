/**
 * For tests: a flat canvas that draws nothing and writes down what it was told, one line for everything that you would see. For the
 * small and the big map. What draws the city itself has a card of its own: `testcard.ts`.
 *
 * What counts is how things are **at the moment that something is drawn**: its colour, and for a line how wide it is and how it ends.
 * So whoever says a colour twice changes nothing, and whoever draws two things the other way round does. A call that is not in here
 * stops the test: add it.
 */

const short = (v: number): string => String(Math.round(v * 100) / 100 + 0);
const list = (all: readonly number[]): string => all.map(short).join(",");

const PLAIN = {
  ...{ fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, lineJoin: "miter", lineCap: "butt" },
  ...{ font: "10px sans-serif", textAlign: "start", textBaseline: "alphabetic" },
  ...{ imageSmoothingEnabled: true, globalAlpha: 1 },
};

class Pen {
  /** Something is on it from before, so it shows when somebody forgets to begin a new one. */
  private path = ["(old)"];
  private dash = "";
  private readonly kept: (typeof PLAIN)[] = [];
  constructor(private readonly lines: string[]) {
    Object.assign(this, PLAIN);
  }
  /** How it is now, whatever was put on it from outside. */
  private get now(): typeof PLAIN {
    const own = this as unknown as Record<string, unknown>;
    return Object.fromEntries(Object.keys(PLAIN).map((k) => [k, own[k]])) as typeof PLAIN;
  }
  private says(...words: (string | number)[]) {
    const { globalAlpha: alpha } = this.now;
    this.lines.push([...words, ...(alpha === 1 ? [] : [`alpha ${short(alpha)}`])].join(" "));
  }

  save() {
    this.kept.push(this.now);
    this.lines.push("save");
  }
  restore() {
    Object.assign(this, this.kept.pop());
    this.lines.push("restore");
  }
  setTransform(...all: number[]) {
    this.lines.push(`from here ${list(all)}`);
  }
  translate(x: number, y: number) {
    this.lines.push(`moves ${list([x, y])}`);
  }
  rotate(by: number) {
    this.lines.push(`turns ${short(by)}`);
  }
  scale(x: number, y: number) {
    this.lines.push(`grows ${list([x, y])}`);
  }

  beginPath() {
    this.path = [];
  }
  moveTo(x: number, y: number) {
    this.path.push(`M${list([x, y])}`);
  }
  lineTo(x: number, y: number) {
    this.path.push(`L${list([x, y])}`);
  }
  arc(x: number, y: number, r: number, from: number, to: number) {
    // Seven is more than all the way round, however it is written.
    const all = Math.abs(to - from) >= Math.PI * 2;
    this.path.push(`O${list(all ? [x, y, r] : [x, y, r, from, to])}`);
  }
  roundRect(...box: number[]) {
    this.path.push(`R${list(box)}`);
  }
  closePath() {
    this.path.push("Z");
  }
  setLineDash(all: number[]) {
    this.dash = list(all);
  }
  fill() {
    this.says("fill", this.now.fillStyle, this.path.join(""));
  }
  stroke() {
    const { strokeStyle, lineWidth, lineJoin, lineCap } = this.now;
    const way = this.path.join("");
    // A canvas keeps these from the picture before. So only where somebody can see it: at a corner, and at an end.
    const join = /[ML][^ML]*L[^L]*[LZ]/.test(way) && lineJoin;
    const cap = way.includes("L") && !way.endsWith("Z") && lineCap;
    const dash = this.dash && `dash ${this.dash}`;
    const how = [short(lineWidth), join, cap, dash].filter(Boolean).join(" ");
    this.says("line", strokeStyle, how, way);
  }
  fillRect(...box: number[]) {
    this.says("box", this.now.fillStyle, list(box));
  }
  drawImage(_: unknown, ...box: number[]) {
    this.says("picture", list(box), this.now.imageSmoothingEnabled ? "soft" : "sharp");
  }

  private text(what: string, colour: string, text: string, x: number, y: number) {
    const { font, textAlign, textBaseline } = this.now;
    this.says(
      what,
      colour,
      `“${text}”`,
      list([x, y]),
      font.replace(/,.*/, ""),
      textAlign,
      textBaseline,
    );
  }
  fillText(text: string, x: number, y: number) {
    this.text("text", this.now.fillStyle, text, x, y);
  }
  strokeText(text: string, x: number, y: number) {
    const { lineWidth, lineJoin, strokeStyle } = this.now;
    this.text(`text ${short(lineWidth)} ${lineJoin}`, strokeStyle, text, x, y);
  }
  /** Every letter is half as wide as it is high. */
  measureText(text: string) {
    const [, size = "10"] = this.now.font.match(/([\d.]+)px/) ?? [];
    return { width: (text.length * Number(size)) / 2 };
  }
}

export class Paper {
  /** What stands on it, from the first to the last. */
  readonly lines: string[] = [];
  readonly pen = new Pen(this.lines) as unknown as CanvasRenderingContext2D;
  /** Gives what stands on it, and begins again. */
  read(): string[] {
    return this.lines.splice(0);
  }
}
