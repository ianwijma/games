/**
 * What a district can be about: twenty themes. A theme says which buildings and open lots come up
 * more often, and what its landmark is. From docs/crime-or-die/map.md section 1.
 */
import type { ZoneName } from "./settings";

/** What an open lot is used for: see `yards/open.ts`. */
export type UseName =
  | "car-park"
  | "building-site"
  | "square"
  | "market"
  | "junkyard"
  | "playground"
  | "street-court"
  | "tennis"
  | "allotments"
  | "container-yard"
  | "filling"
  | "crop-field";

/** The plot everybody knows the district by: see `landmarks.ts`. */
export type LandmarkName =
  | "obelisk"
  | "big-sign"
  | "customs-dome"
  | "clock-hall"
  | "domed-villa"
  | "library"
  | "market-roof"
  | "viaduct"
  | "painted-slab"
  | "car-on-a-pole"
  | "bandstand"
  | "mall"
  | "tower-crane"
  | "racecourse"
  | "film-tank"
  | "goliath"
  | "big-wheel"
  | "lighthouse"
  | "windmill"
  | "quarry"
  | "lantern-gate"
  | "glass-dome";

export interface Theme {
  name: string;
  /** Where it can be, with how often it comes up there. */
  zones: Partial<Record<ZoneName, number>>;
  /** What names of its districts end in. */
  words: string;
  /** Designs that belong here, compared with each other, and how many buildings are one of them. */
  designs: Record<string, number>;
  share: number;
  /** What open lots are used for here, on top of what is normal in the zone. */
  uses?: Partial<Record<UseName, number>>;
  /** Percentages that replace those of the zone. */
  empty?: number;
  alleys?: number;
  courts?: number;
  /** The highest building, compared with the zone. */
  tall?: number;
  landmark: LandmarkName;
  /** The landmark takes a whole big block instead of a normal one. */
  big?: boolean;
}

