/**
 * Every setting of the map, once. The panels, the link, "Surprise me" and the generator all read
 * this list, so a new setting is one new entry here plus the code that uses it.
 */
import { LINE_FLOORS } from "./linefloors";

export type Value = number | string | boolean;
export type Settings = Record<string, Value>;

interface Base {
  /** Also its name in the link, so it is written out in full. */
  name: string;
  label: string;
  group: string;
  hint?: string;
}
export interface NumberSetting extends Base {
  kind: "number";
  value: number;
  /** What the slider covers: the range that gives a normal city. */
  low: number;
  high: number;
  /** What the number box accepts: as wild as the generator can take. */
  min: number;
  max: number;
  step: number;
  unit?: string;
  /** The slider moves in ever bigger steps. For amounts from a few to very many. */
  curve?: boolean;
}
export interface ChoiceSetting extends Base {
  kind: "choice";
  value: string;
  options: { value: string; label: string }[];
  /** Values that depend on the map, so they cannot be in the list. `pattern` is a regular expression. */
  more?: { pattern: string; example: string; label: string };
}
export interface ToggleSetting extends Base {
  kind: "toggle";
  value: boolean;
}
export interface TextSetting extends Base {
  kind: "text";
  value: string;
}
export type Setting = NumberSetting | ChoiceSetting | ToggleSetting | TextSetting;

/** The zones, in the order of the zone numbers the map stores. */
export const ZONES = [
  "downtown",
  "waterfront",
  "rich-side",
  "poor-side",
  "suburbs",
  "industry",
  "leisure-coast",
  "countryside",
  "parks",
  "airport",
  "ultra-rich",
] as const;
export type ZoneName = (typeof ZONES)[number];
export const PARKS = 8;
/** Not shared out like the other zones: `airport.ts` picks its place. */
export const AIRPORT = 9;
/** Neither is this one: it is the rich island, and only that (row 502). See `richisland.ts`. */
export const ULTRA = 10;
export const SUBURBS = 4;

export const ZONE_LABELS: Record<ZoneName, string> = {
  downtown: "Downtown",
  waterfront: "Old waterfront",
  "rich-side": "Rich side",
  "poor-side": "Poor side",
  suburbs: "Suburbs",
  industry: "Industry and port",
  "leisure-coast": "Leisure coast",
  countryside: "Countryside",
  parks: "Parks",
  airport: "Airport",
  "ultra-rich": "Ultra rich side",
};

type Extra = Partial<Pick<NumberSetting, "unit" | "hint" | "curve">>;

function num(
  group: string,
  name: string,
  label: string,
  value: number,
  [low, high]: [number, number],
  [min, max]: [number, number],
  step: number,
  extra: Extra = {},
): NumberSetting {
  return { kind: "number", group, name, label, value, low, high, min, max, step, ...extra };
}

/** Starting values per zone, from docs/crime-or-die/map.md section 1. */
type Shared = Exclude<ZoneName, "airport" | "ultra-rich">;
const isShared = (zone: ZoneName): zone is Shared => zone !== "airport" && zone !== "ultra-rich";
const ZONE_START: Record<Shared, number[]> = {
  // share, floors min, floors max, block depth, block length, lot width, lot depth, cover, setback,
  // alleys between lots, empty, alley behind the lots, hidden courts
  downtown: [6, 10, 60, 112, 155, 56, 52, 92, 0, 45, 3, 45, 14],
  waterfront: [4, 3, 8, 110, 130, 46, 52, 75, 0, 45, 5, 40, 10],
  "rich-side": [10, 4, 10, 112, 185, 52, 52, 55, 4, 25, 3, 15, 4],
  "poor-side": [12, 3, 6, 110, 150, 44, 52, 66, 0, 55, 4, 50, 16],
  suburbs: [0, 1, 2, 112, 230, 40, 52, 26, 9, 10, 4, 10, 2],
  industry: [14, 1, 3, 250, 320, 120, 118, 50, 14, 0, 10, 0, 0],
  "leisure-coast": [7, 2, 8, 110, 170, 58, 52, 55, 3, 40, 5, 25, 5],
  countryside: [7, 1, 2, 460, 620, 150, 150, 6, 24, 0, 45, 0, 0],
  parks: [8, 0, 0, 380, 420, 0, 0, 0, 0, 0, 0, 0, 0],
};

/** What kinds of park there are, and what is in them. The numbers are compared with each other. */
const PARK_SETTINGS: Setting[] = (
  [
    ["sports-parks", "Sports parks", 35],
    ["walking-parks", "Walking parks", 35],
    ["forest-parks", "Forest parks", 30],
  ] as const
).map(([name, label, value]) =>
  num("Parks", name, label, value, [0, 100], [0, 100], 1, {
    hint: "How many, compared with the other kinds of park",
  }),
);

