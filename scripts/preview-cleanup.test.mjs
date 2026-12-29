// Run with `npm run check` (or `node --test scripts/preview-cleanup.test.mjs`).
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { comment, fromNode, MARKER, plan } from "./preview-cleanup.mjs";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-27T00:00:00Z");
const RULES = { now: NOW, maxAgeDays: 7, maxPreviews: 10 };

/** A PR whose head commit and label are both `days` old. */
const pr = (number, days, more = {}) => ({
  number,
  sha: "0123456789abcdef0123456789abcdef01234567",
  labels: ["preview", ...(more.keep ? ["preview-keep"] : [])],
  committedAt: NOW - days * DAY,
  labelledAt: NOW - (more.labelledDays ?? days) * DAY,
});

/** Twelve PRs: 1 is the oldest (1.2 days), 12 the newest (0.1 days). */
const twelve = () => Array.from({ length: 12 }, (_, i) => pr(i + 1, (12 - i) / 10));

/** `{ number: reason }` of what goes off. */
const off = (prs, rules = RULES) =>
  Object.fromEntries(
    plan(prs, rules)
      .filter((p) => p.off)
      .map((p) => [p.number, p.off]),
  );

describe("plan", () => {
  test("keeps the newest previews up to the limit", () => {
    assert.deepEqual(off(twelve()), { 1: "limit", 2: "limit" });
    assert.deepEqual(off(twelve().slice(2)), {});
  });

  test("does not depend on the order of the list", () => {
    assert.deepEqual(off(twelve().reverse()), { 1: "limit", 2: "limit" });
  });

  test("preview-keep stays on and does not count for the limit", () => {
    const prs = twelve();
    prs[0] = pr(1, 1.2, { keep: true });
    prs[11] = pr(12, 0.1, { keep: true });
    assert.deepEqual(off(prs), {});
    assert.deepEqual(off([...prs, pr(13, 0.05)]), { 2: "limit" });
  });

  test("goes off after the maximum age, also below the limit", () => {
    assert.deepEqual(off([pr(1, 7.01), pr(2, 6.99)]), { 1: "age" });
  });

  test("preview-keep skips the maximum age", () => {
    assert.deepEqual(off([pr(1, 90, { keep: true })]), {});
  });

  test("adding the label again on an old commit starts the age again", () => {
    assert.deepEqual(off([pr(1, 30, { labelledDays: 6 })]), {});
    assert.deepEqual(off([pr(1, 30, { labelledDays: 8 })]), { 1: "age" });
  });

  test("adding the label again makes an old PR the newest", () => {
    const prs = twelve();
    prs[0] = pr(1, 1.2, { labelledDays: 0 });
    assert.deepEqual(off(prs), { 2: "limit", 3: "limit" });
  });

  test("a push makes an old PR the newest", () => {
    const prs = twelve();
    prs[0] = pr(1, 0, { labelledDays: 1.2 });
    assert.deepEqual(off(prs), { 2: "limit", 3: "limit" });
  });

  test("an unknown label time counts as the time of the commit", () => {
    const prs = twelve().map((p) => ({ ...p, labelledAt: null }));
    assert.deepEqual(off(prs), { 1: "limit", 2: "limit" });
  });

  test("on the same time the higher PR number is the newest", () => {
    assert.deepEqual(off([pr(1, 1), pr(2, 1)], { ...RULES, maxPreviews: 1 }), { 1: "limit" });
  });
});

describe("fromNode", () => {
  const node = (events) => ({
    number: 87,
    headRefOid: "abc",
    labels: { nodes: [{ name: "preview" }, { name: "preview-keep" }] },
    commits: { nodes: [{ commit: { committedDate: "2026-12-25T14:31:19Z" } }] },
    timelineItems: { nodes: events },
  });

  test("takes the last time the preview label was added", () => {
    const read = fromNode(
      node([
        { createdAt: "2026-12-25T14:21:17Z", label: { name: "preview" } },
        { createdAt: "2026-12-26T10:00:00Z", label: { name: "preview" } },
        { createdAt: "2026-12-26T23:34:42Z", label: { name: "preview-keep" } },
      ]),
    );
    assert.deepEqual(read, {
      number: 87,
      sha: "abc",
      labels: ["preview", "preview-keep"],
      committedAt: Date.parse("2026-12-25T14:31:19Z"),
      labelledAt: Date.parse("2026-12-26T10:00:00Z"),
    });
  });

  test("has no label time without such an event, also when a label was deleted", () => {
    const read = fromNode(node([{ createdAt: "2026-12-26T10:00:00Z", label: null }]));
    assert.equal(read.labelledAt, null);
  });
});

describe("comment", () => {
  const options = { repo: "owner/name", ...RULES };

  test("starts with the marker, so preview.yml finds it again", () => {
    for (const reason of ["age", "limit"]) {
      assert.ok(comment({ ...pr(1, 8), off: reason }, options).startsWith(`${MARKER}\n`));
    }
  });

  test("says why, and how to keep the preview", () => {
    const age = comment({ ...pr(1, 8), off: "age" }, options);
    assert.match(age, /owner\/name\/commit\/0123456789abcdef/);
    assert.match(age, /more than 7 days since the last push/);
    const limit = comment({ ...pr(1, 1), off: "limit" }, options);
    assert.match(limit, /only the newest 10 previews stay on/);
    for (const text of [age, limit]) assert.match(text, /`preview-keep`/);
  });
});
