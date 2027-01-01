/** The settings that every zone has, and those of the parks and the countryside. `MAP_SETTINGS` says where they come. */
import { num, type Setting, ZONE_LABELS, type ZoneName } from "./kinds";

/** Starting values per zone, from docs/crime-or-die/map.md section 1. */
type Shared = Exclude<ZoneName, "airport" | "ultra-rich">;
export const isShared = (zone: ZoneName): zone is Shared =>
  zone !== "airport" && zone !== "ultra-rich";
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
const SPORT_SETTINGS: Setting[] = [
  ...(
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
    num(
      "Sports parks",
      `${name}-min`,
      `${sport}: least in one park`,
      least,
      [0, high],
      [0, 200],
      1,
    ),
    num("Sports parks", `${name}-max`, `${sport}: most in one park`, most, [0, high], [0, 200], 1, {
      hint: "A park never gets more than fit",
    }),
  ]),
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
];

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

export function zoneSettings(zone: Shared): Setting[] {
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
