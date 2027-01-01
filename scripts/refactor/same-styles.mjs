// Whether every element of the two pages of Crime or Die still looks the same to the browser: the page of the map maker, and a room. For part
// Q6 of the refactor, that gives the map maker a folder and a style sheet of its own.
//
//   node scripts/refactor/same-styles.mjs --build --base <folder> --out <folder> [names]
//
//   --base   Another checkout, with its own install: how it was. `git worktree add --detach <folder> origin/develop`, and `npm ci` in there
//   --build  Builds the site on both sides first, as a preview. Without it both have to have a build, made like the step `Build both sides`
//            in .github/workflows/crime-or-die-pictures.yml
//   --out    Where what was found goes, for each side: a file for every stop. Half a GB: throw it away after
//   names    Only walks that begin with one of these
//
// It goes through both builds with the browser and the clock of `scenes/pictures/`: see the README there. At every stop it takes each element
// on the page, in its order, with its words and attributes, all of its computed style, and that of what stands before and after it. It does so
//
// - at four widths, because the sheets change at 1330, 1000 and 560 pixels. A phone has only its own
// - once more with everything lit up: as if the mouse, a finger and the keyboard were on every element at the same time
// - lit up like that and with a controller, which has a sheet of its own in a room
// - once more for who asks their device for less movement
//
// What it cannot ask the browser for is the inside of a `<progress>`. So it sees a rule that is gone, and one that wins where it did not. It does not see what is drawn on a canvas, which the pictures do, nor
// an element that no stop has on the screen: `STOPS` at the end says what those are, and the last lines of the output which classes of the
// sheets were never there.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const ROOT = resolve(import.meta.dirname, "../..");
const GAME = join(ROOT, "games/crime-or-die");
const { shootAll } = await import(pathToFileURL(join(GAME, "src/scenes/pictures/shoot.mjs")).href);
const { playTheGames, TRIPS } = await import(
  pathToFileURL(join(GAME, "src/scenes/pictures/trips.mjs")).href
);
const { values, positionals: names } = parseArgs({
  allowPositionals: true,
  options: {
    ...{ base: { type: "string" }, out: { type: "string" } },
    build: { type: "boolean", default: false },
  },
});
if (!values.base || !values.out) throw new Error("Say --base <a built checkout> --out <folder>");

const WIDTHS = [1400, 1280, 900, 500];

/** Runs in the page. Every element with what the browser makes of it, each look only once. */
const looks = ({ lit = false, pad = false } = {}) => {
  const STATES = /:(hover|active|focus-visible|focus)(?![\w-])/g;
  // The sheet of a controller goes by this alone: see `uses` in `designer/pads.ts`.
  const page = document.documentElement;
  const had = page.hasAttribute("data-pad");
  if (pad) page.toggleAttribute("data-pad", true);
  const changed = [];
  const visit = (rules) => {
    for (const rule of rules) {
      if (rule.cssRules) visit(rule.cssRules);
      if (!rule.selectorText || !STATES.test(rule.selectorText)) continue;
      STATES.lastIndex = 0;
      changed.push([rule, rule.selectorText]);
      // As strong as what it stands for.
      rule.selectorText = rule.selectorText.replace(STATES, ":not(.nobody)");
    }
  };
  if (lit) for (const sheet of document.styleSheets) visit(sheet.cssRules);
  // At the end of whatever moves, or how far it is depends on when this looks.
  for (const one of document.getAnimations()) {
    try {
      one.finish();
    } catch {
      one.cancel();
    }
  }
  const plain = document.createElement("div");
  document.body.append(plain);
  // What an element without a look of its own has is left out, or a stop takes megabytes.
  const own = getComputedStyle(plain);
  const usual = Object.fromEntries(Array.from(own, (name) => [name, own.getPropertyValue(name)]));
  const known = new Map();
  const styleOf = (el, part) => {
    const style = getComputedStyle(el, part);
    if (part && style.content === "none") return -1;
    let text = "";
    for (const name of style) {
      const value = style.getPropertyValue(name);
      if (value !== usual[name]) text += `${name}: ${value}; `;
    }
    if (!known.has(text)) known.set(text, known.size);
    return known.get(text);
  };
  const all = [];
  const says = [];
  const walk = (el, deep) => {
    if (el === plain || /^(SCRIPT|STYLE|LINK|NOSCRIPT)$/.test(el.tagName)) return;
    const name = `${" ".repeat(deep)}${el.tagName.toLowerCase()}${[...el.classList].map((c) => `.${c}`).join("")}`;
    const behind = el.matches("dialog, [popover]") ? styleOf(el, "::backdrop") : -1;
    all.push([name, styleOf(el), styleOf(el, "::before"), styleOf(el, "::after"), behind]);
    // And what it says. React makes up an id for who asks, and that follows from where in the page it was asked.
    const words = [...el.childNodes].map((one) => (one.nodeType === 3 ? one.data : "|")).join("");
    // With how many pixels a canvas was drawn follows its size a picture later. How big it is, is in its style.
    const drawn = (one) => el.tagName === "CANVAS" && /^(width|height)$/.test(one.name);
    const about = [...el.attributes]
      .filter((one) => !drawn(one))
      .map((one) => `${one.name}=${one.value}`)
      .sort();
    const field = "value" in el ? `${el.value} ${el.checked ?? ""}` : "";
    // Where the camera is and how much was drawn are of this very moment, and that follows from when the window got another size.
    const live = el.matches("#cod-spot, .cod-facts dd");
    const own = live ? ["a number", ...about] : [words, field, ...about];
    says.push(own.join(" ").replace(/_r_\w+_|«\w+»/g, "an id"));
    // A list of hundreds of the same buttons is about its first ones.
    const many = el.children.length > 60 ? [...el.children].slice(0, 12) : el.children;
    for (const child of many) walk(child, deep + 1);
  };
  walk(document.body, 0);
  plain.remove();
  for (const [rule, text] of changed) rule.selectorText = text;
  page.toggleAttribute("data-pad", had);
  return { all, says, known: [...known.keys()] };
};
/** Which sheets the page has, and how much is in them. */
const sheets = () =>
  [...document.styleSheets].map((sheet) => {
    const text = [...sheet.cssRules].map((rule) => rule.cssText).join("\n");
    return { rules: sheet.cssRules.length, bytes: text.length, text };
  });

