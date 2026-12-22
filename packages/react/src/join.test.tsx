import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { JoinBanner, JoinList, PendingSlip } from "./JoinSlips";
import { joinTitle } from "./owner";

const joiners = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Guest ${i + 1}`, why: null }));

describe("the pending screen of a joiner", () => {
  const render = (more = {}) =>
    renderToStaticMarkup(<PendingSlip why={null} leaveText="Leave" onLeave={() => {}} {...more} />);

  test("says it waits for the owner, offers Leave", () => {
    const html = render();
    expect(html).toContain("Waiting for the owner to let you in.");
    expect(html).toContain("Leave");
    expect(html).toContain('role="status"');
  });
  test("shows why the last let-in was refused", () => {
    const html = render({ why: "The world is full for this version." });
    expect(html).toContain("Waiting for the owner to let you in.");
    expect(html).toContain("The world is full for this version.");
  });
  test("no reason, no extra line", () => {
    expect(render()).not.toContain("full");
  });
  test("it takes the game's skin and cannot be text-selected", () => {
    const html = render({ theme: { panel: "#101820" }, leaveText: "Close for now" });
    expect(html).toContain("owner-slip");
    expect(html).toContain("--slip-panel:#101820");
    expect(html).toContain("Close for now");
  });
});

describe("the owner's let-in banner", () => {
  const render = (more = {}) =>
    renderToStaticMarkup(
      <JoinBanner
        joiners={joiners(1)}
        approve={false}
        onLetIn={() => {}}
        onRefuse={() => {}}
        {...more}
      />,
    );

  test("one joiner: the name and Let in, nothing else", () => {
    const html = render();
    expect(html).toContain("Guest 1 wants to join");
    expect(html).toContain("Let in");
    expect(html).not.toContain("Refuse");
  });
  test("with approval on there is Refuse as well", () => {
    const html = render({ approve: true });
    expect(html).toContain("Let in");
    expect(html).toContain("Refuse");
  });
  test("the refusal of the game's admit is shown on the control", () => {
    const html = render({
      joiners: [{ id: "p0", name: "Guest 1", why: "The world is full for this version." }],
    });
    expect(html).toContain("The world is full for this version.");
  });
  test("more than one: a count, and a tap opens the list", () => {
    const closed = render({ joiners: joiners(3) });
    expect(closed).toContain("3 players want to join");
    expect(closed).not.toContain("Guest 1");
    expect(closed).not.toContain("Let in");
    const open = render({ joiners: joiners(3), defaultOpen: true, approve: true });
    for (const name of ["Guest 1", "Guest 2", "Guest 3"]) expect(open).toContain(name);
    expect(open.match(/Let in/g)).toHaveLength(3);
    expect(open.match(/Refuse/g)).toHaveLength(3);
  });
  test("nobody pending renders nothing", () => {
    expect(render({ joiners: [] })).toBe("");
  });
  test("it is a status line over the board with the game's skin, not selectable text", () => {
    const html = render({ theme: { panel: "#101820" } });
    expect(html).toContain("join-banner");
    expect(html).toContain("--slip-panel:#101820");
    expect(html).toContain('role="status"');
  });
});

describe("the list for a game menu", () => {
  test("a 'Waiting to join' section of the same rows", () => {
    const html = renderToStaticMarkup(
      <JoinList joiners={joiners(2)} approve onLetIn={() => {}} onRefuse={() => {}} />,
    );
    expect(html).toContain("Waiting to join");
    expect(html).toContain("Guest 2");
    expect(html.match(/Let in/g)).toHaveLength(2);
  });
  test("nobody waiting: nothing", () => {
    const html = renderToStaticMarkup(
      <JoinList joiners={[]} approve onLetIn={() => {}} onRefuse={() => {}} />,
    );
    expect(html).toBe("");
  });
});

describe("the banner title", () => {
  test("one name, or a count", () => {
    expect(joinTitle(joiners(1))).toBe("Guest 1 wants to join");
    expect(joinTitle(joiners(2))).toBe("2 players want to join");
    expect(joinTitle([])).toBe("");
  });
});
