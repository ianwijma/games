/**
 * The list of cheats for the shared panel of the test tools, which also has the frame counter, the ping and the speed
 * recorder. The phone has the same ones in its cheat app. Only in a test build.
 */
import { definePageTools } from "@games/react";
import type { Head } from "../room/game";
import { CARS, HOURS, LEFTS, MOST_CASH, SKIES } from "./lists";

export const pageTools = definePageTools<Head>({
  groups: [{ id: "city", label: "The city" }],
  tools: [
    {
      ...{ id: "cash", group: "city", label: "Give me cash" },
      params: [
        {
          ...{ kind: "number", name: "n", label: "Dollars", min: 1, max: MOST_CASH, value: 1000 },
          presets: [1000, 10_000],
        },
      ],
    },
    {
      ...{ id: "bank", group: "city", label: "Quota: money in the bank" },
      params: [
        {
          ...{ kind: "number", name: "n", label: "Dollars", min: 1, max: MOST_CASH, value: 5000 },
          presets: [1000, 5000],
        },
      ],
    },
    {
      ...{ id: "left", group: "city", label: "Quota: time left" },
      params: [{ kind: "choice", name: "left", label: "Left", options: [...LEFTS] }],
    },
    {
      ...{ id: "hour", group: "city", label: "Change the time" },
      params: [{ kind: "choice", name: "hour", label: "Hour", options: [...HOURS] }],
    },
    {
      ...{ id: "weather", group: "city", label: "Change the weather" },
      params: [{ kind: "choice", name: "sky", label: "Weather", options: [...SKIES] }],
    },
    {
      ...{ id: "car", group: "city", label: "Get a car" },
      params: [
        {
          ...{ kind: "choice", name: "car", label: "Car" },
          options: CARS.map(({ name, label }) => ({ value: name, label })),
        },
      ],
    },
  ],
});