/** One stop of a walk. */
async function sees(eye, name, { hurry = false } = {}) {
  // `hurry`: a worker is busy, and answers in real time. So one look, and no time passes.
  const widths = eye.isPhone || hurry ? [null] : WIDTHS;
  const size = eye.page.viewportSize();
  // Off the page, or something else lights up below it at every width.
  if (!eye.isPhone) await eye.page.mouse.move(-1, -1);
  for (const width of widths) {
    if (width) {
      await eye.page.setViewportSize({ width, height: size.height });
      // A table in the casino takes its new size with the next pictures.
      await eye.run(0.3);
    }
    // What lights up is in no rule for a width of its own.
    for (const lit of width === null || width === size.width ? [false, true] : [false]) {
      const found = await eye.page.evaluate(looks, { lit });
      const file = `${eye.screen}/${name}${width ? ` ${width} wide` : ""}${lit ? ", lit" : ""}.json`;
      eye.keep(file, JSON.stringify(found));
    }
  }
  // And for who asks their device for less movement.
  if (!hurry) {
    // And with a controller: then every button that somebody is at has a ring.
    const pad = await eye.page.evaluate(looks, { lit: true, pad: true });
    eye.keep(`${eye.screen}/${name}, lit, with a controller.json`, JSON.stringify(pad));
    await eye.page.emulateMedia({ reducedMotion: "reduce" });
    const still = await eye.page.evaluate(looks, {});
    eye.keep(`${eye.screen}/${name}, still.json`, JSON.stringify(still));
    await eye.page.emulateMedia({ reducedMotion: null });
  }
  if (!eye.isPhone) await eye.page.setViewportSize(size);
  await eye.rest();
  // Nothing of what was finished above is left halfway.
  await eye.run(0.3);
}

// --- The walks ---

const SMALL = {
  ...{
    "island-count": 1,
    "islet-count": 0,
    "hub-size": 2.5,
    seed: "h",
    "downtown-place": "centre",
  },
  ...{ "day-length": 0, "time-of-day": 14, weather: "clear" },
};
const linkOf = (more) => `/crime-or-die/map/?${new URLSearchParams({ ...SMALL, ...more })}`;
const made = (eye) => eye.until(".cod-status progress", { gone: true, seconds: 60 });
const button = (name) => `button:text-is('${name}')`;
/** On a phone a panel opens with a button of its own. On a big screen it is always there. */
async function panel(eye, which) {
  if (!eye.isPhone) return;
  const open = { map: "[aria-label='Map settings']", look: "[aria-label='Look settings']" }[which];
  await eye.tap(open ?? ".cod-middle");
  await eye.run(0.5);
}
/** Opens every group of settings in this panel that is still shut, or shuts all of them: there are hundreds of settings in there. */
async function unfold(eye, where, open = true) {
  await eye.page.evaluate(
    ([css, is]) => {
      for (const el of document.querySelectorAll(`${css} h3 button[aria-expanded=${is}]`))
        el.click();
    },
    [where, String(!open)],
  );
  await eye.run(0.6);
}
async function phone(eye) {
  await (eye.isPhone ? eye.tap(".cod-clock") : eye.press("Tab"));
  await eye.until(".cod-apps");
  await eye.run(0.5);
}
/** Every app that is on the phone, one after the other. What only does something, and opens nothing, is left alone. */
async function everyApp(eye, name) {
  await phone(eye);
  await sees(eye, `${name}, phone`);
  const all = await eye.page.evaluate(() =>
    [...document.querySelectorAll(".cod-apps button")].map(
      (b) => b.getAttribute("aria-label") ?? b.textContent,
    ),
  );
  for (const app of all) {
    if (/to the map|leave|call/i.test(app)) continue;
    const index = all.indexOf(app);
    await eye.tap(`.cod-apps button >> nth=${index}`);
    await eye.run(1);
    await sees(eye, `${name}, app ${app}`);
    if (app.startsWith("Transit")) {
      // The farthest down the list, so there is a ride in the trip.
      await eye.page.evaluate(() =>
        [...document.querySelectorAll(".cod-places button")].at(-1)?.click(),
      );
      await eye.run(1.5);
      if ((await eye.page.locator(".cod-legs").count()) === 0) {
        await phone(eye);
        await eye.tap(`.cod-apps button >> nth=${index}`);
        await eye.run(1);
      }
      await sees(eye, `${name}, app ${app} on a trip`);
    }
    if (app.startsWith("Settings")) {
      const inside = await eye.page.locator(".cod-phone-body button, .cod-app button").count();
      if (inside > 0) await sees(eye, `${name}, app ${app} inside`);
    }
    if ((await eye.page.locator(".cod-phone-bar button").count()) === 0) await phone(eye);
    else await eye.tap(".cod-phone-bar button >> nth=0");
    await eye.run(0.4);
    if ((await eye.page.locator(".cod-apps").count()) === 0) await phone(eye);
  }
  await eye.tap(".cod-phone-x");
  await eye.run(0.5);
}

