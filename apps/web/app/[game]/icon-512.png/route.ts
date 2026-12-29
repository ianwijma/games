import { drawIcon, everyGame, SIZES } from "../../../src/home-screen";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = everyGame;

export async function GET(_: Request, { params }: { params: Promise<{ game: string }> }) {
  return drawIcon((await params).game, SIZES.android);
}
