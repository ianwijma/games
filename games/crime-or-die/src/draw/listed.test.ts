/**
 * Three tables are joined from lists in files of their own: what stands in a room, the vehicles and the buildings. When two lists have the
 * same name, the last one wins and the compiler says nothing: then one of the two drawings is never seen.
 *
 * Each list is named here by hand. One that is forgotten is red too, because then something is in none of them.
 */
import { expect, test } from "vitest";
import { FLEET } from "../drive/vehicles";
import { DESIGNS } from "../map/designs";
import { THING_SIZE } from "../shops/kind";
import { ARCADE } from "./arcadethings";
import { BANK } from "./bankthings";
import { CLUB } from "./clubthings";
import { PLAYED_AT } from "./gamethings";
import { HALL } from "./hallthings";
import { HOUSE } from "./hospitalthings/house";
import { TREATMENT } from "./hospitalthings/treatment";
import { WARD } from "./hospitalthings/ward";
import { HOTEL } from "./hotelthings";
import { BUSIER } from "./paint/busier";
import { MANSIONS } from "./paint/mansions";
import { SPECIAL } from "./paint/special";
import { USUAL } from "./paint/usual";
import { POLICE } from "./policethings";
import { FOOD } from "./shopthings/food";
import { SERVICE } from "./shopthings/service";
import { SHELVES } from "./shopthings/shelves";
import { WARES } from "./shopthings/wares";
import { BIKES } from "./vehicles/bikes";
import { BUSES } from "./vehicles/buses";
import { CARS } from "./vehicles/cars";
import { MACHINES } from "./vehicles/machines";
import { SERVICES } from "./vehicles/services";
import { TRUCKS } from "./vehicles/trucks";

const inAll = (...lists: object[]): string[] => lists.flatMap((list) => Object.keys(list)).sort();

test("everything in a room is drawn in one list only", () => {
  const drawn = inAll(
    ...[PLAYED_AT, ARCADE, HALL, CLUB, HOTEL, BANK, POLICE, WARD, TREATMENT, HOUSE],
    ...[SHELVES, FOOD, SERVICE, WARES],
  );
  // The small stage is that of the club in another size, and stands in the table itself.
  expect([...drawn, "smallstage"].sort()).toEqual(Object.keys(THING_SIZE).sort());
});

test("every vehicle is drawn in one list only", () => {
  const ashore = FLEET.filter((v) => v.family !== "boat").map((v) => v.name);
  expect(inAll(CARS, TRUCKS, SERVICES, MACHINES, BUSES, BIKES)).toEqual(ashore.sort());
});

test("every building has its colours in one list only", () => {
  expect(inAll(USUAL, BUSIER, SPECIAL, MANSIONS)).toEqual(DESIGNS.map((d) => d.name).sort());
});