/** The stops that a tap can get at, not below a button or a board, as pixels in the page. Runs in there. */
const stopsOnScreen = (kind) => {
  const { cityView: v } = window;
  const { left, top, width, height } = v.canvas.getBoundingClientRect();
  // A tram that stands there goes before its stop. Until the next picture there are none.
  v.look = { ...v.look, "show-cars": false };
  return v.transit
    .flatMap((t) => t.stops.filter((s) => !kind || s.system === kind))
    .map((s) => v.toScreen(s.x, s.y))
    .filter(([x, y]) => x > 20 && x < width - 20 && y > 20 && y < height - 20)
    .map(([x, y]) => [left + x, top + y])
    .filter((at) => document.elementFromPoint(...at) === v.canvas);
};
/** Somewhere on the map where a tap finds this. Gives the pixels, in the page. */
const FIND = {
  stop: `(${stopsOnScreen})()[0]`,
  // With a metro there are exits in the trip.
  first: `(${stopsOnScreen})("metro")[0]`,
  last: `(${stopsOnScreen})("metro").at(-1)`,
  ride: () => {
    const { cityView: v } = window;
    const { left, top, width, height } = v.canvas.getBoundingClientRect();
    for (let y = 100; y < height - 160; y += 9)
      for (let x = 60; x < width - 140; x += 9)
        if (v.rideUnder(x, y, 9) && document.elementFromPoint(left + x, top + y) === v.canvas)
          return [left + x, top + y];
    return null;
  },
};
async function tapAt(eye, find) {
  for (let tries = 0; tries < 40; tries++) {
    const at = await eye.page.evaluate(find);
    if (at) {
      if (eye.isPhone) await eye.page.touchscreen.tap(...at);
      else await eye.page.mouse.click(...at);
      await eye.rest();
      return;
    }
    await eye.run(1);
  }
  throw new Error("There is nothing of that to tap on");
}

