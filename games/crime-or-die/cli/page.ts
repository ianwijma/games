/** The page the CLI drives: makes a city, takes pictures of it and glues them together. */
import { type Camera, CityView } from "../src/draw/index";
import { makeCity, type Settings, type Sky } from "../src/map/index";
import { makeSketchCity, type Place, type Sketch, type SketchOptions } from "../src/sketch/index";
import { landOf } from "../src/sketcher/earth";

export interface Picture {
  label: string;
  camera: Camera;
}

const canvas = document.querySelector("canvas") as HTMLCanvasElement;
const view = new CityView(canvas);

const cod = {
  /** Makes the city of these settings and shows it. */
  load(settings: Settings, width: number, height: number) {
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const city = makeCity(settings);
    view.look = settings;
    view.addCity(city);
    view.settle();
    return city.code;
  },

  /** Heights and weather come as pictures and numbers that only a browser reads easily. */
  land: (place: Place) => landOf(place, new AbortController().signal),

  /** The same for a map made from a drawing or a real place. */
  loadSketch(
    sketch: Sketch,
    settings: Settings,
    options: SketchOptions,
    width: number,
    height: number,
    sky: Sky | "local" = "clear",
  ) {
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    view.weather = { sky, much: sky === "clear" ? 0 : 1 };
    const { city } = makeSketchCity(sketch, settings, options);
    view.look = settings;
    view.addCity(city);
    view.settle();
    return city.code;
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
    view.draw(now + 5000);
    const out = document.createElement("canvas");
    out.width = canvas.clientWidth;
    out.height = canvas.clientHeight;
    const c = out.getContext("2d") as CanvasRenderingContext2D;
    c.imageSmoothingEnabled = canvas.width > out.width;
    c.drawImage(canvas, 0, 0, out.width, out.height);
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
