// Mistakes for draw/play.ts, planted in memory. The pieces of drawPlay and drawBelow by the text they begin with, in today's order.
const STREET = {
  mess: "  drawMess(life, flow, world.mess",
  dealers: "  drawDealers(",
  waterdoors: "  drawWaterDoors(",
  job: "  drawJob(",
  givers: "  drawGivers(",
  wanted: "  drawWanted(",
  hits: "  drawHits(",
  race: "  drawRace(",
  loose: "  const [ship, off]",
  trees: "  for (const f of world.fires)",
  jets: "  for (const j of [",
  trailers: "  for (const t of world.trailers)",
  effects: "  drawEffects(",
  halls: "  // Those of the elevated",
  finds: "  drawFinds(",
  pools: "  drawPools(",
  hoses: "  drawHoses(",
  till: "  drawTill(",
  strips: "  for (const o of world.town.strips)",
  lasers: "  drawLasers(",
  chopper: "  if (world.town.flying",
  shells: "  drawShells(",
  shots: "  drawShots(",
  tail: "  // The camera stays",
};
const BELOW = {
  mess: "  drawMess(life, flow, world.mess",
  effects: "  drawEffects(",
  halls: "  for (const h of world.halls)",
  raiders: "  // Officers who came down",
  finds: "    drawFinds(",
  pools: "    drawPools(",
  shells: "    drawShells(",
  shots: "    drawShots(",
  myself: "  drawMyself(",
  others: "  drawOthers(",
};

function cut(code, head, anchors, end) {
  const from = code.indexOf(head);
  if (from < 0) throw new Error(`no ${head}`);
  const stop = code.indexOf(end, from);
  if (stop < 0) throw new Error(`no end of ${head}`);
  const names = Object.keys(anchors);
  const at = names.map((n) => {
    const k = code.indexOf(`\n${anchors[n]}`, from);
    if (k < 0 || k > stop) throw new Error(`no piece ${n}`);
    return k + 1;
  });
  at.forEach((v, k) => {
    if (k > 0 && v <= at[k - 1]) throw new Error(`order of ${names[k]}`);
  });
  const pieces = new Map(names.map((n, k) => [n, code.slice(at[k], at[k + 1] ?? stop + 1)]));
  return { names, pieces, put: (all) => code.slice(0, at[0]) + all.join("") + code.slice(stop + 1) };
}
const street = (code) => cut(code, "export function drawPlay(", STREET, "\n}\n\n/** Metres up that a blast");
function below(code) {
  // Without the braces of `if (hall)`, so that its pieces can change places with the others.
  const from = code.indexOf("export function drawBelow(");
  let own = code.slice(from);
  const one = (a, b) => {
    if (own.split(a).length !== 2 && own.indexOf(a) < 0) throw new Error(`no ${a}`);
    own = own.replace(a, () => b);
  };
  one("  if (hall) {\n    drawFinds(", "    if (hall) drawFinds(");
  one("\n    drawPools(life, flow, world, clock);", "\n    if (hall) drawPools(life, flow, world, clock);");
  one("\n    drawShells(life, flow, world, clock);", "\n    if (hall) drawShells(life, flow, world, clock);");
  one("\n    drawShots(life, flow, world);\n  }", "\n    if (hall) drawShots(life, flow, world);");
  const heads = { ...BELOW };
  for (const n of ["finds", "pools", "shells", "shots"]) heads[n] = heads[n].replace("    draw", "    if (hall) draw");
  return cut(code.slice(0, from) + own, "export function drawBelow(", heads, "\n  life.below = false;\n}");
}