async function theMapMaker(eye) {
  await eye.page.goto(`http://pictures.localhost${linkOf({ "map-code": "AAAAAA" })}`, {
    waitUntil: "load",
  });
  // Before the worker has said anything. There is no score yet either.
  const score = () => document.querySelector(".cod-right .cod-group h3 button").click();
  await eye.page.evaluate(score);
  await sees(eye, "maker, it is being made", { hurry: true });
  await eye.page.evaluate(score);
  await eye.rest();
  await made(eye);
  await eye.run(1);
  await sees(eye, "maker, another map than it was");
  await eye.tap(`.cod-message ${button("OK")}`);
  await panel(eye, "map");
  await unfold(eye, ".cod-left");
  await eye.tap(".cod-lock");
  await eye.type(".cod-left .cod-box input[type=text]", "3");
  await eye.press("Enter");
  await eye.run(0.5);
  await sees(eye, "maker, all map settings");
  await unfold(eye, ".cod-left", false);
  await panel(eye, "map");
  await panel(eye, "look");
  await unfold(eye, ".cod-right");
  await eye.run(1);
  await eye.page.evaluate(() => {
    for (const el of document.querySelectorAll(".cod-checks > li > button")) {
      el.click();
      return;
    }
  });
  await eye.run(0.3);
  await sees(eye, "maker, all look settings");
  if (await eye.page.locator(".cod-why .cod-block").count()) {
    await eye.tap(".cod-why .cod-block");
    await eye.run(0.5);
    await sees(eye, "maker, the spots of the score");
    await eye.tap("[aria-label='Stop looking at spots']");
  } else await panel(eye, "look");
  await unfold(eye, ".cod-right", false);
  await panel(eye, "file");
  await eye.tap(button("QR code"));
  await eye.tap("[aria-label='Preset options']");
  await eye.run(0.5);
  await sees(eye, "maker, the menu of presets");
  await eye.tap("button:has-text('Save…')");
  await eye.type(".cod-popup input", "Dusk City");
  await eye.run(0.3);
  await sees(eye, "maker, a name that is taken");
  await eye.type(".cod-popup input", "Mine");
  await eye.tap(`.cod-popup ${button("Save")}`);
  await eye.run(0.3);
  await sees(eye, "maker, a word about what was done");
  await eye.tap("[aria-label='Preset options']");
  await eye.tap("button:has-text('Delete…')");
  await eye.run(0.3);
  await sees(eye, "maker, are they sure");
  await eye.tap(`.cod-popup ${button("Cancel")}`);
  await eye.tap("button:text-is('Share or save ▾')");
  await eye.run(0.3);
  await sees(eye, "maker, the menu to share");
  await eye.press("Escape");
  await eye.tap(button("QR code"));
  // A level: the file that `levelFor` made.
  await eye.page.setInputFiles(".cod-file > input[type=file]", eye.level);
  await eye.rest();
  await made(eye);
  await eye.run(1);
  await sees(eye, "maker, a level");
  if (eye.isPhone && (await eye.page.locator(".cod-file[data-open]").count()))
    await panel(eye, "file");
  // On a phone a message lies over the buttons, and it stays for seven seconds.
  await eye.until(".cod-message", { gone: true });
  await eye.page.evaluate(() =>
    Object.assign(window.cityView.camera, { x: 0, y: 0, height: 2600 }),
  );
  await eye.tap(`.cod-zoom ${button("Trip")}`);
  await eye.run(0.5);
  await sees(eye, "maker, a trip to plan");
  for (const end of ["first", "last"]) {
    await tapAt(eye, FIND[end]);
    await eye.run(0.3);
  }
  await eye.until(".cod-legs");
  await eye.run(1.5);
  await sees(eye, "maker, a trip");
  await eye.tap("[aria-label='Close the trip planner']");
  await eye.page.evaluate(() => Object.assign(window.cityView.camera, { x: 0, y: 0, height: 700 }));
  await eye.run(1);
  await tapAt(eye, FIND.stop);
  await eye.run(1);
  await sees(eye, "maker, the board of a stop");
  await eye.tap(".cod-board header button");
  await tapAt(eye, FIND.ride);
  await eye.run(0.5);
  await sees(eye, "maker, along with a ride");
  await eye.tap("[aria-label='Stop following']");
  await eye.tap(`.cod-zoom ${button("Metro")}`);
  await eye.run(1);
  await sees(eye, "maker, below the ground");
  await eye.tap(`.cod-zoom ${button("Metro")}`);
  // On a big screen that is not high the lift lies over these two.
  const press = (name) =>
    eye.page.evaluate((wanted) => {
      for (const el of document.querySelectorAll(".cod-zoom button"))
        if (el.textContent === wanted) el.click();
    }, name);
  await press("Buildings");
  await eye.run(1);
  await sees(eye, "maker, a building");
  await press("Play");
  await eye.until(".cod-hud");
  await eye.run(1);
  await sees(eye, "maker, play");
  await everyApp(eye, "maker");
  await goesDown(eye, "maker", "cityView");
}

/**
 * Somebody goes down. Alone nobody can help them up, so they are on their way to the hospital at once: it gets black, in a room with the bill, and
 * then they lie in a bed and go outside. Time goes on while this looks, so how long a stop takes is why each waits for its own element. `where`:
 * what of this page knows who plays. That of a friend who helps, and of the police, is in `same-sheets.mjs`.
 */
async function goesDown(eye, name, where) {
  const me = (does) =>
    eye.page.evaluate(
      ([from, what]) => {
        const world = window[from].world ?? window[from].play;
        if (what === "hurt") world.hurt(500, "fall");
        // The clock of the ambulance stands still while somebody looks, or a look at four widths takes longer than the way there.
        else if (what === "waits") world.vitals.step = () => false;
        else {
          delete world.vitals.step;
          world.vitals.left = what;
        }
      },
      [where, does],
    );
  await me("waits");
  await me("hurt");
  await eye.until(".cod-down");
  await eye.run(1);
  await sees(eye, `${name}, on the way to the hospital`);
  await me(3);
  await me("waits");
  await eye.until(".cod-eyes[data-shut]");
  // The owner's device writes the bill. On the page of the map maker there is none, so there it is only black.
  const isRoom = where === "codRoom";
  if (isRoom) await eye.until(".cod-bill");
  await eye.run(1);
  await sees(eye, `${name}, it is black${isRoom ? ", with the bill" : ""}`);
  await me(0.1);
  await eye.until(".cod-bed");
  await eye.run(3);
  await sees(eye, `${name}, in a bed`);
  await eye.tap(".cod-bed [data-first]");
  await eye.until(".cod-bed", { gone: true });
  await eye.run(1);
}

