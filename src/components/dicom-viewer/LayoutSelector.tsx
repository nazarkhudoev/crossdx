"use client";

import { LayoutGrid } from "lucide-react";
import { LAYOUTS, type LayoutId } from "@/lib/dicom-viewer/types/viewport";
import { viewer } from "@/lib/dicom-viewer/state/viewer-state";
import { setLayout } from "@/lib/dicom-viewer/viewer/actions";
import { Menu, MenuItem } from "./Menu";

function Preview({ id }: { id: LayoutId }) {
  const { rows, columns } = LAYOUTS[id];
  return (
    <span className="grid size-5 gap-px rounded-sm bg-zinc-600 p-px" style={{ gridTemplateColumns: `repeat(${columns},1fr)`, gridTemplateRows: `repeat(${rows},1fr)` }} aria-hidden>
      {Array.from({ length: rows * columns }, (_, i) => (
        <span key={i} className="bg-zinc-900" />
      ))}
    </span>
  );
}

const SHORTCUT: Partial<Record<LayoutId, string>> = { "1x1": "1", "1x2": "2", "2x2": "4" };

export function LayoutSelector() {
  const layout = viewer.use((s) => s.layout);
  const mode = viewer.use((s) => s.mode);
  return (
    <Menu label={mode === "standard" ? LAYOUTS[layout].label : "Layout"} icon={<LayoutGrid className="size-4" />} title="Viewport layout">
      {(close) =>
        (Object.keys(LAYOUTS) as LayoutId[]).map((id) => (
          <MenuItem
            key={id}
            active={mode === "standard" && id === layout}
            hint={SHORTCUT[id]}
            onClick={() => {
              setLayout(id);
              close();
            }}
          >
            <Preview id={id} />
            {LAYOUTS[id].label}
          </MenuItem>
        ))
      }
    </Menu>
  );
}
