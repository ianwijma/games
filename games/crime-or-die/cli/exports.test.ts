/**
 * What this package gives to others, by `exports` in its `package.json`. A name that goes away breaks the site or the command line, and no
 * test of the game sees that: each of those takes its things straight from the file where they are made.
 *
 * `./map`, `./draw` and `./level` have nobody outside this package who takes them today. They are kept for what gets built on the map.
 * A new name is one more word in the list here.
 */
import { expect, test } from "vitest";
import own from "../package.json";
import * as draw from "../src/draw/index";
import * as level from "../src/level/index";
import { Designer } from "../src/maker/Designer";
import * as map from "../src/map/index";
import { game } from "../src/room/game";
import { crimeOrDie } from "../src/room/module";

const LEVEL = "LevelError START checkStart levelFile openLevel packLevel";
const MAP = `
AIRPORT ALL_SETTINGS Assembly BRIDGES BUILDING BUILDING_STRIDE CAR_WIDTH COACH DECK_HIGH DESIGNS DIRT_ROAD DRIVE FADES FENCE
FIELD_STRIDE FLATS_LEVELS Finder GENERATOR_VERSION HALF_METRO Highline LANDMARK_SPOT LEG_STRIDE LOOK_SETTINGS MAKER MALL_FLOOR
MAP_SETTINGS PARK PARKING PARKS PART_STRIDE PATH PLATFORM PRESETS RAIL_GAP RAIL_STRIDE RAISED RAMP_HALF ROAD ROWS Rng SEA_BRIDGE SHORE SIZES SPORT
SPOT SPOT_LIFE SPOT_STRIDE STACK STATION_LOOKS STATION_PLANS STATION_THINGS STOP_LONG SUBURBS SUNK SYSTEMS Stream THEMES THINGS TRAIL
TRAIL_HALF TRAIN TRAM_HALF Trips ULTRA VIADUCT_LEG VIADUCT_STRIDE VIEW_SETTINGS WATER WATER_STRIDE Ways ZONE ZONES ZONE_LABELS along
bayAt baysOf berthDice boardOf bulkOf centroid codeOf cutAt deckHigh defaults diceOf drivable duneFrom extent ferriesOf ferryOf
findSetting finderOf finish floorOf floorOfLine flotsamOf fromQuery generate hasAwning hash hashText heightAt holder holds holesIn
inCutting inDunes inStation inset isBuiltOver isOffBeach isOffCourt isSeen isShorePath kerbsOf landOn leavingAt makeCity measure
mooringsOf numberOf onMap outline pairsOf pieceOf piecesOf piersOf pointAt polyAt quaysOf rememberShifts renewed rideAt rideTime shiftsOf
spanAt stationAt stepsOf storeysAt systemsOf thingsOnBlock thingsOnLot tidy titleOf toQuery trailFinderOf trailsIn unit withQuays
zebraShift zonesOf`;
const words = (text: string) => text.trim().split(/\s+/);

test("every export is the file that this test looks at", () => {
  expect(own.exports).toEqual({
    "./map": "./src/map/index.ts",
    "./draw": "./src/draw/index.ts",
    "./level": "./src/level/index.ts",
    "./designer": "./src/maker/Designer.tsx",
    "./game": "./src/room/game.ts",
    "./room": "./src/room/module.ts",
  });
});

test("the site gets the game, and a preview the page of the map maker", () => {
  expect(crimeOrDie).toMatchObject({ kind: "realtime", title: "Crime or Die" });
  // The list of games on the site tests itself with this one.
  expect(crimeOrDie.definition).toBe(game);
  expect(Designer).toBeTypeOf("function");
});

test("the map, the drawing and the level files give the names that they gave", () => {
  expect(Object.keys(draw)).toEqual(["CityView"]);
  expect(Object.keys(level).sort()).toEqual(words(LEVEL));
  expect(Object.keys(map).sort()).toEqual(words(MAP));
  // A name that is handed on from a file where it is not made any more is there, and is nothing.
  const all = Object.entries({ ...draw, ...level, ...map });
  expect(all.filter(([, value]) => value === undefined)).toEqual([]);
});