async function theRoom(eye) {
  await eye.go("/crime-or-die/");
  await eye.type("#games-name", "Robin");
  await eye.tap(button("Create a room"));
  await eye.until(".cod-lobby-map");
  await eye.page.getByLabel("Made from").selectOption("Old town");
  await eye.until(".cod-lobby-map figcaption", { gone: true });
  await eye.run(1);
  await sees(eye, "room, lobby");
  eye.keep(`${eye.screen}/sheets, room.json`, JSON.stringify(await eye.page.evaluate(sheets)));
  await eye.tap(button("Change the map"));
  await eye.until(".cod-lobby-maker .cod-status");
  await sees(eye, "room, the map maker makes it");
  await made(eye);
  await eye.run(1);
  await sees(eye, "room, the map maker");
  await panel(eye, "map");
  await unfold(eye, ".cod-left");
  await sees(eye, "room, the map maker, all map settings");
  await unfold(eye, ".cod-left", false);
  await panel(eye, "map");
  await panel(eye, "look");
  await unfold(eye, ".cod-right");
  await sees(eye, "room, the map maker, all look settings");
  await unfold(eye, ".cod-right", false);
  await panel(eye, "look");
  await panel(eye, "file");
  await eye.type(".cod-file > .cod-field input", "k");
  await eye.tap("[aria-label='Preset options']");
  await eye.run(0.3);
  await sees(eye, "room, the map maker, a change and a menu");
  await eye.press("Escape");
  if ((await eye.page.locator(".cod-lobby-maker").count()) === 0)
    throw new Error("Escape closed the whole map maker");
  await panel(eye, "file");
  await eye.tap(`${eye.isPhone ? ".cod-bottom" : ".cod-file"} button:has-text('Regenerate')`);
  await made(eye);
  await eye.tap(`${eye.isPhone ? ".cod-bottom" : ".cod-file"} ${button("Use this map")}`);
  await eye.until(".cod-lobby-maker", { gone: true });
  await eye.until(".cod-lobby-map figcaption", { gone: true, seconds: 60 });
  // The sheet of the map maker stays on the page from here on.
  await sees(eye, "room, lobby again");
  await eye.tap(".cod-lobby-modes label:has-text('Quota')");
  await eye.run(1);
  await theRound(eye);
}
/** The same round, for somebody who never opened the map maker. */
async function aPlayer(eye) {
  await eye.go("/crime-or-die/");
  await eye.type("#games-name", "Robin");
  await eye.tap(button("Create a room"));
  await eye.until(".cod-lobby-map");
  await eye.page.getByLabel("Made from").selectOption("Old town");
  await eye.until(".cod-lobby-map figcaption", { gone: true });
  await eye.tap(".cod-lobby-modes label:has-text('Quota')");
  await eye.run(1);
  await theRound(eye);
}
async function theRound(eye) {
  await eye.tap(".sticky-bar button:text('Start')");
  await eye.until(".cod-room-wait");
  await sees(eye, "round, the city is made");
  await eye.until(".cod-morning");
  await eye.run(1);
  await sees(eye, "round, morning");
  await eye.tap(".cod-home");
  await eye.until(".cod-play");
  await eye.run(2);
  await sees(eye, "round, home");
  await everyApp(eye, "round");
  await phone(eye);
  await eye.tap(".cod-apps button:has-text('Cheats')");
  await eye.run(0.5);
  await eye.tap(button("Every weapon"));
  await eye.tap(button("One more heat"));
  await eye.tap(button("Teleport"));
  await eye.until("input[aria-label='Search a place']");
  await eye.tap(".cod-places button >> nth=0");
  await eye.run(1);
  await sees(eye, "round, on the street");
  await goesDown(eye, "round", "codRoom");
  // To somebody who has a job for them: in the list of places that is a name, and behind it what it is. In a test version one can do it alone.
  await phone(eye);
  await eye.tap(".cod-apps button:has-text('Cheats')");
  await eye.tap(button("Teleport"));
  await eye.until("input[aria-label='Search a place']");
  await eye.tap(".cod-places button:has(b:text-matches('^[^:]+: '))");
  await eye.run(1);
  await eye.page.evaluate(() => {
    const { world } = window.codRoom;
    const who = world.offers();
    if (who === null) throw new Error("Nobody has a job here");
    world.talk(who.id ?? who);
  });
  await eye.until("button[data-quiet]");
  await sees(eye, "round, somebody has a job for them");
  await eye.tap(button("Alone, as a test"));
  await eye.until(".cod-job", { seconds: 10 });
  await eye.run(1);
  await sees(eye, "round, a job goes on");
  await phone(eye);
  await eye.tap(".cod-apps button:has-text('Odd Jobs')");
  await eye.run(1);
  await sees(eye, "round, a job goes on, and its app");
  await eye.tap(".cod-phone-x");
  await aNight(eye);
  await phone(eye);
  await eye.tap(".cod-apps button:has-text('Cheats')");
  await eye.tap(button("15 seconds left"));
  await eye.tap(".cod-phone-x");
  await eye.until(".cod-night[data-over]", { seconds: 30 });
  await eye.run(3);
  await sees(eye, "round, it is over");
}

