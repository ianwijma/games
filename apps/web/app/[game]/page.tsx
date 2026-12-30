import { notFound } from "next/navigation";
import { findCatalogEntry } from "../../src/catalog";
import { everyGame, homeScreen } from "../../src/home-screen";
import { NoZoom } from "../../src/NoZoom";
import { gameViewport } from "../../src/viewport";
import { GameClient } from "./GameClient";

export const dynamicParams = false;
export const viewport = gameViewport;

export const generateStaticParams = everyGame;

export async function generateMetadata({ params }: { params: Promise<{ game: string }> }) {
  const entry = findCatalogEntry((await params).game);
  if (!entry) return {};
  return { title: entry.title, description: entry.description, ...homeScreen(entry.slug) };
}

export default async function GamePage({ params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!findCatalogEntry(game)) notFound();
  return (
    <>
      <NoZoom />
      <GameClient slug={game} />
    </>
  );
}