/** Per sport: how many sports parks have it, and the least and the most in one park. */
const SPORT_SETTINGS: Setting[] = (
  [
    ["football-fields", "Football", "football fields", 75, 1, 2, 8],
    ["baseball-fields", "Baseball", "baseball fields", 40, 1, 2, 8],
    ["basketball-courts", "Basketball", "basketball courts", 60, 2, 4, 12],
    ["tennis-courts", "Tennis", "tennis courts", 40, 2, 6, 16],
  ] as const
).flatMap(([name, sport, fields, parks, least, most, high]) => [
  num("Sports parks", name, `Parks with ${fields}`, parks, [0, 100], [0, 100], 1, {
    unit: "%",
    hint: "Of all sports parks. Downtown gets more courts, the suburbs more baseball",
  }),
  num("Sports parks", `${name}-min`, `${sport}: least in one park`, least, [0, high], [0, 200], 1),
  num("Sports parks", `${name}-max`, `${sport}: most in one park`, most, [0, high], [0, 200], 1, {
    hint: "A park never gets more than fit",
  }),
]);
SPORT_SETTINGS.push(
  num("Sports parks", "sports-park-grass", "Grass and trees that stay", 45, [0, 90], [0, 100], 1, {
    unit: "%",
    hint: "The part of a sports park that is left open, whatever the numbers above say",
  }),
  ...(
    [
      ["running-tracks", "Big parks with a running track", 35],
      ["playgrounds", "Parks with a playground", 70],
      ["skateparks", "Parks with a skatepark", 45],
    ] as const
  ).map(([name, label, value]) =>
    num("Sports parks", name, label, value, [0, 100], [0, 100], 1, { unit: "%" }),
  ),
);

const wild = (name: string, label: string, value: number, hint?: string) =>
  num(ZONE_LABELS.countryside, `wild-${name}`, label, value, [0, 100], [0, 100], 5, {
    hint: hint ?? "How much of it, compared with the others. 0 leaves it out",
  });
/** What the countryside is used for. The lots and buildings of the zone are for small farms. */
const FARM_SETTINGS: Setting[] = [
  num(ZONE_LABELS.countryside, "wild-share", "Wild land", 45, [0, 100], [0, 100], 5, {
    unit: "%",
    hint: "How much of the countryside is nature. The rest is farms. 0% has no nature",
  }),
  {
    kind: "choice",
    group: ZONE_LABELS.countryside,
    name: "wild-climate",
    label: "Climate",
    value: "mixed",
    options: [
      { value: "mixed", label: "Another one on every island" },
      { value: "green", label: "Green: grass, woods and marsh" },
      { value: "mild", label: "Mild: green, with some savannah and bush" },
      { value: "dry", label: "Dry: savannah, bush and desert" },
      { value: "all", label: "Everything, from marsh to desert" },
    ],
    hint: "Neighbours always fit: a marsh never lies beside a desert",
  },
  wild("grassland", "Grassland", 25),
  wild("woodland", "Woodland", 25),
  wild("wetland", "Wetland", 12),
  wild("savannah", "Savannah", 15),
  wild("bushland", "Bushland", 18),
  wild("desert", "Desert", 20),
  {
    kind: "choice",
    group: ZONE_LABELS.countryside,
    name: "desert-kind",
    label: "Kind of desert",
    value: "mixed",
    options: [
      { value: "mixed", label: "Another one on every island" },
      { value: "sandy", label: "Golden dunes" },
      { value: "red", label: "Red sand and rocks" },
    ],
  },
  {
    kind: "choice",
    group: ZONE_LABELS.countryside,
    name: "farmland",
    label: "Farmland",
    value: "mixed",
    options: [
      { value: "mixed", label: "A different kind per block" },
      { value: "open", label: "Big open fields" },
      { value: "hedges", label: "Smaller fields with hedges" },
      { value: "strips", label: "Long strips with ditches" },
      { value: "fruit", label: "Orchards, vines and greenhouses" },
      { value: "small", label: "Many small farms" },
    ],
  },
  num(ZONE_LABELS.countryside, "field-width", "Width of a field", 190, [80, 500], [30, 5000], 5, {
    unit: "m",
    hint: "In big open fields. The other kinds of farmland get smaller ones",
  }),
  num(ZONE_LABELS.countryside, "farms", "Blocks with a farm", 42, [0, 100], [0, 100], 1, {
    unit: "%",
    hint: "At 0% it is all land, without one house. Small farms and hills do not listen to this",
  }),
  num(
    ZONE_LABELS.countryside,
    "farm-tracks",
    "Blocks with a dirt track",
    70,
    [0, 100],
    [0, 100],
    1,
    {
      unit: "%",
      hint: "From road to road, straight through the fields",
    },
  ),
];