export const THEMES: Theme[] = [
  {
    name: "Money Row",
    zones: { downtown: 30 },
    words: "Exchange Cross Square Plaza",
    designs: {
      tower: 24,
      "slab-tower": 18,
      "twin-towers": 16,
      "stepped-tower": 12,
      "crown-tower": 18,
      "stack-tower": 12,
      "plaza-tower": 12,
      "news-tower": 6,
      "grand-hotel": 6,
    },
    share: 0.75,
    uses: { square: 200 },
    empty: 8,
    alleys: 25,
    tall: 1.15,
    landmark: "obelisk",
  },
  {
    name: "Night Mile",
    zones: { downtown: 26, "leisure-coast": 8 },
    words: "Mile Strip Lights Circus",
    designs: {
      cinema: 14,
      arcade: 14,
      hotel: 10,
      boutiques: 6,
      "department-store": 6,
      "pencil-row": 24,
      theatre: 14,
      "karaoke-tower": 14,
      "night-club": 12,
      casino: 10,
      "screen-corner": 10,
      "food-hall": 6,
      "shop-row": 12,
    },
    share: 0.76,
    uses: { "car-park": 40, square: 40 },
    tall: 0.7,
    landmark: "big-sign",
  },
  {
    name: "Old Customs",
    zones: { waterfront: 30 },
    words: "Customs Wharf Quarter Steps",
    designs: { warehouse: 30, loft: 26, "warehouse-row": 24, church: 3 },
    share: 0.8,
    uses: { square: 60, market: 30 },
    courts: 30,
    landmark: "customs-dome",
  },
  {
    name: "Fish Quays",
    zones: { waterfront: 26, industry: 4 },
    words: "Quays Landing Slip Docks",
    designs: { "market-hall": 34, "warehouse-row": 30, warehouse: 12 },
    share: 0.7,
    uses: { market: 160 },
    empty: 12,
    landmark: "clock-hall",
  },
  {
    name: "Consul Terraces",
    zones: { "rich-side": 28 },
    words: "Terraces Heights Crest Park",
    designs: { villa: 70, "courtyard-block": 12, "corner-flats": 8 },
    share: 0.88,
    uses: { tennis: 120 },
    alleys: 5,
    tall: 0.45,
    landmark: "domed-villa",
  },
  {
    name: "Campus",
    zones: { "rich-side": 18, suburbs: 6 },
    words: "College Halls Commons Green",
    designs: { "courtyard-block": 40, "office-court": 26, "terrace-flats": 16 },
    share: 0.7,
    uses: { square: 60, "street-court": 80, tennis: 60 },
    empty: 14,
    landmark: "library",
  },
  {
    name: "Market Maze",
    zones: { "poor-side": 26 },
    words: "Market Lanes Bazaar Row",
    designs: { terrace: 40, "brick-block": 24, tenement: 20, "market-hall": 10 },
    share: 0.75,
    uses: { market: 260 },
    empty: 14,
    alleys: 95,
    courts: 45,
    landmark: "market-roof",
  },
  {
    name: "Arches",
    zones: { "poor-side": 20, industry: 10 },
    words: "Arches Viaduct Cuttings Sidings",
    designs: { warehouse: 30, "brick-block": 24, "warehouse-row": 20, factory: 14 },
    share: 0.6,
    uses: { junkyard: 60, "car-park": 30 },
    landmark: "viaduct",
  },
  {
    name: "Slab Estate",
    zones: { "poor-side": 24, suburbs: 9 },
    words: "Estate Court Towers Rise",
    designs: { "slab-flats": 90, "parking-garage": 6 },
    share: 0.86,
    uses: { playground: 120, "street-court": 100, "car-park": 60 },
    empty: 16,
    alleys: 20,
    tall: 1.3,
    landmark: "painted-slab",
  },
  {
    name: "Repair Row",
    zones: { "poor-side": 18, industry: 14 },
    words: "Works Garages Yards Bend",
    designs: { warehouse: 36, "brick-block": 16, "distribution-hall": 12, "parking-garage": 10 },
    share: 0.66,
    uses: { junkyard: 260, filling: 60, "car-park": 40 },
    empty: 22,
    landmark: "car-on-a-pole",
  },
  {
    name: "Crescent Gardens",
    zones: { suburbs: 24, "rich-side": 8 },
    words: "Gardens Crescent Green Rose",
    designs: { "twin-house": 40, "corner-house": 26, terrace: 14 },
    share: 0.8,
    uses: { allotments: 120, playground: 60 },
    landmark: "bandstand",
  },
  {
    name: "Mall Fields",
    zones: { suburbs: 18 },
    words: "Fields Junction Gate Corner",
    designs: { bungalow: 30, "house-garage": 30 },
    share: 0.3,
    uses: { "car-park": 80, filling: 80 },
    landmark: "mall",
    big: true,
  },
  {
    name: "Show Homes",
    zones: { suburbs: 18 },
    words: "Rise Meadows View Acres",
    designs: { "house-garage": 60, "twin-house": 16 },
    share: 0.9,
    uses: { "building-site": 700 },
    empty: 38,
    alleys: 2,
    landmark: "tower-crane",
  },
  {
    name: "Racecourse",
    zones: { suburbs: 12, countryside: 14 },
    words: "Downs Paddock Course Mile",
    designs: { "corner-house": 20, bungalow: 20, barn: 6 },
    share: 0.3,
    landmark: "racecourse",
    big: true,
  },
  {
    name: "Film Lots",
    zones: { industry: 18, suburbs: 3 },
    words: "Lots Studios Stages Backlot",
    designs: { "distribution-hall": 50, "saw-tooth-hall": 16 },
    share: 0.8,
    uses: { "car-park": 100 },
    landmark: "film-tank",
  },
  {
    name: "Container Stacks",
    zones: { industry: 26 },
    words: "Stacks Terminal Yards Basin",
    designs: { "distribution-hall": 40, "power-works": 10 },
    share: 0.5,
    uses: { "container-yard": 600 },
    empty: 34,
    landmark: "goliath",
  },
  {
    name: "Pier Fair",
    zones: { "leisure-coast": 26 },
    words: "Fair Pier Parade Sands",
    designs: { arcade: 50, motel: 14, cinema: 10, hotel: 12 },
    share: 0.66,
    uses: { market: 100, square: 40 },
    landmark: "big-wheel",
  },
  {
    name: "Boat Town",
    zones: { "leisure-coast": 22 },
    words: "Moorings Harbour Jetty Cove",
    designs: { bungalow: 40, boutiques: 20, "terrace-flats": 16 },
    share: 0.6,
    tall: 0.5,
    landmark: "lighthouse",
  },
  {
    name: "Terrace Farms",
    zones: { countryside: 26 },
    words: "Farms Fold Meadow Barns",
    designs: { barn: 30, farmhouse: 26 },
    share: 0.5,
    landmark: "windmill",
  },
  {
    name: "Quarry",
    zones: { countryside: 14, industry: 8 },
    words: "Quarry Pits Ledges Cut",
    designs: { factory: 20, "power-works": 14 },
    share: 0.4,
    landmark: "quarry",
    big: true,
  },
  // Later ones go at the end, because a district remembers its theme by its number.
  {
    name: "Lantern Town",
    zones: { downtown: 24, waterfront: 5 },
    words: "Lanterns Gate Alleys Bazaar",
    designs: {
      "lantern-block": 46,
      "shop-row": 14,
      "food-hall": 10,
      "karaoke-tower": 8,
      terrace: 8,
    },
    share: 0.86,
    uses: { market: 220 },
    empty: 8,
    alleys: 95,
    courts: 40,
    tall: 0.32,
    landmark: "lantern-gate",
  },
  {
    name: "Old Exchange",
    zones: { downtown: 22 },
    words: "Exchange Bourse Colonnade Court",
    designs: {
      "column-hall": 40,
      "department-store": 12,
      "courtyard-block": 14,
      "corner-flats": 12,
      theatre: 4,
      "grand-hotel": 6,
    },
    share: 0.86,
    uses: { square: 160 },
    alleys: 15,
    tall: 0.34,
    landmark: "customs-dome",
  },
  {
    name: "Glass Gardens",
    zones: { downtown: 22, "rich-side": 8 },
    words: "Gardens Glasshouse Terraces Canopy",
    designs: { "garden-tower": 60, "plaza-tower": 8, "stepped-tower": 6 },
    share: 0.84,
    uses: { square: 260 },
    empty: 14,
    alleys: 10,
    landmark: "glass-dome",
  },
  {
    name: "Garden Rows",
    zones: { suburbs: 22, "poor-side": 8 },
    words: "Rows Lane Hedges Walk",
    designs: { "row-houses": 80, terrace: 6 },
    share: 0.92,
    uses: { allotments: 160, playground: 60 },
    empty: 6,
    alleys: 60,
    landmark: "bandstand",
  },
  {
    name: "Step Flats",
    zones: { suburbs: 16, "leisure-coast": 6 },
    words: "Steps Balconies Hill Park",
    designs: { "step-flats": 70, "round-flats": 24 },
    share: 0.88,
    uses: { playground: 120, "car-park": 60, tennis: 40 },
    empty: 14,
    tall: 3,
    landmark: "glass-dome",
  },
  {
    name: "Painted Rows",
    zones: { "rich-side": 14, waterfront: 12, "leisure-coast": 10 },
    words: "Colours Parade Hillside Row",
    designs: { "painted-houses": 80, boutiques: 6 },
    share: 0.9,
    alleys: 30,
    tall: 0.6,
    landmark: "lighthouse",
  },
];

