/**
 * Odd things that shops sell and that do something after all: food feeds you and clothes change how you look (feedback 214).
 * The lists of the shops themselves stay as they are, because which shops a mall has follows from them. Pure.
 */
import type { Effect, Goods } from "./kinds";

const FOOD = [
  ...["48 muffins", "Frozen lasagne", "Hot sauce", "Juice", "One lemon", "Prawns", "Steak"],
  ...["Whole fish", "Whole salami"],
];
/** What makes you sway (L2). In a bottle shop, but also in a bar, a restaurant or a club. */
const BOOZE = [
  ...["Beer", "Beer, cold", "Beer from a crate", "Beer to cool it", "One beer, minimum"],
  ...["Schooner", "Longneck", "Six pack, one missing", "Slab of beer"],
  ...["Wine", "White wine", "Cheap wine"],
  ...["Very cheap wine", "Wine, loose lid", "Goon bag", "Cleanskin, guilty", "Shiraz, shady"],
  ...["Cask, 4 litres of regret", "Box of red", "House red", "Red, from the jug", "Carafe"],
  ...["Sangria", "Champagne", "Champagne, sort of", "Champagne, by the bath", "Soju"],
  ...["Rum, unlabelled", "Cocktail with an umbrella", "Bottle, sparkler included"],
];
const DRINKS: ReadonlySet<string> = new Set(BOOZE);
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
export const ODD_NAMES: readonly string[] = [...ODDS.keys(), ...BOOZE];

/** The same thing with what it really does. */
export const withUse = (g: Goods): Goods => {
  if (DRINKS.has(g.name)) return { ...g, does: "booze" };
  const does = g.does === "bag" ? ODDS.get(g.name) : undefined;
  return does ? { ...g, does } : g;
};
