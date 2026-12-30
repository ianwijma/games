// Opens a finished build of the site in a browser without a screen, goes through the trips of `trips.mjs` and takes their pictures.
// The browser draws with the processor (SwiftShader), never with a graphics card: see `BROWSER`.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium, devices } from "playwright";
import { relayOf } from "./relay.mjs";
import { CLOCK, serve } from "./serve.mjs";

/** Both sides have the same address, because the page shows it: in a link, and in a QR code. */
const HOST = "pictures.localhost";
export const BROWSER = [
  // Everything is drawn by the processor. On a virtual machine with a borrowed graphics card a browser can hang all of it.
  ...["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  // The page is painted in tiles of one size, each of them whole. Otherwise a tile that is left from a moment ago shows: the colours
  // of a slope are spread per tile, so they are one step off then.
  ...[
    "--disable-gpu-rasterization",
    "--disable-gpu-compositing",
    "--default-tile-width=512",
    "--default-tile-height=512",
  ],
  ...["--disable-partial-raster", "--disable-threaded-animation", "--disable-checker-imaging"],
  ...["--run-all-compositor-stages-before-draw", "--disable-image-animation-resync"],
  // A flat canvas always by the same hand: by itself the browser changes its mind about that halfway.
  "--disable-accelerated-2d-canvas",
  // Letters: no colours at their edges, and no rounding that follows from the settings of the machine.
  ...["--disable-lcd-text", "--font-render-hinting=none", "--force-color-profile=srgb"],
];

/** The two screens. A phone has a finger, and two pixels for one of the page. */
export const SCREENS = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  phone: {
    ...{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
    ...{ isMobile: true, hasTouch: true, userAgent: devices["Pixel 7"].userAgent },
  },
};

/** Milliseconds from one frame to the next, when nobody looks. The game never takes a bigger step than this. */
const FRAME = 100;

/** What a trip can do: look at a page, let time pass, tap, type and take a picture. */
export class Eye {
  constructor(page, screen, keep) {
    Object.assign(this, { page, screen, keep });
    this.isPhone = screen === "phone";
  }
  /** Opens a page of the site. Its first files come before anything else happens. */
  async go(path) {
    await this.page.goto(`http://${HOST}${path}`, { waitUntil: "load" });
    await this.rest();
  }
  /** Waits until the page and its workers have nothing left to do. No time passes. */
  async rest() {
    await this.page.evaluate(() => theClock.rest());
  }
  /** Lets time pass, `ms` milliseconds a frame. The game takes steps of its own in there. */
  async run(seconds, ms = FRAME) {
    const count = Math.round((seconds * 1000) / ms);
    await this.page.evaluate(([n, long]) => theClock.run(n, long), [count, ms]);
  }
  /** Lets time pass until this is on the screen, or until it is gone. */
  async until(selector, { gone = false, seconds = 20, ms = FRAME } = {}) {
    const there = await this.page.evaluate(
      ([css, wanted, n, long]) =>
        theClock.run(n, long, () => (document.querySelector(css) !== null) === wanted),
      [selector, !gone, Math.round((seconds * 1000) / ms), ms],
    );
    if (!there) {
      const how = gone ? "still" : "not";
      throw new Error(`After ${seconds} seconds this is ${how} on the page: ${selector}`);
    }
  }
  /** Taps with a finger on a phone, and clicks with the mouse on a big screen. `what`: a selector of Playwright. */
  async tap(what) {
    const one = this.page.locator(what).first();
    // No time passes meanwhile, so what is not there now will not come.
    const how = { timeout: 15_000 };
    await (this.isPhone ? one.tap(how) : one.click(how));
    await this.rest();
  }
  async type(what, text) {
    await this.page.locator(what).first().fill(text, { timeout: 10_000 });
    await this.rest();
  }
  async press(key) {
    await this.page.keyboard.press(key);
    await this.rest();
  }
  /** `over`: it is about what lies over the city, such as the phone. The city stays as it was in the picture before, which saves time. */
  async shoot(name, { over = false } = {}) {
    // Off the page. What lies under a pointer that does not move the browser works out when it likes, also after the tap of a finger.
    await this.page.mouse.move(-1, -1);
    await this.page.evaluate((what) => theClock.paint(50, what), over ? "rest" : "all");
    const image = await this.page.screenshot({ animations: "allow", caret: "hide" });
    await this.rest();
    this.keep(`${this.screen}/${name}.png`, image);
  }
}

/** The file with all CSS rules a page had at the end of its trip. */
export const RULES = "rules.json";
/** Runs in the page: every rule in the order the browser has them, which is what decides who wins. */
const rulesOf = () =>
  [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText));

/** One page of its own for a trip, that nothing was kept in before. Gives why it stopped halfway, if it did. */
async function take(browser, relay, { trip, screen }, keep) {
  const context = await browser.newContext({
    ...SCREENS[screen],
    ...{ locale: "en-US", timezoneId: "UTC", colorScheme: "dark", serviceWorkers: "block" },
  });
  const wrong = [];
  try {
    const page = await context.newPage();
    page.on("pageerror", (error) => wrong.push(String(error)));
    // In one script: the browser does not promise an order between two.
    await page.addInitScript({ content: `${CLOCK}\n${relay}` });
    const eye = new Eye(page, screen, keep);
    try {
      await trip.go(eye);
      keep(`${screen}/${trip.name}/${RULES}`, JSON.stringify(await page.evaluate(rulesOf)));
    } catch (error) {
      wrong.push(String(error).split("\n").slice(0, 3).join(" "));
      // Where it stood then. Not when the page itself is what went wrong.
      await eye.shoot(`${trip.name}/stopped-here`).catch(() => {});
    }
  } finally {
    await context.close();
  }
  return wrong;
}

/**
 * Takes all pictures of one build. `root`: the checkout it was built from. `atOnce`: how many trips go side by side. Gives how long
 * each took, and what went wrong.
 */
export async function shootAll({ root, out, trips, atOnce = 2, reverse = false, log = () => {} }) {
  const relay = await relayOf(root);
  const server = await serve(join(root, "apps/web/out"));
  const { port } = new URL(server.url);
  const rules = `MAP ${HOST}:80 127.0.0.1:${port}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`;
  const browser = await chromium.launch({ args: [...BROWSER, `--host-resolver-rules=${rules}`] });
  const keep = (name, what) => {
    const file = join(out, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, what);
  };
  const jobs = trips.flatMap((trip) =>
    (trip.screens ?? Object.keys(SCREENS)).map((screen) => ({ trip, screen })),
  );
  if (reverse) jobs.reverse();
  const done = [];
  try {
    const next = async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const begun = performance.now();
        const wrong = await take(browser, relay, job, keep);
        const seconds = (performance.now() - begun) / 1000;
        done.push({ name: `${job.screen}/${job.trip.name}`, seconds, wrong });
        log(`${job.screen}/${job.trip.name}: ${seconds.toFixed(1)} s ${wrong.join(" | ")}`);
      }
    };
    await Promise.all(Array.from({ length: atOnce }, next));
  } finally {
    await browser.close();
    server.close();
  }
  return done;
}
