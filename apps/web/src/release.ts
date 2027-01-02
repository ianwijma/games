/** What a build calls itself in things that people keep, such as a map link or a level file of Crime or Die. */

export interface ReleaseName {
  /** For people: `0.9.0`, `0.8.0-pr-123` in a preview, `0.8.0-sha-abc1234` on develop, `0.8.0-dev` on your own machine. */
  release: string;
  /**
   * Two builds that people can open and that have the same one came from the same code. So a preview has its commit in it: two pushes
   * to a pull request share the name above. Empty when that is not sure: on your own machine, and for `pr-0-pictures`, that CI gives to
   * both sides of a comparison. A dry run has the name of the release it tries, and nobody can open that one.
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
  const whole = `${latest}-${name}`;
  const preview = /^(pr-\d+)-(.*)$/.exec(name);
  if (preview) {
    const [, pull, commit = ""] = preview;
    return { release: `${latest}-${pull}`, build: /^[0-9a-f]{7,40}$/.test(commit) ? whole : "" };
  }
  if (name.startsWith("sha-")) return { release: whole, build: whole };
  return { release: `${latest}-dev`, build: "" };
}
