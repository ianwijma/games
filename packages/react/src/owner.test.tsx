import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { OwnerSlip } from "./OwnerSlips";
import {
  formatCountdown,
  type OwnerTheme,
  ownerClosed,
  ownerClosedTitle,
  ownerScreen,
  ownerThemeStyle,
} from "./owner";
import { Closed, closedMessage, refusedText } from "./Room";

describe("closed message by reason", () => {
  test("a seat kicked while playing was removed", () => {
    expect(closedMessage("kicked")).toBe("You were removed from the game.");
    expect(closedMessage("kicked", undefined, false)).toBe("You were removed from the game.");
  });
  test("a seat kicked while waiting for the let-in was refused", () => {
    expect(closedMessage("kicked", undefined, true)).toBe(refusedText);
    expect(refusedText).not.toMatch(/removed/);
  });
  test("refused changes only the kicked text", () => {
    expect(closedMessage("left", undefined, true)).toBe("You left the game.");
    expect(closedMessage("room-closed", undefined, true)).toBe("The room was closed.");
    expect(closedMessage("other", "Custom", true)).toBe("Custom");
    expect(closedMessage("other")).toBe("The game has ended.");
  });
  test("the screen shows it with a way back", () => {
    const html = renderToStaticMarkup(<Closed reason="kicked" refused onExit={() => {}} />);
    expect(html).toContain("The owner didn&#x27;t let you in this time.");
    expect(html).toContain("Back to start");
    expect(html).not.toContain("removed");
  });
});

describe("countdown", () => {
  test("mm:ss, rounded up, never negative", () => {
    expect(formatCountdown(120_000)).toBe("2:00");
    expect(formatCountdown(119_001)).toBe("2:00");
    expect(formatCountdown(61_000)).toBe("1:01");
    expect(formatCountdown(59_999)).toBe("1:00");
    expect(formatCountdown(9_000)).toBe("0:09");
    expect(formatCountdown(1)).toBe("0:01");
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(-5_000)).toBe("0:00");
    expect(formatCountdown(3_600_000)).toBe("60:00");
  });
});

describe("which slip", () => {
  const room = (deadline: number | null, loading = false) => ({ creator: "o", deadline, loading });
  test("a guest waits while the relay counts down, and while the owner loads", () => {
    expect(ownerScreen(room(1_000), "g", false)).toBe("waiting");
    expect(ownerScreen(room(null, true), "g", false)).toBe("loading");
    expect(ownerScreen(room(null), "g", false)).toBeNull();
  });
  test("a guest keeps the loading slip until the world's full game arrives", () => {
    expect(ownerScreen(room(null), "g", false, true)).toBe("loading");
    expect(ownerScreen(room(1_000), "g", false, true)).toBe("waiting");
    expect(ownerScreen(null, "g", false, true)).toBeNull();
  });
  test("the owner's own page keeps the loading slip until its world is in (a reload)", () => {
    expect(ownerScreen(room(null), "o", false, true)).toBe("loading");
    expect(ownerScreen(room(null), "o", true, true), "a failed load says so").toBe("load-failed");
  });
  test("the countdown wins over a stale loading flag", () => {
    expect(ownerScreen(room(1_000, true), "g", false)).toBe("waiting");
  });
  test("the owner sees only a failed load", () => {
    expect(ownerScreen(room(1_000), "o", false)).toBeNull();
    expect(ownerScreen(room(null, true), "o", false)).toBeNull();
    expect(ownerScreen(room(null, true), "o", true)).toBe("load-failed");
  });
  test("a room without a fixed owner has none", () => {
    expect(ownerScreen(null, "g", false)).toBeNull();
    expect(ownerScreen(null, "o", true)).toBeNull();
  });
});

