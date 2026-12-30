// Where the pictures are taken. A trip opens one page, goes through it as a player does, and takes a picture on the way. Each is made
// on a big screen and on a phone. How to add one: README.md.
//
// The name of a picture begins with that of its trip. Making a city takes longer than most pictures, so a trip stays in one.
//
// Everything goes by what is on the screen: links, taps and keys, and the cheats that every test build has. Only `INSIDE` looks into
// the game itself.

// --- Ways that more trips take ---

/** For a picture that is about what lies over the city: the phone or a panel. Not in a casino: there the city gets another size. */
const OVER = { over: true };

/** The page of the map maker, in bright day under a clear sky, with a clock that stands still. */
const DAY = { "day-length": 0, "time-of-day": 14, weather: "clear" };
/** A spot on the map, and how many metres of it are on the screen from top to bottom. */
const at = (x, y, height) => ({ "view-x": x, "view-y": y, "view-height": height });
/** A wide street with a park, a bank and the harbour round it. */
const CORNER = at(0, 0, 300);
const linkOf = (look) => `?${new URLSearchParams({ ...DAY, ...look })}`;
async function openMap(eye, look = {}) {
  await eye.go(`/crime-or-die/map/${linkOf(look)}`);
  await eye.until(".cod-status progress", { gone: true });
}
/** The same map with another look or from another spot: as the button Back of the browser does it, so nothing is made again. */
async function look(eye, how) {
  await eye.page.evaluate((link) => {
    history.pushState(null, "", link);
    dispatchEvent(new PopStateEvent("popstate"));
  }, linkOf(how));
  // Everything that rises or fades in is there after this.
  await eye.run(2);
}

async function walkAround(eye) {
  await eye.tap(".cod-zoom button:text-is('Play')");
  await eye.until(".cod-hud");
  await eye.run(1);
}
const phone = async (eye) => {
  await (eye.isPhone ? eye.tap(".cod-clock") : eye.press("Tab"));
  await eye.until(".cod-apps");
  await eye.run(0.5);
};
const app = async (eye, name) => {
  await eye.tap(`.cod-apps button:has-text("${name}")`);
  await eye.run(1);
};
const putAway = async (eye) => {
  await eye.tap(".cod-phone-x");
  await eye.run(0.5);
};
/** Before the door of the first place that is called this. */
async function teleport(eye, name) {
  await phone(eye);
  await app(eye, "Cheats");
  await eye.tap("button:text-is('Teleport')");
  await eye.until("input[aria-label='Search a place']");
  await eye.type("input[aria-label='Search a place']", name);
  await eye.tap(`.cod-places button:has-text("${name}")`);
  await eye.run(1);
}

/**
 * The only things here that know how the game is made: `window.cityView` of the map maker's page is there for scripts, and has who
 * plays. When one of these moves in the code, let this find it in both places first, in a pull request of its own.
 */
const INSIDE = {
  /** One small step through the door they stand before. True when they are in. */
  step(far) {
    const { play } = window.cityView;
    if (play.inside) return true;
    play.hero.x += play.hero.dx * far;
    play.hero.y += play.hero.dy * far;
    return false;
  },
  /** Beside a free stool of this game: the closest one that is at least so many metres away. Gives how far, or null. */
  goTo([game, least]) {
    const { play } = window.cityView;
    const { x, y } = play.hero;
    for (let far = least; far < 60; far += 0.5) {
      const count = Math.max(1, Math.ceil(far * 10));
      for (let k = 0; k < count; k++) {
        const way = (k / count) * Math.PI * 2;
        Object.assign(play.hero, { x: x + Math.cos(way) * far, y: y + Math.sin(way) * far });
        if (play.gameHere()?.place.label === game) return far;
      }
    }
    Object.assign(play.hero, { x, y });
    return null;
  },
};
/** Beside something with this on the button for what they can do there. */
async function goToGame(eye, game) {
  // With a finger the button is a picture with a label, and with keys it is a line of text.
  const says = () =>
    eye.page.evaluate(() =>
      [...document.querySelectorAll(".cod-play button")].map((b) => b.ariaLabel || b.textContent),
    );
  const wanted = `play: ${game.toLowerCase()}`;
  for (let least = 0, tries = 0; tries < 8; tries++) {
    const far = await eye.page.evaluate(INSIDE.goTo, [game, least]);
    if (far === null) break;
    await eye.run(0.3);
    if ((await says()).some((text) => text.toLowerCase().includes(wanted))) return;
    // Somebody else sits there, or something else comes first on that spot.
    least = far + 1;
  }
  throw new Error(`Nobody can play ${game} here`);
}
async function goIn(eye, name) {
  await teleport(eye, name);
  // Whoever arrives there looks at the door, or away from it.
  for (const far of [0.3, -0.3]) {
    for (let k = 0; k < 14; k++) {
      if (await eye.page.evaluate(INSIDE.step, far)) return eye.run(1.5);
      await eye.run(0.05);
    }
  }
  throw new Error(`Nobody gets into ${name}`);
}
/** Sits down at every one of these in turn, called as it says on the button. */
async function playAll(eye, hall, games) {
  for (const game of games) {
    await goToGame(eye, game);
    await (eye.isPhone ? eye.tap(".cod-play-act") : eye.press("KeyE"));
    await eye.until(".cod-casino");
    // Until the panel is up, and what is on the table lies still.
    await eye.run(1);
    await eye.shoot(`${hall}-${game.toLowerCase().replaceAll(" ", "-")}`);
    await eye.tap(".cod-casino > footer button");
    await eye.run(0.3);
  }
}