function zoneSettings(zone: Shared): Setting[] {
  const v = ZONE_START[zone];
  const at = (i: number) => v[i] as number;
  const g = ZONE_LABELS[zone];
  const out: Setting[] = [];
  if (zone !== "suburbs") {
    out.push(
      num(g, `${zone}-share`, "Share of the land", at(0), [0, 40], [0, 100], 1, { unit: "%" }),
    );
  }
  if (zone === "downtown") {
    out.push(
      {
        kind: "choice",
        group: g,
        name: "downtown-place",
        label: "Where it lies",
        value: "mixed",
        options: [
          { value: "mixed", label: "Another place per island" },
          { value: "centre", label: "In the centre" },
          { value: "harbour", label: "At the harbour" },
          { value: "north", label: "At the top" },
          { value: "east", label: "On the right" },
          { value: "south", label: "At the bottom" },
          { value: "west", label: "On the left" },
        ],
        hint: "The roads and the other areas grow round it",
      },
      num(g, "downtown-away", "How far from the centre", 52, [20, 70], [0, 78], 2, {
        unit: "%",
        hint: "Of the way to the coast. Not used when it lies in the centre",
      }),
      {
        kind: "choice",
        group: g,
        name: "more-centres",
        label: "More cities and towns",
        value: "mixed",
        options: [
          { value: "mixed", label: "Another mix per island" },
          { value: "none", label: "None, one city per island" },
          { value: "towns", label: "One or two towns" },
          { value: "city", label: "A second city" },
          { value: "both", label: "A second city and a town" },
        ],
        hint: "Only on islands that are big enough, with open land in between and a highway that joins them",
      },
    );
  }
  const open = zone === "countryside" ? 2 : 1;
  out.push(
    num(g, `${zone}-block-depth`, "Block depth", at(3), [60, 400 * open], [20, 5000], 1, {
      unit: "m",
    }),
    num(g, `${zone}-block-length`, "Block length", at(4), [60, 500 * open], [20, 5000], 1, {
      unit: "m",
    }),
  );
  if (zone === "countryside") out.push(...FARM_SETTINGS);
  if (zone === "parks") {
    return out.concat(
      PARK_SETTINGS,
      num(g, "park-path-width", "Path width", 3.5, [1.5, 10], [0.5, 80], 0.5, { unit: "m" }),
      SPORT_SETTINGS,
    );
  }
  return out.concat(
    num(g, `${zone}-floors-min`, "Lowest building", at(1), [1, 40], [1, 1000], 1, {
      unit: "floors",
    }),
    num(g, `${zone}-floors-max`, "Highest building", at(2), [1, 100], [1, 1000], 1, {
      unit: "floors",
    }),
    num(g, `${zone}-lot-width`, "Lot width", at(5), [15, 200], [6, 2000], 1, { unit: "m" }),
    num(g, `${zone}-lot-depth`, "Lot depth", at(6), [15, 200], [6, 2000], 1, { unit: "m" }),
    num(g, `${zone}-building-cover`, "Lot covered by building", at(7), [5, 100], [1, 100], 1, {
      unit: "%",
    }),
    num(g, `${zone}-front-garden`, "Building set back", at(8), [0, 30], [0, 500], 1, { unit: "m" }),
    num(g, `${zone}-alleys`, "Alleys between lots", at(9), [0, 100], [0, 100], 1, {
      unit: "%",
      hint: "From street to street, straight through the block",
    }),
    num(g, `${zone}-back-alleys`, "Alleys behind the lots", at(11), [0, 100], [0, 100], 1, {
      unit: "%",
      hint: "Along the middle of the block, the other way round",
    }),
    num(g, `${zone}-courts`, "Hidden courts", at(12), [0, 60], [0, 100], 1, {
      unit: "%",
      hint: "Blocks with a small open spot inside, reached by an alley",
    }),
    num(g, `${zone}-empty-lots`, "Empty lots", at(10), [0, 60], [0, 100], 1, { unit: "%" }),
  );
}

const many = (
  name: string,
  label: string,
  value: number,
  high: number,
  group = "Street things",
): Setting =>
  num(group, name, label, value, [0, high], [0, 100_000_000], 1, {
    curve: true,
    hint: "On the whole map",
  });

/** A side of the island, or leave it to the dice. */
const side = (group: string, name: string, label: string, free: string): Setting => ({
  kind: "choice",
  group,
  name,
  label,
  value: "any",
  options: [
    { value: "any", label: free },
    { value: "north", label: "North" },
    { value: "east", label: "East" },
    { value: "south", label: "South" },
    { value: "west", label: "West" },
  ],
});