/** Puts who plays on the spot in the safehouse where the next day begins. Runs in the page: the game itself says where that is. */
const standsOnNextDay = () => {
  const { world } = window.codRoom;
  const { hero } = world;
  const [x0, y0] = [hero.x, hero.y];
  for (let dx = -40; dx <= 40; dx += 0.5)
    for (let dy = -40; dy <= 40; dy += 0.5) {
      Object.assign(hero, { x: x0 + dx, y: y0 + dy, v: 0 });
      if (world.waitsAtGo()) return;
    }
  throw new Error("There is nowhere to begin the next day");
};
/**
 * The end of a day for who plays alone: the quota is there, and the phone says so. The app about the day, the night in the safehouse, and the
 * report. Then the next day begins, with a vote of its own. What needs a friend, such as who still has to come, is in `same-sheets.mjs`.
 */
async function aNight(eye) {
  await phone(eye);
  await eye.tap(".cod-apps button:has-text('Cheats')");
  await eye.tap(button("Bank $5,000"));
  await eye.tap(".cod-phone-x");
  // That of the day, and not that of a job.
  await eye.until(".cod-buzzes > p[role='status']", { seconds: 10 });
  await eye.run(1);
  await sees(eye, "round, the quota is there");
  await phone(eye);
  await eye.tap(".cod-apps button:has-text('Today')");
  await eye.run(1);
  await sees(eye, "round, the quota is there, and its app");
  await eye.tap(".cod-today button");
  await eye.until("section[aria-label='The next day']", { seconds: 10 });
  if ((await eye.page.locator(".cod-phone-x").count()) > 0) await eye.tap(".cod-phone-x");
  await eye.run(1);
  await sees(eye, "round, the night");
  await eye.page.evaluate(() => window.codRoom.world.report());
  await eye.until(".cod-night");
  await eye.run(1);
  await sees(eye, "round, the report of the day");
  await eye.tap(`.cod-night ${button("Back")}`);
  await eye.until(".cod-night", { gone: true });
  await eye.page.evaluate(standsOnNextDay);
  await eye.until(".cod-morning", { seconds: 20 });
  await eye.run(1);
  await sees(eye, "round, the second morning");
  await eye.tap(".cod-home");
  await eye.until(".cod-play");
  await eye.run(2);
}

/**
 * What who works in a casino makes of somebody only comes up for who cheats, and that takes minutes. So here the game is told that it is so,
 * and draws it by itself: on their feet and at a table, because there it hangs at the top.
 */
const STARES = {
  "a card, and they stare": { watched: { nerves: 2, blind: false, card: 38, told: false } },
  "no card now": { watched: { nerves: 0, blind: false, card: -1, told: false } },
  "nobody looks": { watched: { nerves: 1, blind: true, card: null, told: false } },
  "thrown out": { watched: null, evicted: true },
};
async function whoStares(eye, name) {
  const sits = (await eye.page.locator(".cod-casino").count()) > 0;
  for (const [what, is] of Object.entries(STARES)) {
    // Whoever sits at a table sees no card of the dealer.
    if (sits && what === "no card now") continue;
    await eye.page.evaluate((says) => {
      for (const [one, value] of Object.entries(says))
        Object.defineProperty(window.cityView.play, one, { configurable: true, get: () => value });
    }, is);
    await eye.until(".cod-watched");
    await eye.run(0.5);
    await sees(eye, `${name}, ${what}`);
    await eye.page.evaluate((says) => {
      for (const one of says) delete window.cityView.play[one];
    }, Object.keys(is));
    await eye.run(0.5);
  }
}
/** Where the games are played: in the hall, and at the table with the wheel. */
const STARED_AT = ["city/casino", "city/casino-roulette"];

