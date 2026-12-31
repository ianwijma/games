// The sections of `play/world.ts` that `part-out.mjs` moves. What is in a plan: the top of that file. Part H9 owns this one, then H10.
import { HELPERS, PLAYERS } from "./part-others.mjs";

const WORLD = { from: "play/world.ts", of: "World" };
const USUAL = [...HELPERS, ...PLAYERS];
/** What a blow is like, that a player gives somebody: `{ vx, vy, hurts, burns }`. */
const BLOW = "whether whoever is hit burns, and no name of a player";
const HELICOPTER = "the helicopter of the police in a message, and no player";
const CHEAT = "a scene writes it, and the line that hands it on gives it to the part";
const CRIME = "what kind of crime the police hear of, and no name of a player";

export const PLANS = {
  nitro: {
    ...WORLD,
    to: "play/world/nitro.ts",
    part: "Nitro",
    about: `/**
 * The nitro in what they drive: whether there is any, letting go of it, what it does in a step, and how that wears off. What a tank is
 * and what a step of it costs: \`tuning.ts\`. No screen.
 */`,
    field: "bottles",
    after: "climbs",
    says: "/** The nitro of what they drive. */",
    names: ["tanks", "lit", "tankOf", "wild", "nitro", "boosts", "burns", "fades"],
    outside: ["FADES"],
    stays: { wild: "boolean", nitro: "", boosts: "" },
    // The tests of the screen in `designer/` put another one over a player, by a name that only runs there: `is({ nitro })`.
    through: ["nitro"],
    head: "  // --- Nitro: see `world/nitro.ts` ---",
    others: [
      ...USUAL,
      [
        "lit",
        "casino/pusher.test.ts",
        "Object.assign(own, { lit: METER * EACH - 1, blue: BLUE.length });",
        "how far the meter of a coin pusher is",
      ],
      ["lit", "sound/ears.test.ts", "patch.lit = 60;", "since when a pool of oil burns"],
      [
        "burns",
        "play/world.ts",
        "town.brawl(company, n, 100, { ...blow, burns: far < reach / 2 }, this);",
        BLOW,
      ],
      [
        "burns",
        "play/blows.ts",
        "town.cut(place, n, 100, { ...blow, hurts: true, burns: far < force / 3 }, by);",
        BLOW,
      ],
      [
        "burns",
        "play/shards.ts",
        "if (felt >= FEELS) town.cut(place, n, felt, { vx, vy, hurts: true, burns: false }, by);",
        BLOW,
      ],
      [
        "burns",
        "play/station.test.ts",
        "town.brawl(s, n, 40, { vx: 2, vy: 0, hurts: false, burns: false }, world);",
        BLOW,
      ],
      [
        "burns",
        "play/station.test.ts",
        "world.town.brawl(s, n, 100, { vx: 4, vy: 0, hurts: false, burns: false }, world);",
        BLOW,
      ],
      [
        "burns",
        "play/station.test.ts",
        "world.town.brawl(s, n, 100, { vx: 4, vy: 0, hurts: true, burns: false }, world);",
        BLOW,
      ],
      [
        "wild",
        "scenes/road/nitro.ts",
        'ifs(on, nitro, [["on foot with the cheat", me, { wild: true }, NONE]]);',
        CHEAT,
      ],
      [
        "wild",
        "scenes/road/nitro.ts",
        'ifs(on, boosts, [["on foot with the cheat", me, { wild: true }, false]]);',
        CHEAT,
      ],
    ],
  },
  wearing: {
    ...WORLD,
    to: "play/world/wearing.ts",
    part: "Wearing",
    about: `/**
 * The seatbelt and the helmet: what they can put on now, and what a fall costs them with it. Which vehicle has which: \`safety.ts\`. No
 * screen.
 */`,
    field: "belts",
    after: "bottles",
    says: "/** Their seatbelt and their helmet. */",
    names: ["belt", "belted", "helmet", "helmetsLost", "canWear", "wear", "aches"],
    outside: [],
    stays: {
      belted: "",
      helmet: "boolean",
      helmetsLost: { reads: "number" },
      canWear: "",
      wear: "",
      aches: "",
    },
    through: ["belted", "helmet"],
    head: "  // --- A seatbelt and a helmet: see `world/wearing.ts` ---",
    others: USUAL,
  },
  mooring: {
    ...WORLD,
    to: "play/world/mooring.ts",
    part: "Mooring",
    about: `/**
 * Tying a boat up and dropping its anchor (row 479): which boat they can do that with, and where they left theirs, for the maps. No screen.
 */`,
    field: "mooring",
    after: "belts",
    says: "/** The boat that they tied up, or left at its anchor. */",
    names: ["berth", "ownBoat", "moorable", "canMoor", "moors"],
    outside: ["MOORS"],
    stays: { ownBoat: "", canMoor: "", moors: "" },
    through: ["canMoor"],
    head: "  // --- Tied up, and at anchor: see `world/mooring.ts` ---",
    others: USUAL,
  },
  robbing: {
    ...WORLD,
    to: "play/world/robbing.ts",
    part: "Robbing",
    about: `/**
 * A hold-up, as whoever does it sees it: which till they could empty, how far they are, and what ends it. What is in a till and which shop
 * is closed after it: \`holdups.ts\`. No screen.
 */`,
    field: "robbery",
    after: "mooring",
    says: "/** The till that they empty now. */",
    names: ["holdup", "letGo", "busyAtTill", "tillHere", "robs", "seesHoldup", "letsTillGo"],
    outside: ["KNOWS"],
    stays: { holdup: 'Robbing["holdup"]', busyAtTill: "", tillHere: "", seesHoldup: "" },
    through: ["holdup", "tillHere"],
    head: "  // --- A hold-up: see `world/robbing.ts` ---",
    others: USUAL,
  },
  payouts: {
    ...WORLD,
    to: "play/world/payouts.ts",
    part: "Payouts",
    about: `/**
 * What paid lately and where, for who shows it: with the combo that it is a part of, and a jump with a car. What a combo is: \`combo.ts\`.
 * No screen.
 */`,
    field: "payouts",
    after: "robbery",
    says: "/** What damage and jumps brought them. */",
    names: ["gained", "chain", "gains", "combo", "air", "leaps"],
    outside: ["MOST_GAINS"],
    stays: { gained: { reads: 'Payouts["gained"]' }, gains: "", combo: "" },
    through: ["combo"],
    head: "  // --- What paid: see `world/payouts.ts` ---",
    others: [
      ...USUAL,
      ["air", "room/wire/air.ts", "near.air = null;", HELICOPTER],
      [
        "air",
        "room/wire/air.ts",
        "near.air = { x: ax, y: ay, lx, ly, h, dir, whole, ...does, gun, gx, gy };",
        HELICOPTER,
      ],
    ],
  },
  helping: {
    ...WORLD,
    to: "play/world/helping.ts",
    part: "Helping",
    about: `/**
 * Helping up a friend who cannot get up alone: who that is, and kneeling there until it is done. No screen.
 */`,
    field: "helping",
    after: "payouts",
    says: "/** The friend that they help up. */",
    names: ["tending", "patient", "aids", "tend"],
    at: "patient",
    outside: [],
    stays: { tending: 'Helping["tending"]', patient: "", aids: "" },
    through: ["tending", "patient", "aids"],
    head: "  // --- A friend who cannot get up alone: see `world/helping.ts` ---",
    others: USUAL,
  },
  chores: {
    ...WORLD,
    to: "play/world/chores.ts",
    part: "Chores",
    about: `/**
 * The job of the group, as one of them has it in their hands: what they see of it, a sack on their back, and what the button does. The jobs
 * themselves: \`jobs.ts\`. No screen.
 */`,
    field: "chores",
    after: "helping",
    says: "/** What they do for the job of the group. */",
    names: ["job", "hauls", "works", "pries", "handles"],
    outside: [],
    stays: { job: "", hauls: "", works: { reads: "boolean" }, handles: "" },
    // The last one is in `ASKS` in the tests of the keys.
    through: ["job", "hauls", "handles"],
    head: "  // --- A job for the whole group: see `world/chores.ts` ---",
    others: USUAL,
  },
  special: {
    ...WORLD,
    to: "play/world/special.ts",
    part: "Special",
    about: `/**
 * What the vehicle that they are in does besides driving: the button for it, the water of a fire engine, and the arm of a digger. Cranes
 * and forks: \`machines.ts\`. No screen.
 */`,
    field: "extras",
    after: "chores",
    says: "/** What their vehicle does besides driving. */",
    names: ["jet", "special", "wasSpecial", "act", "swing"],
    at: "special",
    outside: [],
    stays: { jet: 'Special["jet"]', special: "" },
    through: ["jet", "special"],
    head: "  // --- What their vehicle does besides driving: see `world/special.ts` ---",
    others: [
      ...USUAL,
      [
        "swing",
        "casino/wheel.test.ts",
        "Object.assign(inside, { seek: null, swing: { sure: 0, end }, since: 1 });",
        "how the money wheel in the casino turns",
      ],
    ],
  },
  // `selling` is one of `Indoors`.
  buyers: {
    ...WORLD,
    to: "play/world/selling.ts",
    as: "functions",
    about: `/**
 * Who buys the car or the boat that they sit in, and what is on it. And supplies out of a yard, onto a truck that stands close by. What
 * they pay: \`dealers.ts\`. No screen.
 */`,
    names: ["sale", "sell", "stockHere", "loadsUp"],
    outside: [],
    stays: { sale: "", sell: "", stockHere: "", loadsUp: "" },
    // In `sell` a constant is called `sale` too.
    named: { sale: "saleHere" },
    through: ["sale", "stockHere"],
    heads: ["Supplies out of a yard: see `stock.ts`"],
    head: "  // --- Who buys what they stole, and supplies out of a yard: see `world/selling.ts` ---",
    others: USUAL,
  },
  bag: {
    ...WORLD,
    to: "play/world/bag.ts",
    as: "functions",
    about: `/**
 * The bag with cash: picking one up, putting down all they have on them, and taking what a friend who is down has. Where bags lie:
 * \`supplies.ts\`. No screen.
 */`,
    names: ["bagHere", "pickUp", "canPutDown", "putDown", "bagSpot", "purse", "rob"],
    outside: [],
    stays: { bagHere: "", pickUp: "", canPutDown: "", putDown: "", purse: "", rob: "" },
    through: ["bagHere", "canPutDown", "purse"],
    head: "  // --- The bag with cash: see `world/bag.ts` ---",
    others: USUAL,
  },
  visits: {
    ...WORLD,
    to: "play/world/visits.ts",
    part: "Visits",
    about: `/**
 * Straight to a place, to try it: which one is the closest, and being put there. A container ship far away is only a picture, so for a
 * moment they wait for the real one. The list of places: \`places.ts\`. No screen.
 */`,
    field: "visits",
    after: "extras",
    says: "/** Straight to a place, to try it. */",
    names: [
      ...["visitPavement", "visitSpot", "airportSpot", "visitAirport", "visitHighway"],
      ...["closestDealer", "visitDealer", "boats", "marinas", "marinaAt", "visitMarina", "boatAt"],
      ...["cargoShips", "visitShip", "sentTo", "getsAboard", "visitBoat", "visitStop"],
    ],
    outside: ["ARRIVES"],
    stays: {
      ...{ visitPavement: "", visitSpot: "", airportSpot: "", visitAirport: "", visitHighway: "" },
      ...{ closestDealer: "", visitDealer: "", boats: "", marinas: "", marinaAt: "" },
      ...{ visitMarina: "", boatAt: "", cargoShips: "", visitShip: "", visitBoat: "" },
      visitStop: "",
    },
    head: "  // --- Straight to a place, to try it: see `world/visits.ts` ---",
    others: USUAL,
  },
  waterdoor: {
    ...WORLD,
    to: "play/world/waterdoor.ts",
    as: "functions",
    about: `/**
 * Going through the door of a safehouse at the water (row 135): from where they can, and what that does. Where those doors are:
 * \`play/waterdoor.ts\`. No screen.
 */`,
    names: ["waterDoor", "usesWaterDoor"],
    outside: [],
    stays: { waterDoor: "", usesWaterDoor: "" },
    through: ["waterDoor"],
    head: "  // --- The door of a safehouse at the water: see `world/waterdoor.ts` ---",
    others: USUAL,
  },
  drowning: {
    ...WORLD,
    to: "play/world/drowning.ts",
    as: "functions",
    about: `/**
 * In a car that fell in the water (feedback 357): how long they still have in there, and what it does to them. How the car goes down:
 * \`depths.ts\` and \`sinking.ts\`. No screen.
 */`,
    names: ["drowns", "sinking"],
    outside: [],
    stays: { sinking: "" },
    through: ["sinking"],
    head: "  // --- In a car that fell in the water: see `world/drowning.ts` ---",
    others: USUAL,
  },
  harm: {
    ...WORLD,
    to: "play/world/harm.ts",
    part: "Harm",
    about: `/**
 * What hurts them, and how they go down: at zero they lie there, and when nobody can come or they do not want to wait they give up. What was
 * the last bit, and what they had on them, is remembered for the bill. How much something hurts: \`people/health.ts\`. No screen.
 */`,
    field: "harm",
    after: "visits",
    says: "/** What hurts them, and how they went down. */",
    names: ["lost", "how", "bill", "thrown", "throws", "hurt", "collapse", "giveUp"],
    at: "how",
    outside: ["SENTENCED", "FLIGHT"],
    stays: {
      ...{ lost: "number", how: "End", bill: "Past | null", thrown: 'Harm["thrown"]' },
      ...{ throws: "", hurt: "", collapse: "", giveUp: "" },
    },
    // Tests replace `hurt`, those of the screen put the other two over a player, and `giveUp` is in `ASKS`.
    through: ["lost", "bill", "hurt", "giveUp"],
    head: "  // --- Health: see `world/harm.ts` ---",
    others: USUAL,
  },
  waking: {
    ...WORLD,
    to: "play/world/waking.ts",
    part: "Waking",
    about: `/**
 * What time does to them, and getting up again: a friend helped them, they wake up in a hospital, a cell or the prison, or another day
 * begins. Lying in that bed: \`indoors.ts\`. No screen.
 */`,
    field: "waking",
    after: "harm",
    says: "/** Getting better, and waking up. */",
    names: [
      ...["getUp", "comeBack", "recover", "sentenced", "cells", "wake", "woke", "wakeAt"],
      ...["dawn", "arrive"],
    ],
    outside: [],
    stays: {
      ...{ getUp: "", comeBack: "", sentenced: "boolean", cells: "", woke: "number" },
      ...{ dawn: "", arrive: "" },
    },
    // The tests of the screen put the first over a player, and `play/goingdown.test.ts` replaces the other.
    through: ["woke", "arrive"],
    head: "  // --- Getting better, and waking up: see `world/waking.ts` ---",
    others: USUAL,
  },
  climbing: {
    from: "play/world.ts",
    of: "World",
    to: "play/world/climbing.ts",
    part: "Climbing",
    about: `/**
 * Over a fence on foot, and off the edge of an elevated station down to the street (feedback 181). How a fence stops them is here too.
 * No screen.
 */`,
    field: "climbs",
    after: "hideout",
    says: "/** The fence they are on, or the edge they jumped off. */",
    names: [
      ...["climbing", "fenced", "panelsAt", "fenceAhead", "canClimb", "ledge", "canLeap", "leapt"],
      ...["leap", "climbOver", "climbPart", "above", "climb"],
    ],
    outside: ["LEAP"],
    stays: { canClimb: "", canLeap: "", climbOver: "", climbPart: "", above: "number" },
    head: "  // --- Climbing: see `world/climbing.ts` ---",
  },
  // --- Part H10 ---
  ondeck: {
    ...WORLD,
    to: "play/world/ondeck.ts",
    part: "OnDeck",
    about: `/**
 * On the deck of a ship, or on a part of a pier that floats: it takes them along, how they get on it and off it again, and how they jump
 * from boat to boat. The decks themselves: \`ships.ts\` and \`rafts.ts\`. No screen.
 */`,
    field: "deck",
    after: "waking",
    says: "/** What floats under them, and the boat that they jump to. */",
    names: [
      ...[
        "stood",
        "stands",
        "carried",
        "ladder",
        "overSide",
        "stepsOff",
        "overTheSide",
        "alongside",
      ],
      ...["crossing", "jumpsOver", "crosses", "climbAboard", "floating", "pullsOpen"],
    ],
    outside: ["SIDE", "HOPS"],
    stays: {
      ...{ stood: 'OnDeck["stood"]', ladder: "", overSide: "", stepsOff: "", overTheSide: "" },
      ...{ alongside: "", jumpsOver: "", climbAboard: "", floating: "", pullsOpen: "" },
    },
    through: ["ladder", "overSide", "alongside", "jumpsOver", "climbAboard", "pullsOpen"],
    head: "  // --- On a deck, or on a part of a pier that floats: see `world/ondeck.ts` ---",
    others: USUAL,
  },
  // Before `transit`: both that and walking go as fast as this says.
  pace: {
    ...WORLD,
    to: "play/world/pace.ts",
    as: "functions",
    about: `/**
 * Which way somebody on foot wants to go, and how fast: by a thumb or by the keys, on the street, in a station and on an escalator. What a
 * drink does to that: \`drink.ts\`. No screen.
 */`,
    names: ["towards", "along"],
    outside: ["WALK", "runs"],
    stays: { towards: "" },
    head: "  // --- Which way they want to go, and how fast: see `world/pace.ts` ---",
    others: [
      ...USUAL,
      [
        "along",
        "room/wire/player.ts",
        "[near.car, near.along, near.load] = [r.u16(), r.u16(), r.u16()];",
        "in a message the number of the car in which they sit beside somebody, and no player",
      ],
    ],
  },
  transit: {
    ...WORLD,
    to: "play/world/transit.ts",
    part: "Transit",
    about: `/**
 * Public transport, as somebody who travels has it: walking in a station, the stations close by with their people, a train on the tracks,
 * and what the signs say. The trips themselves: \`travel.ts\`. No screen.
 */`,
    field: "transit",
    after: "deck",
    says: "/** The stations round them, and the trains that they are in the way of. */",
    names: [
      ...["travel", "railway", "onTracks", "rises", "halls", "turns", "crowds", "board"],
      ...["ferryBoard", "ferry", "landings", "choices"],
    ],
    outside: [],
    stays: {
      ...{ railway: "", rises: "", halls: 'Transit["halls"]', board: "", ferry: "", landings: "" },
      choices: "",
    },
    through: ["board", "choices"],
    head: "  // --- Public transport: see `world/transit.ts` ---",
    others: USUAL,
  },
  steering: {
    ...WORLD,
    to: "play/world/steering.ts",
    as: "functions",
    about: `/**
 * At the wheel of a car or a boat: what somebody who drives it does to it in a step, who they drive over in a shop, and whether a blow
 * throws them out of it. How a car drives: \`drive/car.ts\`, and a boat: \`afloat.ts\`. No screen.
 */`,
    names: ["helm", "steer", "mows", "holdOn"],
    outside: ["BURNS_AFTER", "FURTHEST", "SLIP"],
    stays: { holdOn: "" },
    through: ["holdOn"],
    head: "  // --- At the wheel: see `world/steering.ts` ---",
    others: [
      ...USUAL,
      [
        "steer",
        "drive/drift.ts",
        "Object.assign(b, { steer: 0, braking: false, marks: false, slide: 0 });",
        "which way the front wheels of a boat point, and no player",
      ],
    ],
  },
  caught: {
    ...WORLD,
    to: "play/world/caught.ts",
    part: "Caught",
    about: `/**
 * In the hands of the police: cuffs, the way to a cell, and the officers in a station that see what they do, hold on to them or shoot. What
 * the police want and who they send: \`police.ts\`. Part X13 takes this to the folder of the police. No screen.
 */`,
    field: "custody",
    after: "transit",
    says: "/** How far the police have them. */",
    names: [
      ...[
        "arrested",
        "givesIn",
        "cuffed",
        "freed",
        "jailed",
        "grab",
        "looks",
        "guarded",
        "offends",
      ],
      ...["dodges", "shots", "underFire", "letsGo"],
    ],
    outside: [],
    stays: {
      ...{ arrested: "boolean", givesIn: "boolean", cuffed: "", freed: "", jailed: "" },
      ...{ grab: "number", offends: "" },
    },
    through: ["arrested", "cuffed", "freed", "jailed", "grab", "offends"],
    head: "  // --- In the hands of the police: see `world/caught.ts` ---",
    others: [
      ...USUAL,
      ["shots", "play/chopper.test.ts", 'police.crime(me, "shots", HERE.x, HERE.y);', CRIME],
      ["shots", "play/town.ts", 'this.police.crime(by, "shots", x, y);', CRIME],
    ],
  },
  finding: {
    ...WORLD,
    to: "play/world/finding.ts",
    part: "Finding",
    about: `/**
 * What they pick up: whether they have a use for it, and what that was last, for who shows it. Money comes by itself: see \`earned\`. What
 * lies where: \`supplies.ts\`. No screen.
 */`,
    field: "finding",
    after: "custody",
    says: "/** What they picked up last. */",
    names: ["found", "finds"],
    outside: [],
    stays: { found: 'Finding["found"]', finds: "" },
    through: ["found", "finds"],
    head: "  // --- What they pick up: see `world/finding.ts` ---",
    others: USUAL,
  },
  strangers: {
    ...WORLD,
    to: "play/world/strangers.ts",
    as: "functions",
    about: `/**
 * Who they and their friends are for the people of a shop, and who of the street came into the same place. A raid of the police is one of
 * those: part X13 may take that along. No screen.
 */`,
    names: ["foeIn", "rivalIn", "raiders", "visitors", "shares"],
    outside: [],
    stays: { foeIn: "", rivalIn: "", raiders: "", visitors: "", shares: "" },
    through: ["foeIn", "rivalIn", "raiders"],
    head: "  // --- Who is who in a shop: see `world/strangers.ts` ---",
    others: USUAL,
  },
  bangs: {
    ...WORLD,
    to: "play/world/bangs.ts",
    as: "functions",
    about: `/**
 * What shots, blasts and fire do round them: what they see and hear of it, who runs or burns in the shop where they are, and what it does to
 * themselves. The bang itself: \`bang.ts\`. No screen.
 */`,
    names: ["glimpse", "watches", "quake", "smoulder", "blasted"],
    outside: ["BLAST_HEARD"],
    stays: { glimpse: "", watches: "", quake: "", blasted: "" },
    through: ["glimpse", "watches", "quake", "blasted"],
    head: "  // --- Shots, blasts and fire round them: see `world/bangs.ts` ---",
    others: USUAL,
  },
  boarding: {
    ...WORLD,
    to: "play/world/boarding.ts",
    as: "functions",
    about: `/**
 * Getting in and out: what they could get into from where they stand, the wheel of it, a crane, and where they come out. What the one key
 * does first when there is more than one thing for it: \`use\` in \`world.ts\`. No screen.
 */`,
    names: [
      ...["crane", "within", "getIn", "workCrane", "drives", "canTakeWheel", "takeWheel", "getOut"],
      ...["beside", "drop"],
    ],
    outside: ["Door"],
    stays: {
      ...{ crane: "", within: "", getIn: "", workCrane: "", drives: "", canTakeWheel: "" },
      ...{ takeWheel: "", getOut: "", beside: "", drop: "" },
    },
    // In `workCrane` a constant is called `crane` too.
    named: { crane: "craneHere" },
    through: ["within", "getIn", "workCrane", "drives", "getOut", "beside"],
    head: "  // --- Getting in and out: see `world/boarding.ts` ---",
    others: USUAL,
  },
  falling: {
    ...WORLD,
    to: "play/world/falling.ts",
    as: "functions",
    about: `/**
 * Thrown over by a car or a push, in the air, what they bounce off, and down again: how hard that is, and the blood where they lie. What
 * hurts how much: \`people/health.ts\`. The body that you see: \`dolls.ts\`. No screen.
 */`,
    names: [
      ...["topples", "bleed", "meetsCar", "runOver", "fling", "flies", "knock", "tumble", "lands"],
      "bounce",
    ],
    // Not where `topples` stands, right above `move`.
    at: "runOver",
    outside: ["THROWN_OUT"],
    stays: { topples: "", runOver: "", fling: "", flies: "", knock: "" },
    through: ["topples", "runOver", "fling", "flies", "knock"],
    head: "  // --- Thrown, in the air and down again: see `world/falling.ts` ---",
    others: USUAL,
  },
  walking: {
    ...WORLD,
    to: "play/world/walking.ts",
    as: "functions",
    about: `/**
 * One step on foot: on the street, in the water and in a shop, and everything that somebody can stand against. Which way they want to go:
 * \`pace.ts\`. Who drives into them: \`falling.ts\`. No screen.
 */`,
    names: ["walk", "around"],
    outside: [],
    stays: { around: "" },
    head: "  // --- On foot: see `world/walking.ts` ---",
    others: [
      ...USUAL,
      [
        "walk",
        "play/travel.ts",
        "const free = now.walk.onPlatform(station, floor, me.x, me.y);",
        "the ways through a station, and no step of a player",
      ],
    ],
  },
};
