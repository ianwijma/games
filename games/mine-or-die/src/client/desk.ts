"use client";
/**
 * The desktop layout of the inventory (option "C: Three columns"): one wide panel with the crafting
 * queue, the recipes in three columns, the opened building and the player's items. It applies only
 * where it fits, by width and height, so a phone on its side keeps the phone layout.
 */
import { useSyncExternalStore } from "react";

/** The same query as in `mine-or-die.css`; a test keeps the two together. */
export const DESK_QUERY = "(min-width: 1100px) and (min-height: 640px)";

const subscribe = (changed: () => void): (() => void) => {
  const query = window.matchMedia?.(DESK_QUERY);
  query?.addEventListener("change", changed);
  return () => query?.removeEventListener("change", changed);
};

const matches = (): boolean => window.matchMedia?.(DESK_QUERY).matches ?? false;

/** Whether the screen has room for the desktop panel. Follows a resize. */
export const useDesk = (): boolean => useSyncExternalStore(subscribe, matches, () => false);
