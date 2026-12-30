// Makes one script of the relay of a checkout, for in the page: see `socket.js`.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "vite";

const SOCKET = readFileSync(join(import.meta.dirname, "socket.js"), "utf8");

/** `root`: the checkout that the site was built from. Each side plays through its own relay, as after a release. */
export async function relayOf(root) {
  const made = await build({
    ...{ root, configFile: false, logLevel: "error" },
    build: {
      ...{ write: false, minify: false },
      lib: {
        entry: join(root, "packages/relay-core/src/index.ts"),
        ...{ name: "theRelay", formats: ["iife"], fileName: "relay" },
      },
    },
  });
  const [{ output }] = Array.isArray(made) ? made : [made];
  // `var` at the top of a script that a page gets this way is not always there for the next one.
  return `${output[0].code}\nglobalThis.theRelay = theRelay;\n${SOCKET}`;
}
