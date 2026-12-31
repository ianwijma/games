// `describe` of Node, but red when its body throws. In Node 22, also the one on CI, such a body only means that its tests are not there:
// 0 tests, 0 failures, and all is well.
import { describe as open, test } from "node:test";

export const describe = (name, body) =>
  open(name, () => {
    try {
      body();
    } catch (error) {
      test("the tests in here can be made", () => {
        throw error;
      });
    }
  });
