// The sections of `play/indoors.ts` that `part-out.mjs` moves. What is in a plan: the top of that file. Part H11 owns this one.
//
// In this order: each part is made behind the one before it. Most of `through` is for the tests of the screen, that put another answer over
// a player: `is({ seat })`.
import { HELPERS, PLAYERS } from "./part-others.mjs";

const USUAL = [...HELPERS, ...PLAYERS];
const OF_INDOORS = { from: "play/indoors.ts", of: "Indoors", outside: [], others: USUAL };

export const PLANS = {
  holes: {
    ...OF_INDOORS,
    to: "play/indoors/holes.ts",
    part: "Holes",
    about: `/**
 * A shop that somebody drove into, or that they aim a gun into from the street: it is a part of the street then. And what the people
 * in a shop hear, see and smell of what bangs and burns. No screen. See docs/crime-or-die/driving-in.md.
 */`,
    field: "holes",
    after: "last",
    says: "/** The shop that is open to the street here, and what they notice of the street in every shop close by. */",
    names: [
      ...["hole", "broken", "peep", "letsOut", "booms", "hearsOf", "smelled", "smells"],
      ...["aimed", "glance", "looksInto"],
    ],
    outside: ["[NEAR_HOLE, FAR_HOLE]", "[GLANCES, STAYS_OPEN]", "[HEARD, SMELLS]"],
    heads: ["When something bangs or burns (feedback 342)"],
    stays: { hole: { reads: "Inside | null" }, peep: "", booms: "", hearsOf: "" },
    head: "  // --- A shop that is open to the street, and what they hear in there: see `indoors/holes.ts` ---",
  },
  windows: {
    ...OF_INDOORS,
    to: "play/indoors/windows.ts",
    as: "functions",
    about: "/** Shop windows that break. No screen. */",
    names: ["cracks"],
    stays: { cracks: "" },
    head: "  // --- Shop windows: see `indoors/windows.ts` ---",
  },
  rooms: {
    ...OF_INDOORS,
    to: "play/indoors/rooms.ts",
    part: "Rooms",
    about: `/**
 * The rooms of a hotel: one that they rent, a door that they kick in or pick, and what they find in there. How long that takes and what
 * it gives is in \`burglary.ts\`. No screen.
 */`,
    field: "rooms",
    after: "holes",
    says: "/** The rooms of a hotel that are open for them, and the one they break into. */",
    names: [
      ...["keys", "rented", "kick", "rent", "unlock", "force", "opensDoor"],
      ...["breaking", "breakHere", "breaks", "haul", "hauled"],
    ],
    outside: ["KICK", "hotelKey"],
    heads: ["Breaking into a room of a hotel: see `burglary.ts`"],
    stays: {
      ...{ keys: { reads: 'Rooms["keys"]' }, kick: "number", force: "" },
      ...{ breaking: 'Rooms["breaking"]', breakHere: "", breaks: "" },
      ...{ haul: 'Rooms["haul"]', hauled: { takes: ["haul"] } },
    },
    through: ["breaking", "breakHere", "haul"],
    head: "  // --- Hotels: see `indoors/rooms.ts` ---",
  },
  lifts: {
    ...OF_INDOORS,
    to: "play/indoors/lifts.ts",
    part: "Lifts",
    about:
      "/** From one floor to another: the lift of a high building, the escalators of a mall, and stairs. No screen. */",
    field: "lifts",
    after: "rooms",
    says: "/** The lift or the escalator they are on. */",
    names: ["hoist", "floorsHere", "goTo", "hoisted", "ride", "lifting", "carry", "between"],
    heads: ["Malls"],
    stays: {
      ...{ hoist: 'Lifts["hoist"]', hoisted: "", ride: "", lifting: 'Lifts["lifting"]' },
      ...{ carry: "", between: "" },
    },
    // Tests lay one of these over a player with `play/testwhen.ts`, to ask what they can do meanwhile.
    through: ["hoist", "lifting"],
    head: "  // --- Lifts and escalators: see `indoors/lifts.ts` ---",
  },
  welcome: {
    ...OF_INDOORS,
    to: "play/indoors/welcome.ts",
    part: "Welcome",
    about:
      "/** Whether a shop wants them: a door that stays shut for them, and a till where they get nothing. No screen. */",
    field: "welcome",
    after: "lifts",
    says: "/** Why a door or a till is not for them now. */",
    names: ["refused", "refuses", "because", "turnsAway", "unwanted", "atWaryTeller", "atShutTill"],
    outside: ["REFUSED"],
    stays: { refuses: "", turnsAway: "", unwanted: "" },
    through: ["unwanted"],
    others: [
      ...USUAL,
      [
        "refused",
        "session.ts",
        "mine.refused = refused;",
        "what a device of the shared package may not send, and no player",
      ],
    ],
    head: "  // --- Doors that stay shut for them: see `indoors/welcome.ts` ---",
  },
  tellers: {
    ...OF_INDOORS,
    to: "play/indoors/tellers.ts",
    as: "functions",
    about: "/** At the teller of a bank, or at the pig of a safehouse. No screen. */",
    names: ["teller", "deposit"],
    stays: { teller: "", deposit: "" },
    head: "  // --- Banks: see `indoors/tellers.ts` ---",
  },
  gates: {
    ...OF_INDOORS,
    to: "play/indoors/gates.ts",
    as: "functions",
    about:
      "/** The big door of a warehouse, that somebody opens from inside by its chain. No screen. */",
    names: ["gateHere", "openGate"],
    outside: ["CHAIN"],
    stays: { gateHere: "", openGate: "" },
    head: "  // --- Warehouses: see `indoors/gates.ts` ---",
  },
  playing: {
    ...OF_INDOORS,
    to: "play/indoors/playing.ts",
    part: "Playing",
    about: `/**
 * In a casino or an arcade: on a stool at a table or a machine, what they see from behind the dealer, and how they are thrown out. The
 * games themselves are in \`casino/\`. No screen.
 */`,
    field: "plays",
    after: "welcome",
    says: "/** The stool they sit on to play, and whether the house still wants them. */",
    names: [
      ...["seat", "gameHere", "play", "table", "bet", "throwDice", "getUpFromTable", "leaveTable"],
      ...["watched", "cough", "flung", "evicted", "keepsOut", "makesRoom", "playing"],
    ],
    outside: ["[STOOL, NOBODY]", "[FLUNG, TOLD_WHY]"],
    stays: {
      ...{ seat: 'Playing["seat"]', gameHere: "", play: "", table: "", bet: "" },
      ...{ throwDice: "", getUpFromTable: "", leaveTable: "", watched: "", cough: "" },
      ...{ evicted: "", keepsOut: "", makesRoom: "", playing: "" },
    },
    through: ["seat", "table", "getUpFromTable", "watched", "evicted"],
    head: "  // --- Casinos: see `indoors/playing.ts` ---",
  },
  care: {
    ...OF_INDOORS,
    to: "play/indoors/care.ts",
    part: "Care",
    about:
      "/** In a hospital or a cell: the bed they lie in, how they get better, and how they get out again. No screen. */",
    field: "care",
    after: "plays",
    says: "/** The bed they lie in, and what they wear there. */",
    names: [
      ...["inBed", "gown", "canBePatched", "lieDown", "rest", "getOutOfBed", "discharge"],
      "wakeIn",
    ],
    outside: ["DROWSY", "CARE"],
    stays: {
      ...{ inBed: 'Care["inBed"]', gown: 'Care["gown"]', rest: { takes: ["wish"] } },
      ...{ getOutOfBed: "", discharge: "", wakeIn: "" },
    },
    // `rest`: the view has one too, that is a drawing of the inside of a shop. Nobody puts another one over a player.
    through: ["inBed", "gown", "getOutOfBed", "rest"],
    head: "  // --- Hospitals: see `indoors/care.ts` ---",
  },
  buildings: {
    ...OF_INDOORS,
    to: "play/indoors/buildings.ts",
    as: "functions",
    about: `/**
 * Every shop and building of the city that somebody can ask the way to, the closest first, and how they are put before its door at once.
 * What was worked out for that stays on \`Indoors\`. No screen.
 */`,
    names: [
      ...["banks", "civics", "hospitals", "stations", "prisons", "towers", "malls", "dens"],
      ...["warehouses", "hotels", "send", "mallDoor", "visitMall", "open", "explore"],
      ...["closestShop", "shopDoor", "visit", "cartSpot", "visitCart"],
    ],
    stays: {
      // `towers`: only `play/hotels.test.ts` asks for it, through a cast.
      ...{ banks: "", hospitals: "", stations: "", prisons: "", towers: "", malls: "", dens: "" },
      ...{ warehouses: "", hotels: "", send: "", mallDoor: "", visitMall: "", open: "" },
      ...{ explore: "", shopDoor: "", visit: "", cartSpot: "", visitCart: "" },
    },
    // `stations`: a test of the police puts another one in its place.
    through: ["send", "stations"],
    head: "  // --- To try things: straight to a door. See `indoors/buildings.ts` ---",
  },
  home: {
    ...OF_INDOORS,
    to: "play/indoors/home.ts",
    as: "functions",
    about:
      "/** In a safehouse: how they come home, and what they do before the things in there. And who has a job for them. No screen. */",
    names: ["comeHome", "goesInto", "waitsAtGo", "canRead", "reads", "offers", "talks"],
    stays: {
      ...{ comeHome: "", goesInto: "", waitsAtGo: "", canRead: "", reads: "", offers: "" },
      talks: "",
    },
    // `goesInto`: a test of the water door puts another one over a player.
    through: ["goesInto"],
    head: "  // --- Safehouses, and who has a job: see `indoors/home.ts` ---",
  },
  selling: {
    ...OF_INDOORS,
    to: "play/indoors/selling.ts",
    part: "Selling",
    about: `/**
 * What somebody can buy where they are: at a till, a rack, a food cart, a stall in a station, a free sample, a bed or a place in the
 * garage. What they do with it is in \`buying.ts\`. No screen.
 */`,
    field: "sells",
    // Right above the section, so `samples` is made where it was.
    after: "whereabouts",
    says: "/** What they can buy where they are. */",
    names: [
      ...["place", "vendor", "cart", "theirs", "buyer", "samples", "offer", "forThem"],
      ...["offered", "isNew", "bay"],
    ],
    outside: ["REACH", "LATER", "AT_STALL", "PATCHED"],
    stays: { place: "", cart: "", buyer: "", offer: "" },
    through: ["place", "offer"],
    others: [
      ...USUAL,
      [
        "cart",
        "play/town.ts",
        'if (!this.flow.carts.smashed.has(key)) this.rubble(by, "cart", SMASHED.cart, x, y);',
        "what is left of a food cart on the street, and no name of a player",
      ],
      [
        "offered",
        "scenes/door.ts",
        '[World, "offered"],',
        "in which map of a player the order says nothing. `MOVED` shows it on the player still, so this line stays",
      ],
    ],
    head: "  // --- What is for sale: see `indoors/selling.ts` ---",
  },
  buying: {
    ...OF_INDOORS,
    to: "play/indoors/buying.ts",
    part: "Buying",
    about:
      "/** What they buy, the colour they pick for it, and what it does for them. What is for sale is in `selling.ts`. No screen. */",
    field: "buys",
    after: "sells",
    says: "/** What they pick the colour of, and what they buy. */",
    names: ["picks", "fitting", "wears", "putsBack", "buy", "newPaint"],
    outside: ["AWAKE", "Arms", "isArms"],
    stays: { fitting: "", wears: "", putsBack: "", buy: "" },
    through: ["fitting", "buy"],
    head: "  // --- Buying: see `indoors/buying.ts` ---",
  },
};