/** Everything that decides what the map IS. Changing one of these needs Regenerate. */
export const MAP_SETTINGS: Setting[] = [
  { kind: "text", group: "Islands", name: "seed", label: "Seed", value: "dusk-4821" },
  num("Islands", "island-count", "Islands", 3, [1, 12], [1, 400], 1),
  num("Islands", "hub-size", "Main island", 5.5, [1, 10], [0.4, 60], 0.1, { unit: "km" }),
  num("Islands", "island-size-min", "Other islands, smallest", 3.5, [0.5, 8], [0.3, 60], 0.1, {
    unit: "km",
  }),
  num("Islands", "island-size-max", "Other islands, biggest", 4.6, [0.5, 8], [0.3, 60], 0.1, {
    unit: "km",
  }),
  num("Islands", "water-between", "Water between islands", 1000, [100, 3000], [20, 50_000], 10, {
    unit: "m",
  }),
  {
    kind: "choice",
    group: "Islands",
    name: "island-layout",
    label: "How the islands lie",
    value: "around",
    options: [
      { value: "around", label: "Around the main island" },
      { value: "row", label: "In a row, main island in the middle" },
      { value: "chain", label: "In a row, main island at the end" },
    ],
  },
  num("Islands", "island-row-direction", "Direction of the row", 0, [0, 360], [0, 360], 5, {
    unit: "°",
    hint: "0 runs to the east, 90 to the south",
  }),
  {
    kind: "toggle",
    group: "Islands",
    name: "same-direction",
    label: "All stretched the same way",
    value: false,
  },
  num("Islands", "island-direction", "Stretched in this direction", 0, [0, 180], [0, 360], 5, {
    unit: "°",
    hint: "0 is north to south, 90 is west to east",
  }),
  num("Islands", "islet-count", "Islets", 2, [0, 12], [0, 300], 1, {
    hint: "Tiny islands with one use each, such as villas or a park",
  }),
  num("Islands", "islet-size", "Islet size", 0.6, [0.3, 1.5], [0.2, 10], 0.05, { unit: "km" }),
  num("Islands", "bridges-per-link", "Bridges to each island", 2, [0, 5], [0, 16], 1),
  num("Islands", "bridge-width", "Bridge width", 24, [8, 60], [4, 300], 1, { unit: "m" }),
  {
    kind: "choice",
    group: "Islands",
    name: "bridge-design",
    label: "Bridge design",
    value: "mixed",
    options: [
      { value: "mixed", label: "A different one each time" },
      { value: "suspension", label: "Suspension bridge" },
      { value: "cable-stayed", label: "Cable-stayed bridge" },
      { value: "arch", label: "Arch bridge" },
      { value: "truss", label: "Steel truss bridge" },
      { value: "lift", label: "Lift bridge" },
      { value: "causeway", label: "Low causeway" },
    ],
  },

  {
    kind: "choice",
    group: "Islands without a bridge",
    name: "boat-islands",
    label: "Ultra rich side",
    value: "two",
    hint: "Mansions, a golf course and a casino. The ferry is the only way in",
    options: [
      { value: "two", label: "On an island of its own" },
      { value: "none", label: "None" },
    ],
  },
  num(
    "Islands without a bridge",
    "rich-island-size",
    "Size of that island",
    2.2,
    [1.2, 4],
    [0.9, 12],
    0.1,
    { unit: "km", hint: "About. It differs a bit from city to city" },
  ),
  {
    kind: "toggle",
    group: "Islands without a bridge",
    name: "nature-island",
    label: "Nature island",
    value: true,
    hint: "A car park at the ferry, and from there everything is on foot",
  },
  num(
    "Islands without a bridge",
    "nature-island-size",
    "Size of the nature island",
    1.4,
    [0.7, 3],
    [0.5, 12],
    0.1,
    { unit: "km", hint: "About. It differs a bit from city to city" },
  ),
  {
    kind: "toggle",
    group: "Islands without a bridge",
    name: "prison-island",
    label: "Prison island",
    value: true,
    hint: "A prison behind a wall, with a ferry for people on foot",
  },
  num(
    "Islands without a bridge",
    "prison-island-size",
    "Size of the prison island",
    0.5,
    [0.4, 1.5],
    [0.4, 6],
    0.1,
    { unit: "km", hint: "About. It differs a bit from city to city" },
  ),
  num(
    "Islands without a bridge",
    "boat-islands-water",
    "Water round them",
    700,
    [300, 3000],
    [200, 50_000],
    10,
    { unit: "m" },
  ),

  num("Coast", "coast-stretch", "Stretched", 25, [0, 60], [0, 85], 1, { unit: "%" }),
  num("Coast", "coast-lobes", "Bulges", 4, [2, 9], [2, 60], 1),
  num("Coast", "coast-lobe-size", "Bulge size", 14, [0, 40], [0, 90], 1, { unit: "%" }),
  num("Coast", "coast-roughness", "Rough edge", 7, [0, 25], [0, 60], 1, { unit: "%" }),
  num("Coast", "coast-wildness", "Bays and points", 100, [0, 200], [0, 500], 5, {
    unit: "%",
    hint: "At 0% the water follows the outline of the island",
  }),
  num("Coast", "coast-park-width", "Green between road and sea", 105, [30, 300], [10, 2000], 5, {
    unit: "m",
  }),
  num("Coast", "cliff-height", "Height of the cliffs", 20, [4, 45], [0, 60], 1, { unit: "m" }),
  ...(
    [
      ["park-coast", "Green shore with coves", 34],
      ["cliff-coast", "Cliffs", 24],
      ["sea-wall-coast", "Sea wall", 16],
      ["rocky-coast", "Rock bank", 14],
      ["marsh-coast", "Marsh", 12],
    ] as const
  ).map(([name, label, value]) =>
    num("Coast", name, label, value, [0, 100], [0, 100], 1, {
      hint: "How much, compared with the others. Harbour and beach are taken off first",
    }),
  ),

  num("Beach", "beach-coast", "Coast that is beach", 24, [0, 60], [0, 100], 1, { unit: "%" }),
  side("Beach", "beach-side", "Beach side", "Across from the harbour"),
  num("Beach", "beach-width", "Beach width", 55, [15, 160], [0, 1500], 5, { unit: "m" }),
  num("Beach", "beach-life", "Towels and parasols", 100, [0, 300], [0, 3000], 5, { unit: "%" }),
  num("Beach", "piers", "Small piers on each island", 1, [0, 4], [0, 60], 1),
  num("Beach", "funfair-piers", "Funfair piers on each island", 1, [0, 3], [0, 40], 1, {
    hint: "A big pier with a roller coaster, a wheel and arcades",
  }),
  num("Beach", "funfair-pier-length", "Funfair pier length", 380, [150, 800], [80, 5000], 10, {
    unit: "m",
  }),
  num("Beach", "marinas", "Marinas on each island", 1, [0, 4], [0, 60], 1),

  num("Harbour", "harbour-coast", "Coast that is harbour", 20, [0, 60], [0, 100], 1, { unit: "%" }),
  side("Harbour", "harbour-side", "Harbour side", "Anywhere"),
  num("Harbour", "harbour-depth", "Harbour bay, how deep", 22, [0, 50], [0, 80], 1, { unit: "%" }),
  num("Harbour", "harbour-width", "Harbour bay, how wide", 16, [4, 60], [1, 180], 1, {
    unit: "°",
  }),
  num("Harbour", "port-depth", "Port between road and quay", 270, [60, 500], [20, 3000], 10, {
    unit: "m",
  }),
  num("Harbour", "harbour-life", "Containers, cranes and ships", 100, [0, 160], [0, 1000], 5, {
    unit: "%",
  }),

  {
    kind: "choice",
    group: "River and channel",
    name: "river-route",
    label: "River",
    value: "mixed",
    options: [
      { value: "mixed", label: "A different one per island" },
      { value: "straight", label: "Straight past downtown" },
      { value: "bend", label: "In a bend round downtown" },
      { value: "across", label: "Right across the island" },
      { value: "none", label: "No river" },
    ],
  },
  num("River and channel", "river-width", "River width", 84, [30, 160], [12, 600], 2, {
    unit: "m",
    hint: "Small islands get a narrower one",
  }),
  num("River and channel", "river-park-width", "Park on one bank", 34, [7, 120], [0, 600], 1, {
    unit: "m",
  }),
  num(
    "River and channel",
    "river-bridge-gap",
    "Most between two bridges",
    460,
    [200, 900],
    [100, 9000],
    10,
    {
      unit: "m",
    },
  ),
  num(
    "River and channel",
    "river-life",
    "Boats, jetties and benches",
    100,
    [0, 200],
    [0, 1000],
    5,
    {
      unit: "%",
    },
  ),
  {
    kind: "choice",
    group: "River and channel",
    name: "channel-route",
    label: "Storm channel",
    value: "mixed",
    options: [
      { value: "mixed", label: "A different one per island" },
      { value: "port", label: "Out at the port" },
      { value: "side", label: "Out at another coast" },
      { value: "arc", label: "In an arc round downtown" },
      { value: "none", label: "No storm channel" },
    ],
  },
  num("River and channel", "channel-width", "Storm channel width", 46, [24, 90], [14, 400], 2, {
    unit: "m",
  }),
  num(
    "River and channel",
    "channel-ramp-gap",
    "Between two ramps",
    700,
    [250, 1500],
    [120, 9000],
    10,
    {
      unit: "m",
      hint: "Ramps to drive in and out of the storm channel",
    },
  ),

  {
    kind: "choice",
    group: "Main roads",
    name: "main-road-plan",
    label: "Main road plan",
    value: "mixed",
    options: [
      { value: "mixed", label: "A different one per island" },
      { value: "loop-and-spokes", label: "Loop and spokes" },
      { value: "shore-ring", label: "Shore ring" },
      { value: "cross", label: "Cross" },
      { value: "coastal-trunk", label: "Trunk along the coast" },
      { value: "riverside", label: "Highways along the river" },
      { value: "main-street", label: "Main street" },
      { value: "none", label: "No plan, streets only" },
    ],
  },
  num("Main roads", "spokes", "Roads out of the centre", 5, [2, 12], [2, 90], 1),
  num("Main roads", "loop-size", "Loop size", 30, [10, 60], [3, 92], 1, {
    unit: "%",
    hint: "The loop always goes round the whole downtown, so it can be bigger than this",
  }),
  num(
    "Main roads",
    "big-block-size",
    "Big blocks between main roads",
    520,
    [200, 1200],
    [60, 9000],
    10,
    {
      unit: "m",
    },
  ),
  num("Main roads", "road-angle", "Crooked main roads", 7, [0, 30], [0, 45], 1, { unit: "°" }),
  num("Main roads", "road-bend", "Curves", 90, [0, 250], [0, 4000], 5, { unit: "m" }),
  num("Main roads", "road-bend-length", "Length of a curve", 900, [300, 3000], [50, 40_000], 50, {
    unit: "m",
  }),
  num("Main roads", "highway-width", "Highway width", 24, [12, 60], [4, 400], 1, { unit: "m" }),
  num("Main roads", "boulevard-width", "Boulevard width", 28, [10, 60], [4, 400], 1, { unit: "m" }),
  num("Main roads", "avenue-width", "Avenue width", 18, [8, 40], [4, 400], 1, { unit: "m" }),

  num("Districts", "district-size", "Size of a district", 1.3, [0.4, 4], [0.05, 100], 0.1, {
    unit: "km²",
    hint: "Neighbouring blocks of one zone form a district with a name of its own",
  }),
  num("Districts", "district-themes", "Districts with a theme", 100, [0, 100], [0, 100], 1, {
    unit: "%",
    hint: "Such as Night Mile, Market Maze or Racecourse, each with its own buildings and landmark",
  }),

  num("Places", "bank-density", "Banks", 100, [25, 250], [0, 2000], 5, {
    unit: "%",
    hint: "At 100% a normal island has 4 to 6 and the main island 8 to 12",
  }),
  num("Places", "safehouses", "Safehouses on each island", 1, [0, 4], [0, 40], 1, {
    hint: "At the water, with a jetty. The main island gets one more",
  }),
  num(
    "Places",
    "emergency-services",
    "Hospitals and police stations",
    100,
    [0, 300],
    [0, 3000],
    10,
    {
      unit: "%",
      hint: "At 100% one of each for every 8 km² of city",
    },
  ),
  num("Places", "car-services", "Chop shop and respray", 1, [0, 4], [0, 60], 1, {
    hint: "At 1 every island has one chop shop and two places for another colour",
  }),
  num("Places", "stores", "Stores", 100, [0, 300], [0, 3000], 10, {
    unit: "%",
    hint: "At 100% about five in a district downtown and two or three elsewhere",
  }),
  num("Places", "jumps", "Jumps", 4.5, [0, 8], [0, 200], 0.1, {
    unit: "per km²",
    hint: "Trucks with a ramp on main roads, and ramps of earth on farm tracks and in storm channels",
  }),

  {
    kind: "choice",
    group: "Transit",
    name: "transit-mix",
    label: "Trains and trams",
    value: "mixed",
    hint: "The last seven are the same on every island. Buses have a setting of their own",
    options: [
      { value: "mixed", label: "Every island its own mix" },
      { value: "one-mix", label: "One mix for the whole map" },
      { value: "tram-and-express-and-metro", label: "Trams, elevated trains and metro" },
      { value: "tram", label: "Only trams" },
      { value: "express", label: "Only elevated trains" },
      { value: "metro", label: "Only the metro" },
      { value: "tram-and-express", label: "Trams and elevated trains" },
      { value: "tram-and-metro", label: "Trams and metro" },
      { value: "express-and-metro", label: "Elevated trains and metro" },
      { value: "none", label: "None" },
    ],
  },
  ...(
    [
      ["tram", "Tram", 3, 8, 380, [200, 800], 2, ""],
      ["express", "Elevated", 1, 5, 950, [500, 2000], 2, "Over the wide roads, on steel legs"],
      ["metro", "Metro", 3, 8, 720, [450, 1800], 2, "Under the ground, also to the next island"],
      ["bus", "Bus", 9, 30, 380, [200, 800], 6, "Until nearly every street lies near a stop"],
    ] as const
  ).flatMap(([name, label, lines, high, gap, [low, far], every, hint]) => [
    num("Transit", `${name}-lines`, `${label} lines`, lines, [0, high], [0, 200], 1, {
      hint: `On an island of 5.5 km. A bigger one gets more${hint && `. ${hint}`}`,
    }),
    num(
      "Transit",
      `${name}-stop-gap`,
      `${label}: between two stops`,
      gap,
      [low, far],
      [80, 9000],
      10,
      {
        unit: "m",
      },
    ),
    num("Transit", `${name}-every`, `${label}: one every`, every, [1, 15], [0.25, 240], 0.5, {
      unit: "min",
      hint: "In each direction of a line. The trip planner counts on it too",
    }),
  ]),
  {
    kind: "toggle",
    group: "Transit",
    name: "railway",
    label: "Railway to another island",
    value: true,
    hint: "In a cutting through the city and over a low bridge. It needs two islands, and room on both",
  },
  num("Transit", "train-every", "Railway: one every", 3, [1, 15], [0.25, 240], 0.5, {
    unit: "min",
  }),

  num("Streets", "street-width", "Street width", 11, [5, 30], [2, 200], 1, { unit: "m" }),
  num("Streets", "pavement-width", "Pavement width", 3, [1, 12], [0, 100], 0.5, { unit: "m" }),
  num("Streets", "street-order", "Streets line up", 55, [0, 100], [0, 100], 1, {
    unit: "%",
    hint: "100% is a strict grid inside each big block",
  }),
  num("Streets", "traffic-lights", "Traffic lights", 85, [0, 100], [0, 100], 5, {
    unit: "%",
    hint: "Of the junctions where two main roads meet. On the others, who comes first goes first",
  }),
  num("Streets", "alley-width", "Alley width", 4, [1, 10], [0.5, 60], 0.5, { unit: "m" }),
  num("Streets", "pocket-parks", "Blocks that are a small park", 3, [0, 30], [0, 100], 1, {
    unit: "%",
  }),
  num("Streets", "zone-mixing", "Zones run into each other", 35, [0, 80], [0, 100], 1, {
    unit: "%",
    hint: "Blocks along the border of a zone that go over to the next one. At 0% a zone ends at a road",
  }),

  num(
    "Buildings",
    "small-island-height",
    "Tall buildings on other islands",
    55,
    [5, 150],
    [1, 1000],
    1,
    {
      unit: "%",
      hint: "Compared with the main island",
    },
  ),
  num("Buildings", "skyline", "Tallest in the middle", 75, [0, 100], [0, 100], 1, { unit: "%" }),
  num("Buildings", "building-variety", "Different designs", 100, [0, 100], [0, 100], 1, {
    unit: "%",
    hint: "At 0% every zone has one design",
  }),
  num("Buildings", "shop-terraces", "Tables and goods outside shops", 100, [0, 180], [0, 180], 5, {
    unit: "%",
    hint: "At 100% a bit more than half of the shops have something outside",
  }),
  num("Buildings", "car-park-shops", "Shops with a car park", 9, [0, 30], [0, 100], 1, {
    unit: "%",
    hint: "Strip malls, supermarkets and diners. In the suburbs mostly on corners",
  }),
  num("Buildings", "malls", "Shopping malls", 100, [0, 200], [0, 500], 10, {
    unit: "%",
    hint: "Big ones with many floors downtown, low ones with a car park or under flats elsewhere",
  }),
  num("Buildings", "schools", "Schools", 100, [0, 200], [0, 500], 10, {
    unit: "%",
    hint: "A block of their own, with a yard, a field and buses",
  }),
  num("Buildings", "hospital-plots", "Big hospitals", 100, [0, 200], [0, 500], 10, {
    unit: "%",
    hint: "A block of their own, with a helipad, a garden and an ambulance bay",
  }),
  {
    kind: "toggle",
    group: "Buildings",
    name: "grand-casino",
    label: "Always a grand casino",
    value: true,
    hint: "Without this it is up to the dice whether the main island has one",
  },
  num("Buildings", "roof-terraces", "Roofs with a terrace", 45, [0, 100], [0, 100], 1, {
    unit: "%",
    hint: "Bars, pools and gardens, where the roof has room for one",
  }),
  num("Buildings", "roof-things", "Machines on roofs", 100, [0, 200], [0, 500], 5, { unit: "%" }),
  num("Buildings", "yard-things", "Lots with something on them", 92, [0, 100], [0, 100], 1, {
    unit: "%",
    hint: "Fences, drives, pools, car parks, building sites",
  }),
  num("Buildings", "alley-rubbish", "Rubbish in alleys", 100, [0, 300], [0, 1000], 5, {
    unit: "%",
  }),

  {
    kind: "choice",
    group: "Hills",
    name: "hilliness",
    label: "Hills",
    value: "mixed",
    options: [
      { value: "mixed", label: "A different amount per island" },
      { value: "none", label: "Flat" },
      { value: "one-hill", label: "One hill" },
      { value: "wedge", label: "Hills along one side" },
      { value: "hilly", label: "Mostly hills" },
    ],
  },
  num("Hills", "hill-height", "Height of a hill", 62, [15, 140], [0, 600], 1, {
    unit: "m",
    hint: "Downtown, the port, rivers and the airport always stay flat",
  }),
  num("Hills", "hill-steepness", "Steepest slope", 24, [8, 45], [1, 100], 1, {
    unit: "%",
    hint: "Metres up per 100 metres. A hill without room for that stays lower",
  }),
  num("Hills", "hill-road-bend", "Winding hill roads", 100, [0, 150], [0, 180], 5, { unit: "%" }),
  num("Hills", "hill-woods", "Hillside that is forest", 45, [0, 100], [0, 100], 1, {
    unit: "%",
    hint: "The rest is villas and rough grass",
  }),

  num("Airport", "airports", "Airports", 1, [0, 3], [0, 400], 1, {
    hint: "The main island gets the first one. An island without room for one gets none",
  }),
  {
    kind: "choice",
    group: "Airport",
    name: "airport-layout",
    label: "Kind of airport",
    value: "mixed",
    hint: "Without room for this kind you get a smaller one",
    options: [
      { value: "mixed", label: "What fits the size of the island" },
      { value: "airfield", label: "Small airfield" },
      { value: "strip", label: "One runway, curved terminal" },
      { value: "crossed", label: "Two runways that cross" },
      { value: "sea", label: "Runway in the sea" },
      { value: "hub", label: "Big hub" },
    ],
  },
  num("Airport", "airport-size", "Size", 100, [60, 160], [30, 300], 5, {
    unit: "%",
    hint: "At 100% it fits the island: a big city gets a big airport, a small one an airfield",
  }),
  num("Airport", "airport-life", "Planes and carts", 100, [0, 140], [0, 400], 5, { unit: "%" }),

  ...ZONES.flatMap((zone) => (isShared(zone) ? zoneSettings(zone) : [])),

  many("street-lamps", "Street lamps", 40_000, 400_000),
  many("fire-hydrants", "Fire hydrants", 8_000, 1_000_000),
  many("bins", "Bins", 15_000, 200_000),
  many("benches", "Benches", 6_000, 100_000),
  many("street-trees", "Street trees", 25_000, 300_000),
  many("parked-cars", "Places for a parked car", 30_000, 300_000),
  num(
    "Street things",
    "parked-on-pavement",
    "Cars park on the pavement",
    40,
    [0, 100],
    [0, 100],
    5,
    {
      unit: "%",
      hint: "This part of a car stands on the pavement, so the road keeps more room",
    },
  ),
  many("people", "Places for a person", 9_000, 300_000),
  many("planters", "Planters", 5_000, 100_000),
  many("trash-bags", "Rubbish bags", 9_000, 200_000),
  many("phone-booths", "Phone booths", 1_200, 40_000),
  many("manholes", "Manholes", 12_000, 200_000),
  many("mailboxes", "Mailboxes", 8_000, 100_000),
  many("park-trees", "Trees in parks and countryside", 70_000, 500_000, "Green"),
  many("park-bushes", "Bushes in parks and countryside", 40_000, 500_000, "Green"),
  many("garden-trees", "Trees in gardens", 25_000, 300_000, "Green"),
  many("garden-bushes", "Bushes in gardens", 30_000, 300_000, "Green"),

  ...(
    [
      ["islands", "Islands and coast"],
      ["roads", "Main roads"],
      ["hills", "Hills"],
      ["zones", "Zones"],
      ["districts", "Districts"],
      ["streets", "Streets"],
      ["transit", "Transit"],
      ["buildings", "Lots and buildings"],
      ["things", "Street things and green"],
    ] as const
  ).map(([step, label]) =>
    num("Reroll one step", `reroll-${step}`, label, 0, [0, 50], [0, 1_000_000], 1, {
      hint: "Another number gives this step a new try. The other steps keep their dice",
    }),
  ),
];

