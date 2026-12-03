"use client";

import { useEffect } from "react";
import { startUpdater } from "./updater";

/** Renders nothing: starts the service worker and the version check once per page load. */
export function SiteUpdater() {
  useEffect(() => startUpdater(), []);
  return null;
}
