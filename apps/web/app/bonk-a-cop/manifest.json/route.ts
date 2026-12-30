import { manifestOf } from "../../../src/home-screen";

export const dynamic = "force-static";

export const GET = () => Response.json(manifestOf("bonk-a-cop"));