/** A controller that is not there. The game reads it as any other. `down`: what is pressed on it, by number. Null: it is pulled out. */
const controller = (down) => {
  const buttons = Array.from({ length: 17 }, (_, n) => ({
    pressed: n === down,
    value: n === down ? 1 : 0,
  }));
  const pad = { id: "Xbox", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0] };
  const all = down === null ? [] : [{ ...pad, buttons }];
  Object.defineProperty(navigator, "getGamepads", { value: () => all, configurable: true });
  window.dispatchEvent(new Event("gamepadconnected"));
};
/** Down on its cross: that walks over the buttons of a screen. Only for this look, because a tap or a key puts it aside. */
async function seesWithOne(eye, name) {
  for (const down of [13, -1]) {
    await eye.page.evaluate(controller, down);
    await eye.run(0.2, 20);
  }
  if (!(await eye.page.locator("html[data-pad]").count())) throw new Error("No controller is on");
  await sees(eye, `table, ${name}, a controller`);
  await eye.page.evaluate(controller, null);
  await eye.run(0.2, 20);
}
/** With a controller in a room: two apps, and the games of the casino and the arcade. The page of the map maker has no sheet for one. */
async function atATable(eye) {
  await eye.go("/crime-or-die/");
  await eye.type("#games-name", "Robin");
  await eye.tap(button("Create a room"));
  await eye.until(".cod-lobby-map");
  await eye.tap(".cod-lobby-modes label:has-text('Quota')");
  await eye.run(1);
  await eye.tap(".sticky-bar button:text('Start')");
  await eye.until(".cod-morning", { seconds: 60 });
  await eye.run(1);
  await eye.tap(".cod-home");
  await eye.until(".cod-play");
  await eye.run(1);
  await phone(eye);
  for (const app of ["Radio", "Settings"]) {
    await eye.tap(`.cod-apps button:has-text('${app}')`);
    await eye.run(0.5);
    await seesWithOne(eye, app);
    await eye.tap(".cod-phone-bar button >> nth=0");
    await eye.run(0.5);
  }
  await eye.tap(".cod-phone-x");
  // The trip of the pictures asks the page of the map maker who plays. A room has that somewhere else.
  await eye.page.evaluate(() => {
    window.cityView = {
      get play() {
        return window.codRoom.world;
      },
    };
  });
  eye.shoot = async (name) => {
    await seesWithOne(eye, name.replaceAll("/", ", "));
    if (STARED_AT.includes(name)) await whoStares(eye, `table, ${name.replaceAll("/", ", ")}`);
  };
  await playTheGames(eye);
}

const STOPS = [
  { name: "maker", go: theMapMaker },
  { name: "room", go: theRoom },
  { name: "player", go: aPlayer },
  { name: "table", go: atATable },
  // And where the pictures are taken: every casino game, a shop and a car, on the page of the map maker.
  ...TRIPS.filter(({ name }) => name === "city").map(({ go }) => ({
    name: "pictures",
    async go(eye) {
      const { shoot } = eye;
      eye.shoot = async (name) => {
        await sees(eye, name.replaceAll("/", ", "));
        if (STARED_AT.includes(name)) await whoStares(eye, name.replaceAll("/", ", "));
      };
      await go(eye);
      eye.shoot = shoot;
    },
  })),
];

// --- Both sides, and what is not the same ---

