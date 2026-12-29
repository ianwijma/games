import { expect, test } from "vitest";
import { Limits, network, PER_HOUR } from "./limits";

test("one home with IPv6 is one address, and an IPv4 one in its clothes stays what it is", () => {
  const home = network("2001:db8:1:2::1");
  expect(network("2001:DB8:1:2:ffff:1:2:3")).toBe(home);
  expect(network("2001:0db8:0001:0002::9")).toBe(home);
  expect(network("2001:db8:1:3::1")).not.toBe(home);
  expect(network("::1")).toBe("0:0:0:0");
  expect(network("::ffff:1.2.3.4")).toBe("1.2.3.4");
  expect(network(" 1.2.3.4 ")).toBe("1.2.3.4");
});

test("one that is taken back does not count, and only that one", () => {
  const limits = new Limits();
  const all = Array.from({ length: PER_HOUR }, () => limits.hit("a", 1000));
  expect(limits.hit("a", 1000)).toBeNull();
  all[3]?.();
  all[3]?.();
  expect(limits.hit("a", 1000)).not.toBeNull();
  expect(limits.hit("a", 1000)).toBeNull();
});
