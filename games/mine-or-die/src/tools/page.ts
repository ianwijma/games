/**
 * Mine or Die's cheat list for the panel (test tools, 1C): one entry per cheat, with the form it
 * needs. Loaded only by a test build (`module.ts` guards the import). The host does the work; the
 * ids here are the host's `apply` cases. Adding a cheat is one entry here and one case there.
 */
import { definePageTools, type PerfColumn } from "@games/react";
import { createElement } from "react";
import { sharedSprites } from "../art/shared";
import { spriteStats } from "../art/sprites";
import { perfStats } from "../client/perfstats";
import { ITEM_NAMES } from "../client/slots";
import { ItemIcon } from "../client/Ui";
import { game } from "../game";
import { ITEM_IDS } from "../items";
import type { Head } from "../types";
import { CHEAT } from "./constants";

const kb = (bytes: number): string => (bytes / 1000).toFixed(1);

/** The head's size as it is committed: the world's data is never in it (2C). */
const headBytes = (head: Head): number => new TextEncoder().encode(JSON.stringify(head)).length;

/** What the performance recorder logs each frame, from integers the loop and the renderer keep. */
const PERF_COLUMNS: PerfColumn[] = [
  { name: "drawMs" },
  { name: "simMs" },
  { name: "zoom" },
  { name: "viewW" },
  { name: "viewH" },
  { name: "devW" },
  { name: "devH" },
  { name: "dpr" },
  { name: "tilesVisited" },
  { name: "tilesDrawn" },
  { name: "spritesDrawn" },
  { name: "beltItems" },
  { name: "buildings" },
  { name: "labels" },
  { name: "players" },
  { name: "tick" },
  { name: "snapshots", cumulative: true },
  { name: "spritesMade" },
  { name: "spriteMB" },
  { name: "cached" },
  { name: "chunksDrawn" },
  { name: "chunksPainted" },
  { name: "staticsRedrawn" },
  { name: "chunkMB" },
  { name: "chunksKept" },
];

export const pageTools = definePageTools<Head>({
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
      label: "Head size",
      read: (head) => `${kb(headBytes(head))} KB`,
    },
    { id: "grid", label: "Chunk grid", read: () => "on" },
  ],
  perf: {
    columns: PERF_COLUMNS,
    // The order is PERF_COLUMNS'; no allocation.
    read(out) {
      const s = perfStats;
      const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
      out[0] = s.drawMs;
      out[1] = s.simMs;
      out[2] = s.zoom;
      out[3] = s.viewW;
      out[4] = s.viewH;
      out[5] = Math.round(s.viewW * dpr);
      out[6] = Math.round(s.viewH * dpr);
      out[7] = dpr;
      out[8] = s.tilesVisited;
      out[9] = s.tilesDrawn;
      out[10] = s.spritesDrawn;
      out[11] = s.beltItems;
      out[12] = s.buildings;
      out[13] = s.labels;
      out[14] = s.players;
      out[15] = s.tick;
      out[16] = s.snapshots;
      out[17] = spriteStats.made;
      out[18] = spriteStats.bytes / 1048576;
      out[19] = s.cached;
      out[20] = s.chunksDrawn;
      out[21] = s.chunksPainted;
      out[22] = s.staticsRedrawn;
      out[23] = s.chunkMB;
      out[24] = s.chunksKept;
    },
    info: (world) => ({
      game: "mine-or-die",
      gameVersion: game.version,
      seed: world.seed,
      generator: world.gen,
      side: world.settings.side,
      spriteScale: sharedSprites().scale,
      players: world.seats.length,
      bots: Object.keys(world.bots ?? {}).length,
      day: world.day,
    }),
  },
});
