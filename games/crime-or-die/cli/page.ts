/** The page the CLI drives: makes a city, takes pictures of it and glues them together. */
import { type Camera, CityView } from "../src/draw/index";
import { drawStopSigns, drawTransit } from "../src/draw/transit-map";
import { openLevel } from "../src/level/index";
import { type City, floorOf, makeCity, type Settings } from "../src/map/index";

export interface Picture {
  label: string;
  camera: Camera;
}

const canvas = document.querySelector("canvas") as HTMLCanvasElement;
const view = new CityView(canvas);
// Nobody waits for the next picture here: everything has to be in this one.
view.spare = Number.POSITIVE_INFINITY;

async function show(city: City, look: Settings, width: number, height: number): Promise<string> {
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  view.look = look;
  view.addCity(city);
  view.settle();
  await view.canDraw();
  return city.code;
}

const cod = {
  /** Makes the city of these settings and shows it. */
  load: (settings: Settings, width: number, height: number): Promise<string> =>
    show(makeCity(settings), settings, width, height),

  /** Shows the city of a level file, which comes in as base64. */
  async open(file: string, look: Settings, width: number, height: number): Promise<string> {
    const { city } = await openLevel(Uint8Array.from(atob(file), (c) => c.charCodeAt(0)));
    return show(city, look, width, height);
  },

  /** One picture as a data link, as sharp as the canvas is on a screen. */
  photo(camera: Camera): HTMLCanvasElement {
    if (camera.height > 0) view.camera = camera;
    else view.showAll();
    // The small things come in over a few frames; draw until they are all there and fully grown.
    let now = performance.now();
    for (let i = 0; i < 400; i++) {
      view.draw(now);
      if (view.stats.waiting === 0) break;
      now += 16;
    }
    // Then the traffic gets a few seconds to sort itself out.
    const { flow } = view;
    for (let k = 0; k < 60; k++) {
      now += 100;
      if (flow && view.camera.height < 1600) flow.advance(now / 1000, flow.view);
    }
    view.draw(now);
    const out = document.createElement("canvas");
    out.width = canvas.clientWidth;
    out.height = canvas.clientHeight;
    const c = out.getContext("2d") as CanvasRenderingContext2D;
    c.imageSmoothingEnabled = canvas.width > out.width;
    c.drawImage(canvas, 0, 0, out.width, out.height);
    const to = (x: number, y: number) => view.toScreen(x, y);
    const { height } = view.camera;
    if (view.look["show-transit"] === true) drawTransit(c, view.transit, to, height);
    const floor = floorOf(view.look);
    // Pictures of the street stay clean. Under the ground the signs belong to the picture.
    if (floor < 0) {
      drawStopSigns(c, view.transit, to, { height, wide: out.width, high: out.height, floor });
    }
    return out;
  },

  single: (camera: Camera): string => cod.photo(camera).toDataURL("image/png"),

  /** Pictures with their labels in rows. `rows` of several pictures each, or one long list. */
  sheet(
    title: string,
    pictures: (Picture & { image?: string })[],
    columns: number,
  ): Promise<string> {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const [gap, bar, top] = [12, 30, 52];
    const rows = Math.ceil(pictures.length / columns);
    const out = document.createElement("canvas");
    out.width = gap + columns * (w + gap);
    out.height = top + rows * (h + bar + gap);
    const c = out.getContext("2d") as CanvasRenderingContext2D;
    c.fillStyle = "#15101f";
    c.fillRect(0, 0, out.width, out.height);
    c.fillStyle = "#fff";
    c.font = "700 24px system-ui, sans-serif";
    c.fillText(title, gap, 34);
    c.font = "600 17px system-ui, sans-serif";
    const draw = async () => {
      for (const [i, p] of pictures.entries()) {
        const x = gap + (i % columns) * (w + gap);
        const y = top + Math.floor(i / columns) * (h + bar + gap);
        c.fillStyle = "#f0ad4a";
        c.fillText(p.label, x, y + 20, w);
        if (p.image) {
          const img = new Image();
          img.src = p.image;
          await img.decode();
          c.drawImage(img, x, y + bar, w, h);
        } else c.drawImage(cod.photo(p.camera), x, y + bar);
      }
      return out.toDataURL("image/png");
    };
    return draw();
  },
};

export type Cod = typeof cod;
(window as unknown as { cod: Cod }).cod = cod;
