"use client";
import type { PlayerId } from "@games/game";
import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import type { AnyGameModule } from "../types";
import { TestToolsContext } from "./context";
import type { PageTools, TestToolsApi, ToolSession } from "./types";

/** The bundler replaces `process.env.NEXT_PUBLIC_TEST_TOOLS`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_TEST_TOOLS?: string } };

/** What the lazily loaded panel host gets (see `Host.tsx`). */
export interface HostProps {
  page: PageTools<unknown>;
  session: ToolSession;
  me: PlayerId | null;
  /** The page's copy of the game, or null before the first one. */
  world: unknown;
  /** The latest tick this page knows, or null. */
  tick: number | null;
  /** Called with the handle once the panel is ready, and again whenever it changes. */
  onApi(api: TestToolsApi | null): void;
}

/**
 * Wraps a room. In a release build the check below folds to false and the `import()` calls go with
 * it, so the panel, its CSS and the game's tools never reach the bundle. When on, it loads the
 * panel and the game's tools and makes `useTestTools()` return the panel's handle.
 */
export function TestToolsGate({
  game,
  session,
  me,
  world,
  tick,
  children,
}: {
  game: AnyGameModule;
  session: ToolSession;
  me: PlayerId | null;
  world: unknown;
  tick: number | null;
  children: ReactNode;
}) {
  const [loaded, setLoaded] = useState<{
    Host: ComponentType<HostProps>;
    page: PageTools<unknown>;
  } | null>(null);
  const [api, setApi] = useState<TestToolsApi | null>(null);
  const loader = game.testTools;
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_TEST_TOOLS === "1" && loader) {
      let cancelled = false;
      void Promise.all([import("./Host"), loader()]).then(([host, page]) => {
        if (!cancelled) setLoaded({ Host: host.TestToolsHost, page });
      });
      return () => {
        cancelled = true;
      };
    }
  }, [loader]);
  const Host = loaded?.Host;
  return (
    <TestToolsContext.Provider value={api}>
      {children}
      {Host && loaded && (
        <Host
          page={loaded.page}
          session={session}
          me={me}
          world={world}
          tick={tick}
          onApi={setApi}
        />
      )}
    </TestToolsContext.Provider>
  );
}