describe("closed worlds", () => {
  test("a guest is told why", () => {
    expect(ownerClosed(true, false, "room-closed", "owner-gone")).toBe("gone");
    expect(ownerClosed(true, false, "room-closed", "owner-left")).toBe("left");
  });
  test("the owner who was away finds nobody", () => {
    expect(ownerClosed(true, true, "resume-failed", undefined, "room-not-found")).toBe("away");
    expect(ownerClosed(true, true, "room-closed", "owner-gone")).toBe("away");
  });
  test("a guest whose room is gone on resume hears the owner did not come back", () => {
    expect(ownerClosed(true, false, "resume-failed", undefined, "room-not-found")).toBe("gone");
  });
  test("a lost seat (bad-token) or an unknown cause keeps the generic screen", () => {
    expect(ownerClosed(true, true, "resume-failed", undefined, "bad-token")).toBeNull();
    expect(ownerClosed(true, false, "resume-failed", undefined, "bad-token")).toBeNull();
    expect(ownerClosed(true, true, "resume-failed")).toBeNull();
    expect(ownerClosed(true, false, "resume-failed")).toBeNull();
  });
  test("other closes and other games keep the usual screen", () => {
    expect(ownerClosed(true, false, "kicked")).toBeNull();
    expect(ownerClosed(true, true, "kicked")).toBeNull();
    expect(ownerClosed(false, false, "room-closed", "owner-gone")).toBeNull();
    expect(ownerClosed(false, true, "resume-failed", undefined, "room-not-found")).toBeNull();
    expect(ownerClosed(true, false, "room-closed", "update")).toBeNull();
  });
  test("the closed screen says it", () => {
    const html = (props: Partial<Parameters<typeof Closed>[0]>) =>
      renderToStaticMarkup(
        <Closed reason="room-closed" onExit={() => {}} onReload={() => {}} {...props} />,
      );
    expect(html({ fixed: true, why: "owner-gone" })).toContain(ownerClosedTitle.gone);
    expect(html({ fixed: true, why: "owner-left" })).toContain(ownerClosedTitle.left);
    expect(
      html({ fixed: true, isOwner: true, reason: "resume-failed", code: "room-not-found" }),
    ).toContain(ownerClosedTitle.away);
    expect(html({ fixed: true, reason: "resume-failed", code: "room-not-found" })).toContain(
      ownerClosedTitle.gone,
    );
    // A game without the opt-in keeps "Disconnected".
    expect(html({ why: "owner-gone" })).toContain("Disconnected");
    // An update close still offers Reload.
    expect(html({ fixed: true, why: "update" })).toContain("Reload");
  });
});

describe("theme", () => {
  test("only what is set becomes a custom property", () => {
    const theme: OwnerTheme = { panel: "#111", text: "#eee", buttonText: "#000" };
    expect(ownerThemeStyle(theme)).toEqual({
      "--slip-panel": "#111",
      "--slip-text": "#eee",
      "--slip-button-text": "#000",
    });
    expect(ownerThemeStyle(undefined)).toBeUndefined();
    expect(ownerThemeStyle({})).toBeUndefined();
  });
});

describe("the slips", () => {
  const leave = () => {};
  const render = (screen: Parameters<typeof OwnerSlip>[0]["screen"], more = {}) =>
    renderToStaticMarkup(
      <OwnerSlip
        screen={screen}
        ownerName="Ada"
        deadline={90_000}
        serverNow={() => 30_000}
        leaveText="Leave"
        onLeave={leave}
        onRetry={() => {}}
        {...more}
      />,
    );

  test("waiting: the owner's name, the time left to the relay's deadline, Leave", () => {
    const html = render("waiting");
    expect(html).toContain("Waiting for Ada");
    expect(html).toContain("1:00");
    expect(html).toContain("Leave");
    expect(html).not.toContain("Retry");
  });
  test("loading: no countdown", () => {
    const html = render("loading", { deadline: null });
    expect(html).toContain("Ada is back, loading the world");
    expect(html).not.toMatch(/\d:\d\d/);
    expect(html).toContain("Leave");
  });
  test("loading on the owner's own page (a reload): its own words, nothing older under it", () => {
    const html = render("loading", { deadline: null, own: true });
    expect(html).toContain("Loading the world");
    expect(html).not.toContain("Ada is back");
    expect(html).toContain("Leave");
  });
  test("a load that failed offers Retry and Leave", () => {
    const html = render("load-failed");
    expect(html).toContain("The world could not be loaded.");
    expect(html).toContain("Retry");
    expect(html).toContain("Leave");
  });
  test("nothing to show renders nothing", () => {
    expect(render(null)).toBe("");
  });
  test("the slip cannot be text-selected and takes the game's skin", () => {
    const html = render("waiting", { theme: { panel: "#101820" } });
    expect(html).toContain("owner-slip");
    expect(html).toContain("--slip-panel:#101820");
    expect(html).toContain('role="status"');
  });
});
