/** The map maker. Pure: no screen, no React. The map generator page and the game both use it. */
export { deckHigh } from "./airground";
export { along, pointAt } from "./along";
export {
  type Bay,
  type BeachKind,
  bayAt,
  baysOf,
  duneFrom,
  inDunes,
  isOffBeach,
  isOffCourt,
} from "./beaches";
export { finish } from "./bites";
export { type Board, type BoardLine, boardOf, titleOf } from "./board";
export { codeOf, diceOf } from "./code";
export type { Design, Part } from "./designparts";
export { DESIGNS } from "./designs";
export { drivable } from "./farislands";
export type { FarPart } from "./farparts";
export { type BlockAt, Finder, finderOf, type House } from "./finder";
export {
  type Floor,
  floorOf,
  floorOfLine,
  isSeen,
  landOn,
  type Storeys,
  storeysAt,
} from "./floors";
export { bulkOf, FENCE, type Flotsam, flotsamOf } from "./flotsam";
export { Assembly, generate, makeCity, stepsOf } from "./generate";
export {
  type Journey,
  type Kind as TripKind,
  type Leg,
  leavingAt,
  type Place as TripPlace,
  type Ride,
  type Run,
  type Sails,
  type Timetable,
  Trips,
  type Walk,
} from "./journey";
export { LANDMARK_SPOT } from "./landmarks";
export {
  type FromLink,
  fromQuery,
  GENERATOR_VERSION,
  type LinkExtras,
  MAKER,
  type Maker,
  renewed,
  toQuery,
} from "./link";
export { FLATS_LEVELS, MALL_FLOOR, type MallStyle } from "./malls";
export { berthDice, type Mooring, mooringsOf } from "./moorings";
export { Ways } from "./network";
export { hash, hashText, Rng, unit } from "./num";
export { centroid, extent, holder, holds, inset, type Poly, polyAt, spanAt } from "./poly";
export { PRESETS, type Preset } from "./presets";
export { ferriesOf, ferryOf, isBuiltOver, piersOf, quaysOf, withQuays } from "./quays";
export { SIZES } from "./quays/builder";
export type { Ferry, Landing, Pier, Quay, QuayKind } from "./quays/kinds";
export {
  AIRPORT,
  ALL_SETTINGS,
  type ChoiceSetting,
  defaults,
  findSetting,
  MAP_SETTINGS,
  type NumberSetting,
  numberOf,
  PARKS,
  type Setting,
  type Settings,
  SUBURBS,
  tidy,
  ULTRA,
  type Value,
  ZONE_LABELS,
  ZONES,
  type ZoneName,
} from "./settings";
export type { TextSetting, ToggleSetting } from "./settings/kinds";
export { LOOK_SETTINGS, VIEW_SETTINGS } from "./settings/look";
export { hasAwning } from "./shops";
export {
  HALF_METRO,
  holesIn,
  inCutting,
  inStation,
  onMap,
  PLATFORM,
  piecesOf,
  STATION_LOOKS,
  stationAt,
  TRAIN,
} from "./stations";
export { Stream } from "./stream";
export { outline } from "./taken";
export { heightAt } from "./terrain";
export { THEMES, type Theme } from "./themes";
export {
  CAR_WIDTH,
  type Life,
  measure,
  SPOT_LIFE,
  THINGS,
  type ThingKind,
  type Totals,
  thingsOnBlock,
  thingsOnLot,
} from "./things";
export {
  type Cut,
  cutAt,
  DIRT_ROAD,
  type Isle,
  type Meeting,
  TRAIL,
  TRAIL_HALF,
  type Trail,
  type Trails,
  trailFinderOf,
  trailsIn,
} from "./trails";
export { COACH, SEA_BRIDGE } from "./trainstation";
export { TRAM_HALF } from "./tramstop";
export { DRIVE, rideAt, rideTime, STOP_LONG } from "./transit/drive";
export { systemsOf } from "./transit/input";
export { pieceOf } from "./transit/paths";
export * from "./types";
export { DECK_HIGH, Highline, RAISED, RAMP_HALF } from "./viaducts";
export {
  type Kerb,
  kerbsOf,
  type Pair,
  pairsOf,
  rememberShifts,
  shiftsOf,
  ZONE,
  type Zone,
  zebraShift,
  zonesOf,
} from "./zebras";