async function openRoom(eye) {
  await eye.go("/crime-or-die/");
  await eye.type("#games-name", "Robin");
  await eye.tap("button:text-is('Create a room')");
  await eye.until(".cod-lobby-map");
  // Before the map in the lobby is made. A room makes its city three times, and this is a small one.
  await eye.page.getByLabel("Made from").selectOption("Old town");
  // The small map is made in the background, and drawn a square at a time.
  await eye.until(".cod-lobby-map figcaption", { gone: true });
  await eye.run(1);
}
async function start(eye) {
  await eye.tap(".sticky-bar button:text('Start')");
  await eye.until(".cod-morning");
  await eye.run(1);
}

// --- The trips ---

/** What the map maker's page looks at. Together: every sort of ground, a wide street, and each way that light and weather draw. */
const SPOTS = [
  ["whole", {}],
  // Fields, roads, paths and gardens, that lie on each other in a fixed order.
  ["ground-farmland", at(2275, 172, 900)],
  ["ground-airport", at(2811, -1204, 1150)],
  ["ground-beach", at(412, -1784, 300)],
  ["street-wide", CORNER],
  ["street-night-rain", { ...at(162, -105, 260), "time-of-day": 21.5, weather: "rain" }],
  ["snow", { ...at(-970, -654, 420), "time-of-day": 9, weather: "snow" }],
  ["dusk-fog", { ...at(2093, 887, 420), "time-of-day": 19.5, weather: "fog" }],
  // Below the ground it is dark, and in the dark a difference is hard to see.
  ["metro", { ...at(-734, -2985, 80), "show-level": "metro", brightness: 400 }],
  ["zones-and-lines", { ...at(1457, -529, 6000), "show-zones": "yes", "show-transit": "yes" }],
];