/** The first words of names. Made up or plain nature, so none is the name of a place in a game. */
export const TRAITS = (
  "Alder Ashby Barrow Birch Blythe Bracken Briar Calder Carrow Cobble Corbin Cray Dunnock Elder " +
  "Fallow Farrow Fenwick Garnet Gorse Greer Hadlow Hallow Hazel Heron Hollin Ivory Jasper Juniper " +
  "Kestrel Kirrin Larch Linden Lorne Mallow Marl Merrin Moss Nettle Oakum Osier Pallas Pembry " +
  "Perrin Plover Quarrel Radlow Raven Rowan Saffron Selwyn Sorrel Stroud Tansy Teasel Thorn " +
  "Tillock Umberly Varrow Vetch Warrick Wexle Whitlow Willow Wren Yarrow Zinnia Aster " +
  "Amberly Arden Bayard Beck Bellamy Bittern Bramble Brindle Burdock Cassel Cedar Clover " +
  "Coltrane Cooper Cricket Curlew Damson Darrow Dorset Drayton Eddy Elmsley Ferrow Finch " +
  "Flaxen Foxley Gannet Garrick Gilder Grebe Hartle Haw Hobbin Hopper Inkle Jarrow Keel " +
  "Knap Lapwing Lark Laurel Lichen Lockley Lupin Magpie Mercer Milner Myrtle Nightjar " +
  "Nutley Oriel Otter Partridge Pewter Pinder Quince Redstart Rushmer Sable Saltmarsh Sedge " +
  "Siskin Sloe Sparrow Starling Swift Tamsin Tarrow Thistle Umbel Verrin Wagtail Weaver Yewley"
).split(" ");
/** For a second round of the same names, on maps with very many districts. */
export const AGAIN = "New Old Upper Lower Little Great North South East West Far".split(" ");
