// Holds the pictures of two builds against each other, pixel by pixel. Of every picture that differs it makes one image with the base,
// the pull request and the difference next to each other.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { BROWSER } from "./shoot.mjs";

/** The names of all pictures in a folder, such as `phone/map/street`. */
export const picturesIn = (folder) =>
  existsSync(folder)
    ? readdirSync(folder, { recursive: true })
        .filter((f) => f.endsWith(".png"))
        .map((f) => f.slice(0, -".png".length).replaceAll("\\", "/"))
        .sort()
    : [];

/**
 * Whether the browser had the same CSS rules in the same order. That says more than the pictures: also what they do not show, such as a
 * phone on its side. But a rule can also change without anybody ever seeing it. Undefined: they are the same, or a side has none.
 */
export function compareRules(was, is) {
  if (!was || !is) return undefined;
  const at = was.findIndex((rule, k) => rule !== is[k]);
  if (at < 0 && was.length === is.length) return undefined;
  const k = at < 0 ? was.length : at;
  const short = (rule) =>
    rule === undefined ? "nothing" : rule.replace(/\s+/g, " ").slice(0, 160);
  return { at: k, count: [was.length, is.length], was: short(was[k]), is: short(is[k]) };
}

/**
 * All that is forgiven: so many pixels in one picture, each of them so many steps of the 255 off in red, green or blue.
 *
 * Where a see-through card lies over the city, the browser itself rounds a few pixels the other way now and then, with the very same
 * page. Of two builds of one commit at most 14 pixels were off, always by one step. The smallest real change so far, a button that is a
 * bit less round, was 2,058 pixels and up to 232 steps.
 */
const FORGIVEN = { pixels: 40, steps: 1 };
export const isRounding = ({ count, steps }) => count <= FORGIVEN.pixels && steps <= FORGIVEN.steps;

/**
 * How two pictures differ: how many pixels, by how many steps at most, and the box round them. Each picture has its `width`, its `height`
 * and in `data` four numbers for every pixel, row by row. Where only one of them has a pixel, that is as far apart as can be. `map` has
 * a new picture: in red what differs, and the rest in a very light grey, so you see where you are.
 *
 * It goes over to a page as text, so it uses nothing from outside.
 */
export function pixelsApart(was, is) {
  const [wide, high] = [Math.max(was.width, is.width), Math.max(was.height, is.height)];
  const map = new Uint8ClampedArray(wide * high * 4);
  let [count, steps] = [0, 0];
  const box = [wide, high, 0, 0];
  for (let y = 0; y < high; y++) {
    for (let x = 0; x < wide; x++) {
      const [inWas, inIs] = [was, is].map((p) => x < p.width && y < p.height);
      const [i, j] = [(y * was.width + x) * 4, (y * is.width + x) * 4];
      let far = inWas === inIs ? 0 : 255;
      for (let k = 0; inWas && inIs && k < 4; k++) {
        far = Math.max(far, Math.abs(was.data[i + k] - is.data[j + k]));
      }
      const grey = inWas ? 225 + (was.data[i] + was.data[i + 1] + was.data[i + 2]) / 26 : 255;
      map.set(far > 0 ? [230, 0, 60, 255] : [grey, grey, grey, 255], (y * wide + x) * 4);
      if (far === 0) continue;
      count++;
      steps = Math.max(steps, far);
      [box[0], box[1]] = [Math.min(box[0], x), Math.min(box[1], y)];
      [box[2], box[3]] = [Math.max(box[2], x), Math.max(box[3], y)];
    }
  }
  return { count, steps, of: wide * high, box, wide, high, map };
}

/** Runs in a page: two pictures in, how they differ out, with an image of it. */
async function look([base, head]) {
  const open = async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    return image;
  };
  const both = await Promise.all([open(base), open(head)]);
  const canvasOf = (w, h) => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [w, h];
    return canvas.getContext("2d", { willReadFrequently: true });
  };
  const pixels = both.map((image) => {
    const c = canvasOf(image.width, image.height);
    c.drawImage(image, 0, 0);
    return c.getImageData(0, 0, image.width, image.height);
  });
  const { map, wide, high, ...found } = globalThis.pixelsApart(...pixels);
  const [gap, top] = [16, 44];
  const c = canvasOf(wide * 3 + gap * 4, high + top + gap);
  c.fillStyle = "#fff";
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.fillStyle = "#111";
  c.font = "bold 24px sans-serif";
  ["Base", "Pull request", "Difference, in red"].forEach((title, k) => {
    c.fillText(title, gap + k * (wide + gap), 31);
  });
  both.forEach((image, k) => {
    c.drawImage(image, gap + k * (wide + gap), top);
  });
  c.putImageData(new ImageData(map, wide, high), gap + 2 * (wide + gap), top);
  return { ...found, image: c.canvas.toDataURL("image/png").split(",")[1] };
}

/**
 * `says`: same, differs, or missing on one side. Of a picture that differs also how many pixels, of how many, by how many steps, and the
 * box round them: left, top, right, bottom. `strays`: it is the same but for so many pixels that are forgiven.
 */
export async function compareAll({ base, head, out }) {
  const names = [...new Set([...picturesIn(base), ...picturesIn(head)])].sort();
  const verdicts = [];
  let browser;
  let page;
  for (const name of names) {
    const files = [base, head].map((folder) => join(folder, `${name}.png`));
    const [was, is] = files.map((file) => (existsSync(file) ? readFileSync(file) : undefined));
    if (!was || !is) {
      verdicts.push({ name, says: "missing", on: was ? "head" : "base" });
      continue;
    }
    // The same browser wrote both, so the same pixels are the same bytes.
    if (was.equals(is)) {
      verdicts.push({ name, says: "same" });
      continue;
    }
    browser ??= await chromium.launch({ args: BROWSER });
    if (!page) {
      page = await browser.newPage();
      await page.evaluate(`globalThis.pixelsApart = ${pixelsApart}`);
    }
    const { image, ...found } = await page.evaluate(
      look,
      [was, is].map((b) => b.toString("base64")),
    );
    if (isRounding(found)) {
      verdicts.push({ name, says: "same", ...(found.count > 0 && { strays: found.count }) });
      continue;
    }
    const file = join(out, `${name}.png`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(image, "base64"));
    verdicts.push({ name, says: "differs", ...found });
  }
  await browser?.close();
  return verdicts;
}
