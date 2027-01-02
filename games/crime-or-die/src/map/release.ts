/**
 * Which release of the game this is. The site works the names out when it is built: `apps/web/src/release.ts` says how. A test has no site,
 * so there it is "dev". The command line gives itself a name in Node, and the page that it opens is "dev" too.
 */

/** The bundler replaces `process.env.NEXT_PUBLIC_*`; this package does not load Node's types. */
declare const process: { env: { NEXT_PUBLIC_RELEASE?: string; NEXT_PUBLIC_BUILD?: string } };
/** Without a build nobody replaces them, and a browser has no `process`: so it is on the page of `cli/map.mjs`. Then there is no name. */
function named(read: () => string | undefined): string | null {
  try {
    return read() || null;
  } catch {
    return null;
  }
}

/** For people: `0.9.0`, or `0.8.0-pr-123` in a preview. Two pushes to one pull request have the same one. */
export const RELEASE: string = named(() => process.env.NEXT_PUBLIC_RELEASE) ?? "dev";
/**
 * The same only for the very same code, so with the commit of a preview in it. Null on your own machine, where the code changes under
 * it: then nothing that was made before can be trusted to be what this code makes.
 */
export const BUILD: string | null = named(() => process.env.NEXT_PUBLIC_BUILD);
/**
 * Whether the name of this release is that of one piece of code. Not in a preview and not on your own machine: there something with this
 * name can be made by another map maker.
 */
export const IS_EXACT = BUILD === RELEASE;
