import { everyGame, manifestOf } from "../../../src/home-screen";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = everyGame;

export async function GET(_: Request, { params }: { params: Promise<{ game: string }> }) {
  return Response.json(manifestOf((await params).game));
}
