"use client";
/**
 * The tools spot (d344, picture "C: Three columns"): your axe and pickaxe, the starter one or the
 * iron one. They take no slot. What the iron one does shows as a tip, on hover, focus or a tap.
 */
import { useState } from "react";
import { sharedSprites } from "../art/shared";
import { TUNING } from "../tuning";
import type { Upgrades } from "../types";
import { TOOLS, type Tool } from "../upgrades";
import { ITEM_NAMES } from "./slots";
import { ItemIcon } from "./Ui";

const VERB: Record<Tool, string> = { axe: "Chops", pickaxe: "Mines" };

/** The tip of a tool: what the iron one does, or what crafting it would give. */
export const toolTip = (tool: Tool, upgraded: boolean): string => {
  const faster = `${TUNING.toolSpeed}x faster`;
  return upgraded
    ? `${VERB[tool]} ${faster}`
    : `Craft the iron one: ${VERB[tool].toLowerCase()} ${faster}`;
};

function ToolIcon({ tool, upgraded }: { tool: Tool; upgraded: boolean }) {
  if (upgraded) return <ItemIcon item={tool} />;
  const url = sharedSprites().starterUrl(tool);
  if (!url) return <span className="mod-glyph">{ITEM_NAMES[tool].slice(0, 2)}</span>;
  return <img className="mod-icon" src={url} alt="" draggable={false} />;
}

export function ToolSpot({ tools }: { tools: Upgrades }) {
  const [open, setOpen] = useState<Tool | null>(null);
  return (
    <section className="mod-tools" aria-label="Tools">
      <p className="mod-label" aria-hidden="true">
        Tools
      </p>
      <div className="mod-toolrow">
        {TOOLS.map((tool) => {
          const upgraded = tools[tool] === true;
          const state = upgraded ? "Upgraded" : "Starter";
          return (
            <button
              key={tool}
              type="button"
              className="mod-tool"
              data-control
              data-tool={tool}
              data-up={upgraded || undefined}
              data-tip={open === tool || undefined}
              aria-label={`${ITEM_NAMES[tool]}, ${state.toLowerCase()}. ${toolTip(tool, upgraded)}`}
              onClick={() => setOpen(open === tool ? null : tool)}
              onBlur={() => setOpen(null)}
            >
              <span className="mod-toolbox">
                <ToolIcon tool={tool} upgraded={upgraded} />
                {upgraded && (
                  <span className="mod-up" aria-hidden="true">
                    ▲
                  </span>
                )}
              </span>
              <span>{ITEM_NAMES[tool]}</span>
              <span className="mod-toolstate">{state}</span>
              <span className="mod-tooltip" aria-hidden="true">
                {toolTip(tool, upgraded)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
