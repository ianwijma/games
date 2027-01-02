import { expect, test } from "vitest";
import own from "../../../package.json";
import config from "../next.config";
import { releaseName } from "./release";

test("a release has its own version, also a candidate", () => {
  expect(releaseName("0.9.0", "0.9.0")).toEqual({ release: "0.9.0", build: "0.9.0" });
  // A dry run builds before the version in `package.json` goes up.
  expect(releaseName("1.0.0-rc.1", "0.9.0").release).toBe("1.0.0-rc.1");
});

test("a preview has the last release and its pull request, and every push is another build", () => {
  const of = (commit: string) => releaseName(`pr-123-${commit}`, "0.8.0");
  const [first, second] = [of("0e87b6bbc"), of("21d549642")];
  expect(first).toEqual({ release: "0.8.0-pr-123", build: "0.8.0-pr-123-0e87b6bbc" });
  expect(second.release).toBe(first.release);
  expect(second.build).not.toBe(first.build);
  // CI gives this name to both sides of a comparison.
  expect(releaseName("pr-0-pictures", "0.8.0")).toEqual({ release: "0.8.0-pr-0", build: "" });
});

test("develop has its commit", () => {
  const name = "0.8.0-sha-21d5496";
  expect(releaseName("sha-21d5496", "0.8.0")).toEqual({ release: name, build: name });
});

test("your own machine says so, and never that two builds are the same", () => {
  for (const site of [undefined, "", "dev"]) {
    expect(releaseName(site, "0.8.0")).toEqual({ release: "0.8.0-dev", build: "" });
  }
});

test("the site is built with these names", () => {
  // The tests run without a site version.
  const { release, build } = releaseName(process.env.NEXT_PUBLIC_SITE_VERSION, own.version);
  expect(config.env).toMatchObject({ NEXT_PUBLIC_RELEASE: release, NEXT_PUBLIC_BUILD: build });
});