const swap = (list, k) => [...list.slice(0, k), list[k + 1], list[k], ...list.slice(k + 2)];
/** Inside the pieces: [name, what it says now, what it says then]. Each has to be there exactly once. */
const INSIDE = {
  "tail: aim before the return": ["    if (leans === null) return;\n    drawAim(life, flow, world);", "    drawAim(life, flow, world);\n    if (leans === null) return;"],
  "tail: leans out of a tank": ["    if (isTank(car)) return;\n", ""],
  "tail: always the seat at the wheel": ["hero.rides ? seatOfMine(world, others, car) : 0", "0"],
  "tail: on foot in the crane too": ["[255, 214, 120, 60 + 90 * life.dark]);\n    return;", "[255, 214, 120, 60 + 90 * life.dark]);"],
  "tail: hook that holds is not wider": ["world.machines.holds ? 2.6 : 1.6", "1.6"],
  "tail: on foot in a car too": ["armed, swingOf(world), clock, seat);\n    return;", "armed, swingOf(world), clock, seat);"],
  "tail: in the street picture from the metro": ["if (metroOf(world) === null) drawMyself", "drawMyself"],
  "loose: a cube is a car too": ["    if (isCube(world, c)) continue;\n", ""],
  "loose: containers forgotten": ["UNLOADED.get(c) ?? 0", "0"],
  "loose: ramps of a ferry up": ["down: town.ships.rampsOf(c)", "down: undefined"],
  "loose: the law without lights": ["const law = town.hasSiren(c);", "const law = false;"],
  "loose: who sits on a bike": ['c.vehicle.family === "bike" ? sittersOf(world, others, c) : plain', "plain"],
  "loose: nobody drives": ["town.driverOf(c) !== null || law", "law"],
  "trailers: a sunk one dry": ["if (t.sunk !== undefined) {", "if (false) {"],
  "halls: the metro in the street": ["for (const hall of world.halls) if (!hall.deep) drawHall", "for (const hall of world.halls) drawHall"],
  "chopper: when away too": ["world.town.flying && !world.away", "world.town.flying"],
  "car: a loose container": ["if (bobs(c)) {", "if (false) {"],
  "car: no trailer": ["  if (c.trailer) {", "  if (false) {"],
  "car: trailer after the car fell in": ["  if (fellIn(c)) {", "  if (false) {"],
  "car: black": ["([44, 38, 40] as const)", "([44, 38, 41] as const)"],
  "car: on its side": ["  else if (heft) {", "  else if (false as boolean && heft) {"],
  "car: lamps on its side": ["(!heft || upOf(heft) > 0.6)", "true"],
  "car: rims": ["  if (c.flat && !floats) drawRims(s, c, clock);\n", ""],
  "car: siren": ["  if (law) drawSiren(life, c, clock);\n", ""],
  "car: nitro": ["  if (c.burst) drawNitro(", "  if (false) drawNitro("],
  "car: siren behind the rims": ["  if (law) drawSiren(life, c, clock);\n  if (c.flat && !floats) drawRims(s, c, clock);\n", "  if (c.flat && !floats) drawRims(s, c, clock);\n  if (law) drawSiren(life, c, clock);\n"],
  "car: a doused one smokes on": ["c.damage < 100 || c.doused", "c.damage < 100"],
  "car: smoke 1% wider": ["(wreck ? 0.1 : 0.3) + t * 0.9;", "((wreck ? 0.1 : 0.3) + t * 0.9) * 1.01;"],
  "car: fire in another place": ["((k * 7) % 5) * 0.3 - 0.6", "((k * 7) % 5) * 0.3 - 0.59"],
  "nitro: 1% longer": ["(2.1 + flicker) * big", "(2.121 + flicker) * big"],
  "nitro: a bike has two": ["c.wide < 1.2 ? [0]", "c.wide < 0 ? [0]"],
  "boat: broken": ["  if (isBroken(c)) {", "  if (false) {"],
  "boat: sinks": ["  if (isSinking(c) && !isShip(c)) {", "  if (false) {"],
  "boat: soot left on": ["    [s.drowns, s.soot] = [false, 0];\n", "    s.drowns = false;\n"],
  "boat: the ferry": ["  if (c.vehicle.name === CRAFT.name) {", "  if (false) {"],
  "boat: a wrecked ferry is clean": ["o.soot = c.damage >= 100 ? 0.7 : 0;", "o.soot = 0;"],
  "boat: bow over the bridge": ["  if (under) s.covered =", "  if (false) s.covered ="],
  "boat: no wake": ["if (v > 1.2 && !life.sea) wake", "if (false) wake"],
  "boat: wake with a sea too": ["if (v > 1.2 && !life.sea) wake", "if (v > 1.2) wake"],
  "boat: fires on deck": ["    if (open) drawDeckFires(life, spills, c, clock);\n    else if", "    if"],
  "boat: holes": ["else if (c.damage >= LEAKS) drawHoles(life, c, clock);", ""],
  "boat: lamps of a ship": ["if (life.dark < 0.2 || c.dim || open) return;\n    for", "return;\n    for"],
  "boat: off its round": ["damage >= 100 || !drawOffRound(o, c.vehicle.name, dice, clock)", "true"],
  "boat: no flag": ["  if (damage < 100) drawFlag(", "  if (false) drawFlag("],
  "boat: lamps by day": ["  if (!mine || c.dim || life.dark < 0.2) return;", "  if (!mine || c.dim) return;"],
  "boat: covered left on": ["  o.straight();\n  if (damage < 100) drawFlag(s, { ...c, name: c.vehicle.name }, clock);\n  o.covered = null;", "  o.straight();\n  if (damage < 100) drawFlag(s, { ...c, name: c.vehicle.name }, clock);"],
  "crews: raiders": ["world.job?.raids ?? []", "[]"],
  "crews: the police": ["    if (town.crewed(c)) {", "    if (false) {"],
  "crews: agents": ["isBlack(c.colour) ? CREW.agent : CREW.officer", "CREW.officer"],
  "crews: mates": ["    if ((theirs || (c.mates ?? 0) > 0) && !isShip(c)) {", "    if (false) {"],
  "crews: the friend at the wheel": ["    if (steers && !steers.leans) aboard", "    if (false) aboard"],
  "crews: me at the wheel": ["    if (own && hero.car === c && fight.leans === null) {", "    if (false) {"],
  "crews: me at the wheel, leaning": ["    if (own && hero.car === c && fight.leans === null) {", "    if (own && hero.car === c) {"],
  "crews: friends along": ["        if (!o.leans) aboard(", "        if (false) aboard("],
  "crews: me along": ["    if (own && hero.rides === c && fight.leans === null) {", "    if (false) {"],
  "mess: other places too": ["    if (t.place !== here) continue;\n", ""],
  "mess: a wall is a floor": ["    if (t.wall !== undefined) {", "    if (false as boolean && t.wall !== undefined) {"],
  "mess: what runs down": ["t.grows ? [high - t.long * k, high] : [t.wall - a, t.wall + a]", "[t.wall - a, t.wall + a]"],
  "mess: poles in the metro": ["life.below ? [] : mess.poles", "mess.poles"],
  "mess: pole 1% higher": ["Math.sin(lean) * POLE.high", "Math.sin(lean) * POLE.high * 1.01"],
  "mess: bits before poles": ["  for (const p of life.below ? [] : mess.poles) {", "  for (const p of [] as typeof mess.poles) {"],
  "mess: bits of blood": ['    if (b.kind === "blood") {', "    if (false) {"],
  "mess: bits of debris": ["    if (debris) {", "    if (false as boolean && debris) {"],
  "mess: sparks": ['    if (b.kind === "spark") {\n', "    if (false) {\n"],
  "mess: a bit that sank stays": ["(mess.now - b.wet) * 0.9", "0"],
  "mess: people on fire": ["  for (const who of mess.fires.keys()) {", "  for (const who of [] as { z?: number; h?: number; low?: number; x: number; y: number }[]) {"],
  "mess: fires on another floor": ["    if (life.below ? Math.abs(h - deep) > 4 : h < TUNNEL) continue;\n", ""],
  "tree: 1% higher": ["f.high + (k % 2) * 0.8", "f.high * 1.01 + (k % 2) * 0.8"],
  "water: 1% higher": ["const z = 3.1 + Math.sin", "const z = 3.131 + Math.sin"],
  "lean: nobody gets up in a boat": ["  if (isBoat(car)) {\n    const still", "  if (false) {\n    const still"],
  "lean: on a bike": ['  if (car.vehicle.family === "bike") {', "  if (false) {"],
  "lean: no fire": ["  if (blow) drawFlame(life, flow, world, from, arm, clock, car);\n", ""],
  "lean: out of a lorry": ["Math.min(1.4, Math.max(0, car.vehicle.high - 1.6))", "0"],
  "me: gown": ['gown === "gown" ? inGown(look)', "false ? inGown(look)"],
  "me: suit": ['gown === "suit" ? inSuit(look)', "false ? inSuit(look)"],
  "me: helmet": ["  if (helmet) return withHelmet(look);\n", ""],
  "me: hair": ['  if (hair) look.head = "hair";\n', ""],
  "me: minigun turns": ["  if (spun > 0) return", "  if (false) return"],
  "me: winds up": ["winds ? { part: 0, side: 1 } : null", "null"],
  "me: sits": ['world.seat && !world.seat.place.stands ? "sit"', 'false ? "sit"'],
  "me: kneels": ['world.tending ? "kneel"', 'false ? "kneel"'],
  "me: hands up": ['world.arrested ? "hands"', 'false ? "hands"'],
  "me: aboard": ["  if (world.aboard) {", "  if (false) {"],
  "me: arrow over a high train": ["level ? level.high - heightAt(world.flow.city.terrain, hero.x, hero.y) : 0", "0"],
  "me: arrow in the metro": ["const own = life.below ? life.inner : s;", "const own = s;"],
  "me: bed": ["  if (world.inBed) {", "  if (false as boolean && world.inBed) {"],
  "me: blanket of a cell": ['world.gown === "suit" ? BUNK : own', "own"],
  "me: nobody busy": ["    if (mends === null) return;\n", ""],
  "me: inside": ["  if (world.inside) {\n    const up", "  if (false) {\n    const up"],
  "me: on the stairs": ["const up = world.between?.up ?? 0;", "const up = 0;"],
  "me: below a bridge": ["  if (hero.swims && world.flow.decks.over(hero.x, hero.y)) {", "  if (false) {"],
  "me: bin": ["  if (world.binned) {", "  if (false) {"],
  "me: limp": ["  if (doll) {\n    const dizzy", "  if (false as boolean && doll) {\n    const dizzy"],
  "me: dizzy": ['doll.asleep && world.vitals.condition === "up" ? clock : null', "null"],
  "me: haul": ["    if (world.hauls) sackOn(back, z, world.job?.looks);\n    else if", "    if"],
  "me: flashy": ["else if (world.flashy && !hero.swims) bagOn(back, z, clock);", ""],
  "me: climbs": ["part === null ? own", "true ? own"],
  "me: glow 1%": ["  acts(h);\n  life.glow(hero.x, hero.y, 5,", "  acts(h);\n  life.glow(hero.x, hero.y, 5.05,"],
  "me: glow before the fire": ["  acts(h);\n  life.glow(hero.x, hero.y, 5, [255, 214, 120, 20 + 50 * life.dark], h);", "  life.glow(hero.x, hero.y, 5, [255, 214, 120, 20 + 50 * life.dark], h);\n  acts(h);"],
  "me: lift of a deck": ["const h = hero.h + liftAt(world, hero.x, hero.y, hero.h, clock);", "const h = hero.h;"],
  "others: in the street from the metro": ["  if (metroOf(world) !== null && !life.below) return;\n", ""],
  "others: crews in the metro": ["if (!life.below) drawCrews", "drawCrews"],
  "others: lean out of a tank": ["if (car && !isTank(car)) {", "if (car) {"],
  "others: lean in the metro": ["o.leans && !life.below && world", "o.leans && world"],
  "others: seat of who leans": ['o.state === "drive" ? 0 : crew.indexOf(o) + 1', "0"],
  "others: crane": ['    if (o.state === "crane") continue;\n', ""],
  "others: unseen": ["    if (!sees(world, o)) continue;\n", ""],
  "others: ride": ['    if (o.state === "ride") {\n      otherRides', "    if (false) {\n      otherRides"],
  "others: row in a train": ["o, rowOf(others, o, world), clock", "o, 0, clock"],
  "others: in a shop": ["    if (inShop(o.shop)) {\n      const limp", "    if (false) {\n      const limp"],
  "others: limp in a shop": ["      if (limp) drawDoll(life.inner, look, limp, false, null);\n      else {", "      {"],
  "others: bunk": ['o.state === "bunk" ? BUNK', "false ? BUNK"],
  "others: fire in a shop": ["      if (o.blow) drawFlame(life, flow, world, { ...o, h: 0 }, o.arm, clock);\n", ""],
  "others: burns in a shop": ["      if (o.burns) flames(life.inner.at", "      if (false) flames(life.inner.at"],
  "others: down in a shop": ['      if (o.state === "down") cross(life.inner', "      if (false) cross(life.inner"],
  "others: below a bridge": ["    if (swims && flow.decks.over(o.x, o.y)) continue;\n", ""],
  "others: bin": ['    if (o.state === "bin") {', "    if (false) {"],
  "others: limp": ["    if (doll) drawDoll(layer, look, doll, false, null);\n    else ", "    "],
  "others: hauls": ["    if (hauls) sackOn(layer.at(o.x, o.y, dx, dy), h, world.job?.looks);\n    else if", "    if"],
  "others: flashy": ["    else if (o.flashy && !doll && !swims) bagOn", "    else if (false) bagOn"],
  "others: fire": ["    if (o.blow) drawFlame(life, flow, world, { ...o, h }, o.arm, clock);\n", ""],
  "others: down": ['    if (o.state === "down") {\n      cross', "    if (false) {\n      cross"],
  "others: burns": ["    if (o.burns) flames(layer.at", "    if (false) flames(layer.at"],
  "others: ring of who swims": ["    if (!swims) ringOf", "    ringOf"],
  "others: helmet": ["  if (o.helmet) return withHelmet(look);\n", ""],
  "others: suit": ['o.state === "bunk" || o.state === "suit"', 'o.state === "bunk"'],
  "others: gown": ['o.state === "bed" || o.state === "gown" ? inGown(look)', 'o.state === "bed" ? inGown(look)'],
  "others: lift of a deck": ["const h = o.h + liftAt(world, o.x, o.y, o.h, clock);", "const h = o.h;"],
  "effects: other places": ["(e.place ?? 0) !== here || ", ""],
  "effects: small stars": ['(e.kind === "blast" && e.size < STARS)', "false"],
  "effects: on a ship": ["up > 0 ? { ...e, h: up } : e", "e"],
  "effects: share": ["Math.min(1, 7 / Math.max(1, young))", "1"],
  "effects: wet": ["now, share, hero, wet);", "now, share, hero, false);"],
  "effects: small in a shop": ["life.below || life.shop?.covers(e.x, e.y) ? life.inner", "life.below ? life.inner"],
  "effects: swimmer": ['  if (e.kind === "plunge" && e.size >= SWIMS) swimmer(s, e, now);\n', ""],
  "hall: far away": ["Math.hypot(p.a - hero.x, p.b - hero.y) > FAR_FOLK", "false"],
  "hall: over your head": ["    if (hall.deep && up > 2.4) continue;\n", ""],
  "hall: a floor lower": ["hall.deep && up < -2.4 ? life.low : s", "s"],
  "hall: limp": ["    if (doll) drawDoll(own, p.look, doll, false, doll.asleep && !p.hurt ? clock : null);\n    else {", "    {"],
  "hall: burns": ["    if (p.burns > 0) flames(own", "    if (false) flames(own"],
  "raiders: over your head": ["if (up > 2.4 || Math.hypot(w.x", "if (Math.hypot(w.x"],
  "raiders: a floor lower": ["up < -2.4 ? life.low : life.inner);", "life.inner);"],
  "below: not cleared": ["  life.clear();\n  life.below = true;", "  life.below = true;"],
};

