/**
 * Games that exist only under `next dev` (slice 1A of Mine or Die opens at /mine-or-die for demo D1
 * before the game is released). The same entry shape as `catalog.ts`, and plain data for the same
 * reason. In a production build `process.env.NODE_ENV` is replaced by "production", the list is
 * empty and the entry is dropped from the bundle, so the overview page, the relay's ALLOWED_GAMES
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
  process.env.NODE_ENV === "development"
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
