// `describe` of Node, but red when its body throws. In Node 22, also the one on CI, such a body only means that its tests are not there:
// 0 tests, 0 failures, and all is well.
import { describe as open, test } from "node:test";

export const describe = (name, body) =>
  open(name, () => {
    const isRed = (error) =>
      test("the tests in here can be made", () => {
        throw error;
      });
    try {
      // Nobody waits for it, so the tests behind its first `await` would come too late, or never.
      if (body() instanceof Promise) isRed(new Error("The body of a describe cannot be async"));
    } catch (error) {
      isRed(error);
    }
  });
