/** What kind of place a shop is, in plain words. The names are jokes, so this says what you walk into. */
import type { HotelStyle } from "./hotelsite";
import type { Unit } from "./units";

/** The words, and the shops they are for by their `id`. */
const SORTS: Record<string, string> = {
  "Gun shop": "guns",
  "Army surplus": "surplus",
  Supermarket: "supermarket traitorjoes allibi aheist",
  "Corner shop": "corner sevenish milkbar",
  "Petrol station": "gas shellshock",
  "Fried chicken": "chicken crimefried",
  "Charcoal chicken": "charcoal periperi oportunist",
  "Burger place": "burger mcfelon burglarking",
  Pizzeria: "pizza pizzaheist dominoffs pizzeria",
  "Wraps and tacos": "wraps tacocell chipilfer",
  Sandwiches: "shankway deli banhmi threat",
  "Noodle bar": "noodles wagamugger wokrobbers pho laksa",
  "Coffee house": "coffee starcrooks",
  Cafe: "cafe",
  Bakery: "bakery hotbread dreggs cinnabonded",
  "Doughnut shop": "duckindonuts",
  "Ice cream parlour": "icecream baskinrobbery",
  "Bubble tea": "bubbletea",
  "Brunch cafe": "brunch greasy",
  Bar: "bar",
  Pub: "pub",
  Diner: "diner wafflehouse",
  "Chinese takeaway": "pandaescapes",
  "Discount store": "aimless crimark kmarked",
  "Everything store": "easytarget haulmart argues classy",
  "Warehouse club": "club costcon",
  "Furniture store": "furniture idea lewisfuton",
  "Department store": "department maces caughton suspects hematoma",
  "Clothes shop": "fashion zarrested",
  "Shoe shop": "shoes footlooter",
  "Second-hand shop": "thrift",
  Pharmacy: "drugs walgreeds cahoots taketwo",
  "Bottle shop": "liquor totalwhine danmurkys liquidland bwf bottleo",
  "Pawn shop": "pawn owedear",
  Jeweller: "jeweller stiffany cartelier",
  "Watch shop": "rollaxe",
  "Electronics store": "electronics bestbye hifib mediamarked hurrys",
  "Hardware store": "hardware homedespot bunglings hornbraak bqueue purloins lowlifes",
  "Car parts": "carparts autozoned",
  Barber: "barber",
  "Tattoo studio": "tattoo",
  Laundrette: "laundry",
  "Toy shop": "toys toyswereus",
  "Pet shop": "pets petsmirk",
  "Video rental": "video blockbusted",
  "Sports shop": "nickd adidont noshorts",
  "Computer store": "crabapple",
  "Fish and chips": "fishchips",
  "Kebab shop": "kebab",
  "Pie shop": "pies",
  "Dumpling house": "dumplings",
  "Curry house": "curry naan",
  Taqueria: "taqueria",
  Smokehouse: "smokehouse",
  Trattoria: "pasta",
  Taverna: "taverna",
  "Sushi bar": "sushi",
  "Sushi train": "sushitrain roundtrip",
  "Designer fashion":
    "grouchi pradont charnel hermess versnatchy blurryberry dire bailencia lootboutin armedani",
  Streetwear: "subprime",
  "Band shirts": "lukewarm",
  "Snack wall": "fleebo",
  "Coffee shop, the other kind": "jointaccount highcourt potluck",
  "Game shop": "easybe gamestopped pixelpolder",
  "Pop culture shop": "forgottenplanet",
  "Public toilet": "toilet",
  "Back-door sale": "offatruck",
  "Hidden bar": "blindeye",
  "Backroom doctor": "drmaybe",
  "Post office": "postnix astraypost postoffence",
  Newsagent: "badnews",
};

/** The rest is in here because it has a word of its own for one shop only. */
const ALONE: Record<string, string> = {
  plaque: "Dentist",
  pressed: "Dry cleaner",
  lawsuits: "Suit shop",
  snitch: "Phone shop",
  renting: "Estate agent",
  onion: "Money transfer",
  lastwill: "Funeral parlour",
  flightrisk: "Travel agent",
  nails: "Nail studio",
  specs: "Optician",
  cleaver: "Butcher",
  gillty: "Fishmonger",
  bruised: "Greengrocer",
  flowers: "Florist",
  bridal: "Bridal shop",
  costumes: "Costume shop",
  rapsheet: "Music shop",
  ripcurfew: "Surf shop",
  souvenirs: "Souvenir shop",
  vapes: "Vape shop",
  impoundland: "Pound shop",
  fugitives: "Camping and boats",
  fabrics: "Fabric shop",
  wrecks: "Office supplies",
  bodybags: "Soap and candles",
  forensics: "Make-up store",
  crimesnoble: "Bookshop",
  notyours: "Bicycle shop",
  menace: "Fine dining",
  vandal: "French restaurant",
  broiler: "Steakhouse",
  shellfish: "Seafood restaurant",
  tapas: "Tapas bar",
  grilling: "Korean barbecue",
  thai: "Thai restaurant",
  hummus: "Middle Eastern kitchen",
  injera: "Ethiopian restaurant",
  nasi: "Indonesian kitchen",
  roti: "Caribbean kitchen",
  pancakes: "Pancake house",
  buffet: "All-you-can-eat buffet",
  beanframed: "Vegan kitchen",
  fondue: "Fondue restaurant",
  salads: "Salad bar",
  roasts: "Carvery",
  spuds: "Potato shop",
  seoul: "Korean fried chicken",
};
/** These come in styles, with a word for each. */
const NIGHT: Record<string, string> = {
  Arcade:
    "joystickup confess tokeneffort prizesuspect tickettolie scorelosers pennydropped pushover tuppence catch evidencecrane grabbed",
  "Bar with games": "pints reloaded",
  "Backroom gambling": "bookclub foldsons fruitcellar",
  "Slot hall": "lemons mattress slotsdark",
  Casino: "riggedmoon fulllouse goldencuff",
  "Grand casino": "embezzagio venalian launderedpalm",
  "Strip club": "dentedpole toobroke dropped tassels legalbriefs chezregret",
  "Gentlemen's club": "subpoena undisclosed",
  Nightclub: "bailroom disturbing resisting",
};

const known = new Map<string, string>(Object.entries(ALONE));
for (const list of [SORTS, NIGHT]) {
  for (const [sort, ids] of Object.entries(list))
    for (const id of ids.split(" ")) known.set(id, sort);
}

const HOTELS: Record<HotelStyle, string> = {
  motel: "Motel",
  budget: "Hotel",
  resort: "Resort",
  grand: "Grand hotel",
  pods: "Capsule hotel",
};

/** Null for one nobody gave a word. A test sees to it that there is none. */
export function sortOf({ kind, mall }: Pick<Unit, "kind" | "mall">): string | null {
  if (mall?.hotel) return HOTELS[mall.hotel.site.style];
  return mall ? "Shopping mall" : (known.get(kind.id) ?? null);
}
export const SORTED: ReadonlySet<string> = new Set(known.keys());
