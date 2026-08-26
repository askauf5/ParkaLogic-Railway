"use client";
import { useColumnConfig } from "@/hooks/useColumnConfig";

type Props = {
  cfg: ReturnType<typeof useColumnConfig>;
};

export function ColumnCustomizerButton({ cfg }: Props) {
  return (
    <div className="relative inline-block">
      <button
        onClick={() => cfg.setMenuOpen((v) => !v)}
        className="text-xs px-3 py-1.5 rounded-md border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 shadow-sm"
      >
        Columns
      </button>
      {cfg.menuOpen && (
        <div className="absolute right-0 z-20 mt-1 w-72 rounded-md border border-zinc-200 bg-white shadow-lg p-3">
          <p className="text-[11px] uppercase tracking-wide text-zinc-400 mb-2">Drag to reorder, toggle to show/hide</p>
          <ul className="max-h-72 overflow-y-auto space-y-1">
            {cfg.working.order.map((key) => {
              const col = cfg.columns.find((c) => c.key === key);
              if (!col) return null;
              return (
                <li
                  key={key}
                  draggable
                  onDragStart={() => cfg.setDragKey(key)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (cfg.dragKey && cfg.dragKey !== key) cfg.reorderTo(cfg.dragKey, key);
                    cfg.setDragKey(null);
                  }}
                  className="flex items-center gap-2 rounded px-2 py-1 hover:bg-zinc-50 cursor-move text-sm"
                >
                  <span className="text-zinc-300 select-none">⠿</span>
                  <input
                    type="checkbox"
                    checked={!!cfg.working.visible[key]}
                    onChange={() => cfg.toggleVisible(key)}
                    className="rounded border-zinc-300"
                  />
                  <span className="flex-1 text-zinc-700">{col.label}</span>
                  <div className="flex gap-0.5">
                    <button onClick={() => cfg.moveColumn(key, -1)} className="text-zinc-400 hover:text-zinc-700 px-1">
                      ↑
                    </button>
                    <button onClick={() => cfg.moveColumn(key, 1)} className="text-zinc-400 hover:text-zinc-700 px-1">
                      ↓
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex justify-between mt-3 pt-2 border-t border-zinc-100">
            <button onClick={cfg.reset} className="text-xs text-zinc-500 hover:text-zinc-800">
              Reset to default
            </button>
            <div className="flex gap-2">
              <button onClick={cfg.closeMenu} className="text-xs px-2 py-1 text-zinc-500 hover:text-zinc-800">
                Cancel
              </button>
              <button onClick={cfg.save} className="text-xs px-3 py-1 rounded bg-zinc-900 text-white hover:bg-zinc-700">
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
