"use client";
import { type AnyGameModule, GameShell } from "@games/react";
import { useEffect, useState } from "react";
import { relayUrl } from "../../src/relay";
import { moveSite } from "../../src/updater";
import { siteVersion } from "../../src/version";

const readHash = () => decodeURIComponent(location.hash.slice(1)) || null;

/**
 * The same as `[game]/GameClient`, for a game that is not in the catalog yet: a game in the catalog is
 * also in the next release.
 */
export function Room() {
  const [module, setModule] = useState<AnyGameModule | null>(null);
  // undefined until the hash has been read (it does not exist during prerendering)
  const [code, setCode] = useState<string | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCode(readHash());
    let cancelled = false;
    import("@games/crime-or-die/room")
      .then((m) => !cancelled && setModule(m.crimeOrDie))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return <p role="alert">Could not load the game. Try reloading the page.</p>;
  if (!module || code === undefined) return <p role="status">Loading...</p>;
  return (
    <GameShell
      game={module}
      relayUrl={relayUrl}
      initialCode={code}
      moveSite={moveSite}
      siteVersion={siteVersion}
      onCodeChange={(next) => {
        const url = `${location.pathname}${location.search}${next ? `#${next}` : ""}`;
        history.replaceState(null, "", url);
      }}
    />
  );
}
