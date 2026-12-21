"use client";
import { createContext, useContext } from "react";
import type { TestToolsApi } from "./types";

/** Null whenever test tools are off, which is always the case in a release build. */
export const TestToolsContext = createContext<TestToolsApi | null>(null);

/** The cheat panel's handle for a game's own UI (menu entry, tile taps), or null when off. */
export function useTestTools(): TestToolsApi | null {
  return useContext(TestToolsContext);
}