export function planted(code, name) {
  if (name === "none") return code;
  const [where, what, which] = name.split(" > ");
  if (where === "in") {
    const [was, is] = INSIDE[what];
    if (code.split(was).length !== 2) throw new Error(`${name}: there ${code.split(was).length - 1} times`);
    return code.replace(was, () => is);
  }
  const { names, pieces, put } = (where === "street" ? street : below)(code);
  const k = names.indexOf(which);
  if (k < 0) throw new Error(`no ${which}`);
  let list = names;
  if (what === "swap") list = swap(names, k);
  if (what === "skip") list = names.filter((n) => n !== which);
  if (what === "twice") list = [...names.slice(0, k + 1), which, ...names.slice(k + 1)];
  if (what === "first") list = [which, ...names.filter((n) => n !== which)];
  if (what === "twice") return put(names.map((n) => (n === which ? `{\n${pieces.get(n)}}\n{\n${pieces.get(n)}}\n` : pieces.get(n))));
  return put(list.map((n) => (what === "twice" || n !== "tail" || list.at(-1) === "tail" ? pieces.get(n) : scoped(pieces.get(n)))));
}
/** The tail returns early. When something comes after it, that must not be skipped as well: only its place changes. */
const scoped = (text) => `  (() => {\n${text}\n  })();\n`;

export function all() {
  const out = ["none"];
  for (const [where, list] of [["street", Object.keys(STREET)], ["below", Object.keys(BELOW)]]) {
    list.forEach((n, k) => {
      out.push(`${where} > skip > ${n}`);
      if (k + 1 < list.length) out.push(`${where} > swap > ${n}`);
    });
  }
  out.push("street > first > tail", "below > first > myself", "street > twice > race", "street > twice > shots", "below > twice > finds");
  return [...out, ...Object.keys(INSIDE).map((n) => `in > ${n}`)];
}