/** Everything that decides how you LOOK at the map. Applies at once. */
export const LOOK_SETTINGS: Setting[] = [
  { kind: "toggle", group: "Show", name: "show-buildings", label: "Buildings", value: true },
  { kind: "toggle", group: "Show", name: "show-things", label: "Street things", value: true },
  {
    kind: "toggle",
    group: "Show",
    name: "show-cars",
    label: "Cars",
    value: true,
    hint: "Those that drive, and those that are parked",
  },
  num("Life", "traffic", "Traffic", 25, [0, 60], [0, 200], 1, {
    hint: "Cars for every kilometre of street, on both sides together. Main roads get more. 10 is quiet, 40 is busy",
  }),
  num("Life", "walkers", "People who walk", 55, [0, 150], [0, 400], 5, {
    hint: "For every kilometre of pavement downtown. Other zones have fewer",
  }),
  {
    kind: "toggle",
    group: "Show",
    name: "show-people",
    label: "People",
    value: true,
    hint: "Those who walk, and those who stand somewhere",
  },
  { kind: "toggle", group: "Show", name: "show-shadows", label: "Shadows", value: true },
  { kind: "toggle", group: "Show", name: "show-markings", label: "Road lines", value: true },
  { kind: "toggle", group: "Show", name: "show-names", label: "Names", value: true },
  {
    kind: "toggle",
    group: "Show",
    name: "show-places",
    label: "Icons of places",
    value: true,
    hint: "Banks, safehouses, hospitals, police, stores and jumps",
  },
  {
    kind: "toggle",
    group: "Show",
    name: "show-transit",
    label: "Transit lines",
    value: false,
    hint: "Trams, elevated trains, metro and buses as coloured lines",
  },
  {
    kind: "choice",
    group: "Show",
    name: "show-level",
    label: "Look at",
    value: "all",
    hint: "Takes off everything above it. The arrows on the map do the same, line by line",
    options: [
      { value: "all", label: "Everything, with the roofs on" },
      { value: "trains", label: "The elevated platforms" },
      { value: "halls", label: "The halls above the street" },
      { value: "street", label: "The street, with nothing above it" },
      { value: "metro", label: "The halls of the metro" },
    ],
    more: { pattern: LINE_FLOORS, example: "metro-1", label: "One metro line" },
  },
  { kind: "toggle", group: "Show", name: "show-zones", label: "Zone colours", value: false },
  num("Light", "time-of-day", "Time of day", 19.5, [0, 24], [0, 24], 0.25, { unit: "h" }),
  num("Light", "day-length", "A whole day takes", 24, [0, 60], [0, 1440], 1, {
    unit: "min",
    hint: "At 0 the clock stands still",
  }),
  {
    kind: "choice",
    group: "Weather",
    name: "weather",
    label: "Weather",
    value: "changing",
    hint: "Changing weather begins clear, and follows from the seed",
    options: [
      { value: "changing", label: "Changes every few minutes" },
      { value: "clear", label: "Clear" },
      { value: "cloudy", label: "Cloudy" },
      { value: "drizzle", label: "Drizzle" },
      { value: "rain", label: "Rain" },
      { value: "storm", label: "Thunderstorm" },
      { value: "light-fog", label: "Light fog" },
      { value: "fog", label: "Fog" },
      { value: "dense-fog", label: "Dense fog" },
      { value: "snow", label: "Snow" },
    ],
  },
  num("Weather", "weather-strength", "How much of it", 100, [0, 100], [0, 100], 5, { unit: "%" }),
  { kind: "toggle", group: "Weather", name: "lightning", label: "Lightning flashes", value: true },
  num("Light", "lamp-glow", "Lamp glow", 70, [0, 100], [0, 400], 1, { unit: "%" }),
  num("Light", "lit-windows", "Lit windows", 38, [0, 100], [0, 100], 1, { unit: "%" }),
  num("Light", "brightness", "Brightness", 100, [40, 200], [5, 800], 1, { unit: "%" }),
  num("Camera", "play-distance", "Distance while you play", 100, [60, 200], [30, 400], 5, {
    unit: "%",
    hint: "How far the camera hangs above you when you walk and drive",
  }),
  num("Camera", "building-lean", "Buildings lean out", 45, [0, 100], [0, 100], 1, { unit: "%" }),
  num("Camera", "building-height", "Stretch buildings", 100, [0, 200], [0, 2000], 1, { unit: "%" }),
  num("Camera", "pixel-size", "Pixel size up close", 2, [0.5, 6], [0.25, 40], 0.5, { unit: "px" }),
  num("Camera", "detail-distance", "See small things from", 700, [100, 2000], [0, 12_000], 50, {
    unit: "m",
    hint: "Higher shows cars and trees from further away, and is slower",
  }),
];

