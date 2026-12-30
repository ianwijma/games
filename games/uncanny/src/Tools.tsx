"use client";
import { useEffect } from "react";
import { hasTool, type Progress, TOOLS, type Tool, type ToolId } from "./game";
import type { Hud } from "./play";

/** What each of them looks like, small. */
export function ToolIcon({ id }: { id: ToolId }) {
  return (
    <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
      {ICONS[id]}
    </svg>
  );
}
const ICONS: Record<ToolId, React.ReactNode> = {
  leather: (
    <>
      <circle cx="20" cy="20" r="14" fill="#c33a2c" />
      <path d="M8 12.500c7 4 7 11 0 15M32 12.500c-7 4-7 11 0 15" fill="#efe0b8" />
      <path
        d="M8 12.500c7 4 7 11 0 15M32 12.500c-7 4-7 11 0 15"
        fill="none"
        stroke="#4a1a12"
        strokeWidth="1.4"
        strokeDasharray="2.4 1.8"
      />
    </>
  ),
  golf: (
    <>
      <circle cx="20" cy="20" r="9.5" fill="#f7f5ee" />
      <g fill="#c4c0b2">
        {[
          [16, 16],
          [21, 14.5],
          [25, 18],
          [15, 21.5],
          [20, 20],
          [24.5, 23.5],
          [19, 25.5],
        ].map(([x, y]) => (
          <circle key={`${x} ${y}`} cx={x} cy={y} r="1.5" />
        ))}
      </g>
    </>
  ),
  beach: (
    <>
      <circle cx="20" cy="20" r="16.5" fill="#f5f0e2" stroke="#b9ad92" />
      <path d="M20 5C9 8 5 20 9 33 3 26 2 10 20 3z" fill="#d23a2e" />
      <path d="M20 5c-3 9-3 21 0 32-6-1-9-6-10-13C9 15 12 8 20 5z" fill="#f2a71e" />
      <path d="M20 5c9 4 13 14 11 27 7-7 8-22-11-29z" fill="#2272b5" />
      <circle cx="20" cy="5.500" r="2.6" fill="#f5f0e2" />
    </>
  ),
  iron: (
    <>
      <circle cx="20" cy="20" r="15" fill="#3b4047" />
      <circle cx="20" cy="20" r="15" fill="none" stroke="#1b1e22" strokeWidth="1.5" />
      <ellipse
        cx="14.500"
        cy="13"
        rx="5.5"
        ry="3.6"
        fill="#a7b0ba"
        transform="rotate(-32 14.500 13)"
      />
    </>
  ),
  cork: (
    <>
      <path d="M4 17h24v5H17l-2 9H7l2-9H4z" fill="#8a5a33" />
      <rect x="15" y="15" width="17" height="4.4" rx="1" fill="#c9d0d7" />
      <rect x="31" y="14.300" width="6.500" height="5.800" rx="1.4" fill="#d6a062" />
    </>
  ),
  shot: (
    <>
      <path d="M2 21l12-3v6l-6 2-5 6H1z" fill="#8a5a33" />
      <rect x="12" y="15.500" width="26" height="3.200" rx="1.2" fill="#c9d0d7" />
      <rect x="12" y="19.200" width="26" height="3.200" rx="1.2" fill="#99a3ad" />
    </>
  ),
};

/** Everything that you can throw or shoot with, in one row. What is not yours yet says how many stars it takes. */
export function Tools({
  progress,
  hud,
  everything,
  onTake,
}: {
  progress: Pick<Progress, "stars">;
  hud: Pick<Hud, "tool" | "shots">;
  /** Only in a preview: all of them are yours. */
  everything: boolean;
  onTake: (tool: Tool) => void;
}) {
  const yours = (tool: Tool) => everything || hasTool(progress, tool);
  useEffect(() => {
    // 1 to 6, for who has keys.
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("dialog, input, textarea")) return;
      const tool = TOOLS[Number(e.key) - 1];
      if (tool && (everything || hasTool(progress, tool))) onTake(tool);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [progress, everything, onTake]);
  const { tool: now, shots } = hud;
  return (
    <div className="unc-bar">
      {/* Another one, and it says for a moment what that is good at. With half a turn it stays. */}
      <p key={now.id} className={shots > 0 ? "unc-now stays" : "unc-now"}>
        <b>{now.name}</b>{" "}
        {shots > 0 ? `${shots} ${shots === 1 ? "shot" : "shots"} left in this turn` : now.says}
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: buttons and no form */}
      <div className="unc-tools" role="group" aria-label="What you throw or shoot with">
        {TOOLS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            className={yours(tool) ? undefined : "locked"}
            aria-pressed={tool.id === now.id}
            aria-disabled={!yours(tool) || (shots > 0 && tool.id !== now.id)}
            aria-label={yours(tool) ? tool.name : `${tool.name}, with ${tool.stars} stars`}
            onClick={() => yours(tool) && onTake(tool)}
          >
            <ToolIcon id={tool.id} />
            {!yours(tool) && <small>★ {tool.stars}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}
