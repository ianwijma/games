"use client";

import { useEffect, useState } from "react";
import { startUpdater, updateNow } from "./updater";

/**
 * Starts the service worker and the version check once per page load. Shows nothing, until there is a newer
 * version while somebody is busy with this page: then a slip that lets them choose the moment.
 */
export function SiteUpdater() {
  const [latest, setLatest] = useState<string | null>(null);
  /** The version they said "Later" to. The next one asks again. */
  const [later, setLater] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  useEffect(() => startUpdater(setLatest), []);
  if (latest === null || latest === later) return null;
  return (
    <div role="status" aria-live="polite" className="toast update-notice">
      <div className="flex-1">
        <strong className="block">A new version is out</strong>
        <span>Reload when it suits you.</span>
      </div>
      <button
        type="button"
        className="btn small primary"
        disabled={going}
        onClick={() => {
          setGoing(true);
          void updateNow(latest).finally(() => setGoing(false));
        }}
      >
        {going ? "Loading…" : "Reload"}
      </button>
      <button type="button" className="btn small" onClick={() => setLater(latest)}>
        Later
      </button>
    </div>
  );
}
