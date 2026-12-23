/**
 * The axe and the pickaxe as upgrades (d344 and on). Every character starts with a poor one of each;
 * the iron one replaces it and takes no slot. The items `axe` and `pickaxe` stay: they lie in chests,
 * on belts and in arms, and whoever takes one gets the upgrade. Pure and deterministic.
 */
import type { PlayerId } from "@games/game";
import type { ItemId } from "./items";
import type { CraftGroup, Event, Upgrades } from "./types";

export type Tool = keyof Upgrades;

export const TOOLS: readonly Tool[] = ["axe", "pickaxe"];

export const isTool = (item: unknown): item is Tool => (TOOLS as readonly unknown[]).includes(item);

/** The upgrades alone, for a copy of a player or a character. */
export const upgradesOf = (p: Upgrades): Upgrades => ({
  ...(p.axe && { axe: true as const }),
  ...(p.pickaxe && { pickaxe: true as const }),
});

/** The player has the iron tool or is making one: it cannot be taken or queued again. */
export const hasTool = (p: Upgrades & { craft?: readonly CraftGroup[] }, tool: Tool): boolean =>
  p[tool] === true || (p.craft?.some((g) => g.recipe === tool) ?? false);

/** Gives the upgrade and tells every page. */
export function upgrade(id: PlayerId, p: Upgrades, tool: Tool, emit: (e: Event) => void): void {
  p[tool] = true;
  emit({ t: "tools", p: id, ...upgradesOf(p) });
}

/** How a player takes a tool that lies somewhere: the upgrade, at once, without a slot. */
export interface Taker {
  has(tool: Tool): boolean;
  take(tool: Tool): void;
}

export const takerOf = (
  id: PlayerId,
  p: Upgrades & { craft?: readonly CraftGroup[] },
  emit: (e: Event) => void,
): Taker => ({
  has: (tool) => hasTool(p, tool),
  take: (tool) => upgrade(id, p, tool, emit),
});

/** The item is a tool this taker still lacks. */
export const wantsTool = (taker: Taker, item: ItemId): item is Tool =>
  isTool(item) && !taker.has(item);