/** Where you look. In the link too, so a shared link opens on the same spot. */
export const VIEW_SETTINGS: Setting[] = [
  num("View", "view-x", "View x", 0, [-1e4, 1e4], [-1e7, 1e7], 1),
  num("View", "view-y", "View y", 0, [-1e4, 1e4], [-1e7, 1e7], 1),
  num("View", "view-height", "View height", 0, [0, 2e4], [0, 1e7], 1, {
    hint: "Metres from the top to the bottom of the screen. 0 shows the whole map",
  }),
];

export const ALL_SETTINGS: Setting[] = [...MAP_SETTINGS, ...LOOK_SETTINGS, ...VIEW_SETTINGS];

const BY_NAME = new Map(ALL_SETTINGS.map((s) => [s.name, s]));
export const findSetting = (name: string): Setting | undefined => BY_NAME.get(name);

export const defaults = (): Settings =>
  Object.fromEntries(ALL_SETTINGS.map((s) => [s.name, s.value]));

/** A value a setting can hold, or its default when `raw` makes no sense. Text comes from a link. */
export function tidy(setting: Setting, raw: unknown): Value {
  switch (setting.kind) {
    case "number": {
      const n = typeof raw === "string" && raw.trim() === "" ? Number.NaN : Number(raw);
      return Number.isFinite(n) ? Math.min(setting.max, Math.max(setting.min, n)) : setting.value;
    }
    case "toggle":
      return raw === true || raw === "yes"
        ? true
        : raw === false || raw === "no"
          ? false
          : setting.value;
    case "choice": {
      const text = String(raw);
      const { options, more } = setting;
      const known = options.some((o) => o.value === text);
      return known || (more && new RegExp(`^(${more.pattern})$`).test(text)) ? text : setting.value;
    }
    case "text":
      return typeof raw === "string" && raw.trim() !== "" ? raw.trim().slice(0, 60) : setting.value;
  }
}

/** Reads a number setting. A wrong name is a bug in the generator, so it throws. */
export function numberOf(settings: Settings, name: string): number {
  const v = settings[name];
  if (typeof v !== "number") throw new Error(`No number setting called ${name}`);
  return v;
}
