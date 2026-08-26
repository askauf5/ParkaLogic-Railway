"use client";
// Report Table Customization — section 12
// Deposit Recap, Revenue & Expense, Shift Report, and Occupancy provide
// browser-local controls for column/hour visibility and order. Configuration
// is scoped by garage where the report supports garage selection and is
// stored in localStorage, not in Postgres.
import { useEffect, useMemo, useState } from "react";

export type ColumnDef = { key: string; label: string };

type StoredConfig = { order: string[]; visible: Record<string, boolean> };

function storageKey(reportKey: string, garageScope?: string) {
  return `parkalogic:columns:${reportKey}${garageScope ? `:${garageScope}` : ""}`;
}

function defaultConfig(columns: ColumnDef[]): StoredConfig {
  return {
    order: columns.map((c) => c.key),
    visible: Object.fromEntries(columns.map((c) => [c.key, true])),
  };
}

/** Working vs. Saved State (12.1): customization menus maintain a working
 *  configuration until Save is selected. Save persists order/visibility;
 *  Reset restores defaults. Both close the menu and clear drag state. */
export function useColumnConfig(reportKey: string, columns: ColumnDef[], garageScope?: string) {
  const defaults = useMemo(() => defaultConfig(columns), [columns]);
  const [saved, setSaved] = useState<StoredConfig>(defaults);
  const [working, setWorking] = useState<StoredConfig>(defaults);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(storageKey(reportKey, garageScope));
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as StoredConfig;
        // Merge in any new columns the report added since last save.
        const merged: StoredConfig = {
          order: [...parsed.order.filter((k) => columns.some((c) => c.key === k)), ...columns.map((c) => c.key).filter((k) => !parsed.order.includes(k))],
          visible: { ...defaults.visible, ...parsed.visible },
        };
        setSaved(merged);
        setWorking(merged);
        return;
      } catch {}
    }
    setSaved(defaults);
    setWorking(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportKey, garageScope, columns.map((c) => c.key).join(",")]);

  function toggleVisible(key: string) {
    setWorking((w) => ({ ...w, visible: { ...w.visible, [key]: !w.visible[key] } }));
  }

  function moveColumn(key: string, direction: -1 | 1) {
    setWorking((w) => {
      const idx = w.order.indexOf(key);
      const newIdx = idx + direction;
      if (newIdx < 0 || newIdx >= w.order.length) return w;
      const order = [...w.order];
      [order[idx], order[newIdx]] = [order[newIdx], order[idx]];
      return { ...w, order };
    });
  }

  function reorderTo(key: string, targetKey: string) {
    setWorking((w) => {
      const order = w.order.filter((k) => k !== key);
      const targetIdx = order.indexOf(targetKey);
      order.splice(targetIdx, 0, key);
      return { ...w, order };
    });
  }

  function save() {
    setSaved(working);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(storageKey(reportKey, garageScope), JSON.stringify(working));
    }
    setMenuOpen(false);
    setDragKey(null);
  }

  function reset() {
    setWorking(defaults);
    setSaved(defaults);
    if (typeof window !== "undefined") window.localStorage.removeItem(storageKey(reportKey, garageScope));
    setMenuOpen(false);
    setDragKey(null);
  }

  function closeMenu() {
    setWorking(saved); // discard unsaved working changes
    setMenuOpen(false);
    setDragKey(null);
  }

  const visibleOrderedColumns = saved.order.filter((k) => saved.visible[k]).map((k) => columns.find((c) => c.key === k)!).filter(Boolean);

  return {
    columns,
    saved,
    working,
    menuOpen,
    setMenuOpen,
    dragKey,
    setDragKey,
    toggleVisible,
    moveColumn,
    reorderTo,
    save,
    reset,
    closeMenu,
    visibleOrderedColumns,
  };
}
