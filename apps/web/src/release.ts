/** What a build calls itself in things that people keep, such as a map link or a level file of Crime or Die. */

export interface ReleaseName {
  /** For people: `0.9.0`, `0.8.0-pr-123` in a preview, `0.8.0-sha-abc1234` on develop, `0.8.0-dev` on your own machine. */
  release: string;
  /**
   * Two builds with the same one came from the same code. So a preview has its commit in it: two pushes to a pull request share the
   * name above. Empty on your own machine, where the code changes under it.
   */
  build: string;
}

/**
 * @param site `NEXT_PUBLIC_SITE_VERSION`: the release, `sha-<short>` or `pr-<n>-<sha>`. Empty on your own machine.
 * @param latest The version in the root `package.json`: the last release.
 */
export function releaseName(site: string | undefined, latest: string): ReleaseName {
  const name = site ?? "";
  if (/^\d+\.\d+\.\d+/.test(name)) return { release: name, build: name };
  const build = `${latest}-${name}`;
  const preview = /^pr-\d+(?=-)/.exec(name);
  if (preview) return { release: `${latest}-${preview[0]}`, build };
  if (name.startsWith("sha-")) return { release: build, build };
  return { release: `${latest}-dev`, build: "" };
}
