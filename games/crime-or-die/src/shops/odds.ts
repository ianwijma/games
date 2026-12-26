/**
 * Odd things that shops sell and that do something after all: food feeds you and clothes change how you look (feedback 214).
 * The lists of the shops themselves stay as they are, because which shops a mall has follows from them. Pure.
 */
import type { Effect, Goods } from "./kinds";

const FOOD = [
  ...["48 muffins", "Beer, cold", "Box of red", "Cask, 4 litres of regret", "Champagne, sort of"],
  ...["Cheap wine", "Cleanskin, guilty", "Frozen lasagne", "Goon bag", "Hot sauce", "Juice"],
  ...["Longneck", "One lemon", "Prawns", "Shiraz, shady", "Six pack, one missing", "Slab of beer"],
  ...["Steak", "Very cheap wine", "Whole fish", "Whole salami", "Wine, loose lid"],
];
const CLOTHES = [
  ...["Belt", "Clean coat", "Gloves", "Helmet", "One sock", "Scarf", "Scarf, checked", "Socks"],
  ...["Studded wristband", "Sun hat at the post office", "Sunglasses, indoors"],
  ...["T-shirt, large only", "Ten socks", "Veil", "Welding mask, from the middle aisle"],
];
const ODDS: ReadonlyMap<string, Effect> = new Map<string, Effect>([
  ...FOOD.map((name) => [name, "snack"] as const),
  ...CLOTHES.map((name) => [name, "clothes"] as const),
  ["Moustache", "hair"],
  ["Number plates, assorted", "plates"],
]);
/** All names in there, for the test that they are still sold somewhere. */
export const ODD_NAMES: readonly string[] = [...ODDS.keys()];

/** The same thing with what it really does. */
export const withUse = (g: Goods): Goods => {
  const does = g.does === "bag" ? ODDS.get(g.name) : undefined;
  return does ? { ...g, does } : g;
};