/** The map itself is drawn the same on a phone, with smaller pixels. So a few of them show whether that is right. */
const ON_A_PHONE = new Set(["whole", "ground-farmland", "street-night-rain"]);
/** The map itself. */
async function seeTheMap(eye) {
  for (const [name, how] of SPOTS) {
    if (eye.isPhone && !ON_A_PHONE.has(name)) continue;
    await look(eye, how);
    await eye.shoot(`city/map-${name}`);
  }
}
/** The page round the map: its panels, menus and boards. On a big screen the panels are always there. */
async function seeThePage(eye) {
  await look(eye, CORNER);
  if (eye.isPhone) {
    for (const [button, name] of [
      ["button[aria-label='Map settings']", "panel-map"],
      ["button[aria-label='Look settings']", "panel-look"],
      [".cod-middle", "panel-file"],
    ]) {
      await eye.tap(button);
      await eye.run(1);
      await eye.shoot(`city/${name}`, OVER);
    }
  }
  await eye.tap("button:text-is('QR code')");
  await eye.tap("button[aria-label='Preset options']");
  await eye.run(1);
  await eye.shoot("city/menu", OVER);
  await eye.tap("[role=menuitem]:has-text('Save…'), button:has-text('Save…')");
  await eye.run(1);
  await eye.shoot("city/popup", OVER);
  await eye.press("Escape");
  await eye.tap("button:text-is('QR code')");
  if (eye.isPhone) await eye.tap(".cod-middle");
  await eye.tap(".cod-zoom button:text-is('Trip')");
  await eye.run(1);
  await eye.shoot("city/trip", OVER);
  await eye.tap(".cod-zoom button:text-is('Trip')");
  await eye.tap(".cod-zoom button:text-is('Buildings')");
  await eye.run(2);
  await eye.shoot("city/buildings");
  await eye.tap(".cod-zoom button:text-is('Buildings')");
}
/** The screen of who plays: on the street, with the phone, in a car and in a shop. */
async function playOnTheStreet(eye) {
  await look(eye, CORNER);
  await walkAround(eye);
  await eye.run(1);
  await eye.shoot("city/street");
  await phone(eye);
  await eye.shoot("city/phone", OVER);
  for (const name of ["Map", "Navigate", "Transit", "Radio"]) {
    await app(eye, name);
    await eye.shoot(`city/app-${name.toLowerCase()}`, OVER);
    await eye.tap(".cod-phone-bar button >> nth=0");
    await eye.run(0.3);
  }
  await app(eye, "Cheats");
  await eye.tap("button:text-is('Every weapon')");
  for (let k = 0; k < 3; k++) await eye.tap("button:text-is('One more heat')");
  await putAway(eye);
  if (!eye.isPhone) {
    // A tap on the key leaves the wheel with weapons open, and another one closes it.
    await eye.press("KeyQ");
    await eye.run(0.5);
    await eye.shoot("city/weapons", OVER);
    await eye.press("KeyQ");
    await eye.run(0.5);
  }
  await (eye.isPhone ? eye.tap(".cod-play-act") : eye.press("KeyE"));
  await eye.run(2);
  await eye.shoot("city/in-a-car");
  await phone(eye);
  await app(eye, "Cheats");
  await eye.tap("button:text-is('No heat')");
  await putAway(eye);
  await goIn(eye, "Kickback & Sons");
  await eye.shoot("city/in-a-shop");
}
/** Every game there is on a phone. A big screen only has those with CSS of their own for that: each one takes seconds to start. */
async function playTheGames(eye) {
  await goIn(eye, "The Embezzagio");
  await eye.shoot("city/casino");
  await playAll(eye, "city/casino", [
    ...["Slot machine", "Roulette", "Baccarat", "Two dice"],
    ...(eye.isPhone ? ["Blackjack", "Three dice", "Money wheel", "Fast poker", "Tin Crooks"] : []),
  ]);
  if (!eye.isPhone) return;
  await goIn(eye, "The Joystick-Up");
  await eye.shoot("city/arcade");
  await playAll(eye, "city/arcade", [
    ...["Uncanny", "No Brakes", "Tin Crooks", "Coin pusher", "Claw machine", "Bonk a Cop"],
  ]);
}

export const TRIPS = [
  {
    // All in one city, on the page of the map maker.
    name: "city",
    async go(eye) {
      await openMap(eye);
      await seeTheMap(eye);
      await seeThePage(eye);
      await playOnTheStreet(eye);
      await playTheGames(eye);
    },
  },
  {
    // A real room with its owner: from the first screen until the night of a game with a quota.
    name: "room",
    async go(eye) {
      await openRoom(eye);
      await eye.shoot("room/lobby");
      // Brings the settings into view too.
      await eye.tap(".cod-lobby-modes label:has-text('Quota')");
      await eye.run(1);
      await eye.shoot("room/lobby-quota");
      await start(eye);
      await eye.shoot("room/morning");
      await eye.tap(".cod-home");
      await eye.until(".cod-play");
      await eye.run(2);
      await eye.shoot("room/home");
      await phone(eye);
      await eye.shoot("room/phone", OVER);
      for (const name of ["Today", "Odd Jobs", "Hit List", "Wanted", "Stats", "Team", "Settings"]) {
        await app(eye, name);
        await eye.shoot(`room/app-${name.toLowerCase().replaceAll(" ", "-")}`, OVER);
        await eye.tap(".cod-phone-bar button >> nth=0");
        await eye.run(0.3);
      }
      await putAway(eye);
      // The day begins when they are out on the street.
      await teleport(eye, "Kickback & Sons");
      await eye.run(1);
      await eye.shoot("room/day");
      await phone(eye);
      await app(eye, "Cheats");
      // They bring nothing to the bank, so after this day the run is over.
      await eye.tap("button:text-is('15 seconds left')");
      await putAway(eye);
      await eye.until(".cod-night", { seconds: 30, ms: 100 });
      await eye.run(3);
      await eye.shoot("room/over");
    },
  },
];
