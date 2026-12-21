/**
 * Mine or Die's cheat list for the panel (test tools, 1C): one entry per cheat, with the form it
 * needs. Loaded only by a test build (`module.ts` guards the import). The host does the work; the
 * ids here are the host's `apply` cases. Adding a cheat is one entry here and one case there.
 */
import { definePageTools } from "@games/react";
import { createElement } from "react";
import { ITEM_NAMES } from "../client/slots";
import { ItemIcon } from "../client/Ui";
import { ITEM_IDS } from "../items";
import { bound, worldLimit } from "../limit";
import type { State } from "../types";
import { CHEAT } from "./constants";

const kb = (bytes: number): string => (bytes / 1000).toFixed(1);

export const pageTools = definePageTools<State>({
  groups: [
    { id: "items", label: "Items" },
    { id: "time", label: "Time" },
    { id: "world", label: "World" },
    { id: "debug", label: "Debug" },
  ],
  tools: [
    {
      id: "give",
      group: "items",
      label: "Give",
      params: [
        {
          kind: "choice",
          name: "item",
          label: "Item",
          options: ITEM_IDS.map((item) => ({
            value: item,
            label: ITEM_NAMES[item],
            icon: createElement(ItemIcon, { item }),
          })),
        },
        {
          kind: "number",
          name: "amount",
          label: "Amount",
          min: CHEAT.giveMin,
          max: CHEAT.giveMax,
          value: 50,
          presets: [1, 10, 50, 999],
        },
      ],
    },
    {
      // Tap a chest: every stack becomes the chosen item, or the chest is emptied.
      id: "chest",
      group: "items",
      label: "Fill or empty a chest",
      kind: "tile",
      params: [
        {
          kind: "choice",
          name: "item",
          label: "Fill every stack with",
          options: [
            ...ITEM_IDS.map((item) => ({
              value: item,
              label: ITEM_NAMES[item],
              icon: createElement(ItemIcon, { item }),
            })),
            { value: "empty", label: "Empty it" },
          ],
        },
      ],
    },
    {
      id: "money",
      group: "items",
      label: "Set money",
      params: [
        {
          kind: "number",
          name: "amount",
          label: "Money",
          min: 0,
          max: CHEAT.moneyMax,
          value: 10_000,
          presets: [0, 10_000, 100_000, 1_000_000],
        },
      ],
    },
    {
      id: "instant",
      group: "items",
      label: "Instant crafting",
      kind: "toggle",
      value: (world, me) => world.players[me]?.instant === true,
    },
    {
      id: "free",
      group: "items",
      label: "Free building",
      kind: "toggle",
      value: (world, me) => world.players[me]?.free === true,
    },
    {
      id: "rate",
      group: "time",
      label: "Set time speed",
      value: (world) => String(world.rate ?? 1),
      params: [
        {
          kind: "choice",
          name: "rate",
          label: "Time speed (0 pauses)",
          options: CHEAT.rates.map((r) => ({
            value: String(r),
            label: r === 0 ? "Pause" : `x${r}`,
          })),
        },
      ],
    },
    { id: "dayEnd", group: "time", label: "Skip to the day end" },
    { id: "quota", group: "time", label: "Meet today's quota" },
    {
      id: "day",
      group: "time",
      label: "Jump to day",
      params: [
        {
          kind: "number",
          name: "day",
          label: "Day",
          min: CHEAT.dayMin,
          max: CHEAT.dayMax,
          value: 5,
          presets: [2, 5, 10, 50],
        },
      ],
    },
    { id: "teleport", group: "world", label: "Teleport", kind: "tile" },
    {
      id: "speed",
      group: "world",
      label: "Set walk speed",
      value: (world, me) => String(world.players[me]?.speed ?? 1),
      params: [
        {
          kind: "choice",
          name: "speed",
          label: "Walk speed",
          options: CHEAT.speeds.map((s) => ({ value: String(s), label: `x${s}` })),
        },
      ],
    },
    {
      id: "ghost",
      group: "world",
      label: "Walk through walls",
      kind: "toggle",
      value: (world, me) => world.players[me]?.ghost === true,
    },
    { id: "zoom", group: "world", label: "Zoom out further", kind: "toggle", page: true },
    { id: "refill", group: "world", label: "Refill ore nearby" },
    {
      id: "bots",
      group: "debug",
      label: "Bots",
      params: [
        {
          kind: "choice",
          name: "what",
          label: "Bots (up to 8)",
          options: [
            { value: "add", label: "Add one" },
            { value: "remove", label: "Remove all" },
          ],
        },
      ],
    },
  ],
  overlays: [
    {
      id: "state",
      label: "State size",
      read: (world) => `${kb(bound(world, world.seats))} / ${kb(worldLimit())} KB`,
    },
    { id: "grid", label: "Chunk grid", read: () => "on" },
  ],
});
