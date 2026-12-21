/**
 * Games that exist only under `next dev` and in PR previews (slice 1A of Mine or Die opens at
 * /mine-or-die for demo D1 before the game is released). The same entry shape as `catalog.ts`, and
 * plain data for the same reason. `NEXT_PUBLIC_DEV_GAMES` is set in `next.config.ts`; in a release
 * build it is empty, the list is empty and the entry is dropped from the bundle, so the overview
 * page (which lists these first in dev and previews), the relay's ALLOWED_GAMES
 * (`scripts/game-ids.mjs` reads `catalog.ts` only) and the static export never see it.
 *
 * 1B moves the entry into `catalog.ts` and deletes this file.
 */
import { catalog } from "./catalog";

export type DevSlug = "mine-or-die";

export interface DevEntry {
  slug: DevSlug;
  title: string;
  description: string;
}

export const devCatalog: readonly DevEntry[] =
  process.env.NEXT_PUBLIC_DEV_GAMES === "1"
    ? [
        {
          slug: "mine-or-die",
          title: "Mine or Die",
          description:
            "Mine, build and feed the pit to meet the daily quota. 1 to 4 players, co-op.",
        },
      ]
    : [];

/** Every game that has a page: the catalog, plus the dev-only games in development. */
export const routableCatalog: readonly { slug: string; title: string; description: string }[] = [
  ...catalog,
  ...devCatalog,
];

export const findRoutableEntry = (slug: string) => routableCatalog.find((g) => g.slug === slug);
