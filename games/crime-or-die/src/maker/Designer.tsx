"use client";

/**
 * The map generator page. Left: what the map is (waits for Regenerate). Right: how you look at it
 * (at once). On a phone the same panels open from the buttons in the corners.
 *
 * These are the two ways in: a page of its own, and over a lobby. What the page does is in `studio.tsx`.
 */
// Before all others, as in a room: see `maker.css`.
import "../designer/designer.css";
import { useEffect, useState } from "react";
import { type FromLink, fromQuery, GENERATOR_VERSION } from "../map/link";
import type { Settings } from "../map/settings";
import type { FromLobby } from "../room/lobbymaker";
import { Studio } from "./studio";
import "./maker.css";

/** The settings come from the address, which only exists in the browser. */
export function Designer() {
  const [link, setLink] = useState<FromLink | null>(null);
  useEffect(() => setLink(fromQuery(window.location.search)), []);
  return <div className="cod-designer">{link && <Studio link={link} />}</div>;
}

/** The same page over a lobby: every setting on the left, less on the right, and no walking or driving. */
export function MapMaker({ settings, lobby }: { settings: Settings; lobby: FromLobby }) {
  const [link] = useState((): FromLink => {
    // Without traffic and people a big city is lighter to look at.
    const calm = { "show-cars": false, "show-people": false, "day-length": 0, "view-height": 0 };
    const own = { ...settings, ...calm };
    const { preset } = lobby;
    return { settings: own, generator: GENERATOR_VERSION, preset, code: null, unknown: [] };
  });
  return (
    <div className="cod-designer">
      <Studio link={link} lobby={lobby} />
    </div>
  );
}