/** A level file of a small city. Both sides open the same one. */
async function levelFor(file) {
  const need = createRequire(join(GAME, "package.json"));
  const { createServer } = await import(pathToFileURL(need.resolve("vite")).href);
  const server = await createServer({
    ...{ root: GAME, configFile: false, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const load = (name) => server.ssrLoadModule(`/src/${name}`);
  const { makeCity } = await load("map/generate.ts");
  const { fromQuery } = await load("map/link.ts");
  const { packLevel } = await load("level/index.ts");
  const { settings } = fromQuery(new URL(linkOf({ seed: "level" }), "http://x").search);
  const bytes = await packLevel(makeCity(settings), { name: "A level", settings });
  await server.close();
  return { name: file, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) };
}

const level = await levelFor("a-level.codmap");
const trips = STOPS.filter(
  ({ name }) => names.length === 0 || names.some((one) => name.startsWith(one)),
).map(({ name, go }) => ({
  name,
  go: async (eye) => {
    eye.level = level;
    // Each walk keeps its stops apart: two of them play the same round.
    const { keep } = eye;
    eye.keep = (file, what) => keep(file.replace("/", `/${name}/`), what);
    await go(eye);
    eye.keep(
      `${eye.screen}/sheets at the end.json`,
      JSON.stringify(await eye.page.evaluate(sheets)),
    );
    eye.keep = keep;
  },
}));
const sides = [
  ["base", resolve(values.base)],
  ["head", ROOT],
];
const stopped = [];
mkdirSync(values.out, { recursive: true });
for (const [side, root] of sides) {
  if (values.build) {
    console.log(`${side} | builds the site, a minute or two`);
    // As a preview: with the page of the map maker and the cheats. Nobody listens at that address, the relay runs in the page.
    const how = {
      // Vite made the level file above, and says in here that this is no build for real.
      NODE_ENV: undefined,
      NEXT_PUBLIC_SITE_VERSION: "pr-0-pictures",
      NEXT_PUBLIC_RELAY_URL: "ws://pictures.localhost/ws",
      NEXT_TELEMETRY_DISABLED: "1",
    };
    execFileSync("npm", ["run", "build", "-w", "@games/web"], {
      ...{ cwd: root, env: { ...process.env, ...how }, stdio: ["ignore", "ignore", "inherit"] },
    });
  }
  if (!existsSync(join(root, "apps/web/out"))) throw new Error(`There is no build in ${root}`);
  // What an older run left there would count as a stop.
  rmSync(join(values.out, side), { recursive: true, force: true });
  const done = await shootAll({
    ...{ root, trips, atOnce: 2, out: join(values.out, side) },
    log: (line) => console.log(`${side} | ${line}`),
  });
  for (const { name, wrong } of done) if (wrong.length > 0) stopped.push(`${side} ${name}`);
}

const filesIn = (side) =>
  readdirSync(join(values.out, side), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".json") && !/rules\.json$|\/sheets/.test(file))
    .sort();
const read = (side, file) => JSON.parse(readFileSync(join(values.out, side, file), "utf8"));
const [before, after] = [filesIn("base"), filesIn("head")];
const odd = new Map();
const say = (what, where) => odd.set(what, [...(odd.get(what) ?? []), where]);
let elements = 0;
const seen = new Set();
for (const file of new Set([...before, ...after])) {
  if (!before.includes(file) || !after.includes(file)) {
    say("is there on one side only", file);
    continue;
  }
  const [was, is] = [read("base", file), read("head", file)];
  elements += was.all.length;
  for (const [name] of was.all) for (const c of name.trim().split(".").slice(1)) seen.add(c);
  const shape = (side) => side.all.map(([name]) => name).join("\n");
  if (shape(was) !== shape(is)) {
    const k = was.all.findIndex(([name], i) => name !== is.all[i]?.[0]);
    say(`other elements: ${was.all[k]?.[0].trim()} became ${is.all[k]?.[0].trim()}`, file);
    continue;
  }
  was.all.forEach(([name, ...looks], i) => {
    if (was.says[i] !== is.says[i])
      say(`${name.trim()}  said ${was.says[i]}  says ${is.says[i]}`, file);
    looks.forEach((look, part) => {
      const [a, b] = [was.known[look] ?? "", is.known[is.all[i][part + 1]] ?? ""];
      if (a === b) return;
      const own = (text) => new Set(text.split("; ").filter(Boolean));
      const [old, now] = [own(a), own(b)];
      const gone = [...old].filter((one) => !now.has(one));
      const came = [...now].filter((one) => !old.has(one));
      // The browser gives properties that a sheet made up itself in another order on every page.
      if (gone.length + came.length === 0) return;
      const where = name.trim() + ["", "::before", "::after", "::backdrop"][part];
      say(`${where}  was ${gone.join("; ") || "usual"}  is ${came.join("; ") || "usual"}`, file);
    });
  });
}
console.log(`\n${before.length} looks at a page, ${elements} elements in all.`);
for (const line of stopped) console.log(`STOPPED HALFWAY: ${line}`);
for (const [what, where] of [...odd].slice(0, 40))
  console.log(
    `NOT THE SAME, ${where.length} times, first in ${where[0]}:\n  ${what.slice(0, 600)}`,
  );
if (odd.size > 40) console.log(`And ${odd.size - 40} more.`);

/** What a page loads, on both sides. */
for (const walk of ["player/sheets at the end", "room/sheets, room", "room/sheets at the end"])
  for (const [side] of sides) {
    const file = join(values.out, side, `desktop/${walk}.json`);
    if (!existsSync(file)) continue;
    const all = JSON.parse(readFileSync(file, "utf8"));
    const sum = (what) => all.reduce((n, one) => n + one[what], 0);
    console.log(
      `${walk}, ${side}: ${all.length} sheets, ${sum("rules")} rules, ${sum("bytes")} bytes`,
    );
  }

/** Classes of the map maker's sheets that no stop had on the screen. */
const own = ["src/designer/sheet", "src/maker/sheet"]
  .filter((dir) => existsSync(join(GAME, dir)))
  .flatMap((dir) => readdirSync(join(GAME, dir)).map((file) => [dir, file]))
  .filter(([, file]) => /^(page|trips|map|narrow|base)\.css$/.test(file));
const classes = new Set(
  own.flatMap(([dir, file]) =>
    Array.from(
      readFileSync(join(GAME, dir, file), "utf8").matchAll(/\.(cod-[\w-]+)/g),
      ([, name]) => name,
    ),
  ),
);
if (names.length === 0)
  console.log(
    `Never on the screen: ${[...classes].filter((c) => !seen.has(c)).join(" ") || "none"}`,
  );
if (odd.size === 0 && stopped.length === 0) console.log("The same: every element, in every look");
process.exitCode = odd.size === 0 && stopped.length === 0 ? 0 : 1;
