import { notFound } from "next/navigation";
import { findRoutableEntry, routableCatalog } from "../../src/dev-catalog";
import { GameClient } from "./GameClient";

export const dynamicParams = false;

// The catalog, plus the dev-only games under `next dev` (src/dev-catalog.ts).
export const generateStaticParams = () => routableCatalog.map((g) => ({ game: g.slug }));

export async function generateMetadata({ params }: { params: Promise<{ game: string }> }) {
  const entry = findRoutableEntry((await params).game);
  return entry ? { title: entry.title, description: entry.description } : {};
}

export default async function GamePage({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!findRoutableEntry(game)) notFound();
  return <GameClient slug={game} />;
}
