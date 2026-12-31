// Part U9, lane b, of the refactor of Crime or Die: the types of `shops/` go to small files, so no files there need each other in
// a circle any more, also not for types only. How to run it: README.md in this folder.
//
// Four values go along, because a type is made of them or is one: the class `Grid` with its three constants, the class
// `Furnisher`, `STYLES` of the tables and `DENS`. No list that travels as numbers is in here.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const SHOPS = "src/shops";
/** Something that only its own file used. Now it is in another one, and the file that it left still uses it. */
const opened = (file, name) => ({
  file: `${SHOPS}/${file}`,
  name,
  why: "It was private, and the file it was in still uses it.",
});

export const PLAN = planOf({
  name: "U9b, the types of shops",
  moves: [
    // What a kind of shop is made of: `kind.ts` is that file already.
    { from: `${SHOPS}/casino`, to: `${SHOPS}/kind`, names: ["CasinoFloor"] },
    { from: `${SHOPS}/dining`, to: `${SHOPS}/kind`, names: ["Dining", "STYLES", "DiningStyle"] },
    { from: `${SHOPS}/names`, to: `${SHOPS}/kind`, names: ["Family"] },
    { from: `${SHOPS}/hotel`, to: `${SHOPS}/hotelsite`, names: ["Hotel"] },
    {
      from: `${SHOPS}/layout`,
      to: `${SHOPS}/spots`,
      about: "Spots and rectangles in a shop, in metres from the left end of its front.",
      names: ["Turn", "Rect", "Side", "Placed", "Point", "Stand"],
    },
    {
      from: `${SHOPS}/layout`,
      to: `${SHOPS}/grid`,
      about: "The floor of a shop in half metres: what is free, and the shortest way over it.",
      names: ["WALL", "Grid", "STEPS", "FOUR"],
    },
    {
      from: `${SHOPS}/layout`,
      to: `${SHOPS}/furnisher`,
      about: "Puts things on the floor of a shop, where there is room for them.",
      names: ["Furnisher"],
    },
    {
      from: `${SHOPS}/civic`,
      to: `${SHOPS}/civicplan`,
      about:
        "What a drawing of a public building is made of: its floors, its signs, and who goes round in it.",
      names: ["Way", "StopMark", "Job", "Zone", "RoomMark", "LaneMark", "FloorPlan", "Sign", "Kit"],
    },
    {
      from: `${SHOPS}/civicsite`,
      to: `${SHOPS}/civicplan`,
      names: ["CivicPlan", "Strip", "Porch", "Stretch"],
    },
    {
      from: `${SHOPS}/bank`,
      to: `${SHOPS}/buildingsites`,
      about: "Where in its building a bank, a public building, a warehouse or a safehouse lies.",
      names: ["BankSite"],
    },
    { from: `${SHOPS}/civicsite`, to: `${SHOPS}/buildingsites`, names: ["CivicSite"] },
    { from: `${SHOPS}/warehouse`, to: `${SHOPS}/buildingsites`, names: ["WarehouseSite"] },
    {
      from: `${SHOPS}/den`,
      to: `${SHOPS}/buildingsites`,
      names: ["DENS", "DenStyle", "DenSite"],
    },
    {
      from: `${SHOPS}/units`,
      to: `${SHOPS}/unit`,
      about:
        "One shop in a building, and a building that is one big room on every floor, such as a mall.",
      names: ["Unit"],
    },
    { from: `${SHOPS}/mall`, to: `${SHOPS}/unit`, names: ["Mall"] },
    {
      from: `${SHOPS}/hotel`,
      to: `${SHOPS}/roomparts`,
      about:
        "What only some rooms have: those of a hotel, a bank, a warehouse, a safehouse and a public building.",
      names: ["Lock"],
    },
    { from: `${SHOPS}/bank`, to: `${SHOPS}/roomparts`, names: ["BankParts"] },
    { from: `${SHOPS}/warehouse`, to: `${SHOPS}/roomparts`, names: ["Depot"] },
    { from: `${SHOPS}/den`, to: `${SHOPS}/roomparts`, names: ["Den"] },
    {
      from: `${SHOPS}/civic`,
      to: `${SHOPS}/roomparts`,
      names: ["Crew", "Bed", "Care", "Rack", "CivicParts"],
    },
    {
      from: `${SHOPS}/layout`,
      to: `${SHOPS}/room`,
      about: "A shop with everything in it, and a floor of a mall with its shops.",
      names: ["Till", "Room"],
    },
    { from: `${SHOPS}/mall`, to: `${SHOPS}/room`, names: ["Stall", "Lift", "Exit", "Halls"] },
    {
      from: `${SHOPS}/inside`,
      to: `${SHOPS}/person`,
      about: "Somebody in a shop: where they are, what they do there, and what they are afraid of.",
      names: ["Person"],
    },
    { from: `${SHOPS}/shift`, to: `${SHOPS}/person`, names: ["Duty"] },
    { from: `${SHOPS}/comings`, to: `${SHOPS}/person`, names: ["Haste", "Place", "Fright"] },
    { from: `${SHOPS}/nerves`, to: `${SHOPS}/person`, names: ["Foe", "Nerve"] },
  ],
  exports: [
    opened("kind", "STYLES"),
    opened("grid", "STEPS"),
    opened("civicplan", "Strip"),
    opened("civicplan", "Porch"),
    opened("civicplan", "Stretch"),
  ],
  edits: [
    {
      file: `${SHOPS}/hospitaltower`,
      in: "top",
      was: "see `narrow` in `civicsite.ts`",
      is: "see `narrow` in `civicplan.ts`",
      why: "A comment names the file where `narrow` was.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
