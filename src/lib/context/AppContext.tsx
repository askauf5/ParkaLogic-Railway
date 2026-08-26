"use client";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";

export type Garage = {
  id: string;
  displayName: string;
  timezone: string;
  totalSpaces: number | null;
  monthlySpaces: number | null;
  transientSpaces: number | null;
  hotelSpaces: number | null;
  burdenRate: number;
  hotelTaxRate: number;
};

type AppState = {
  garages: Garage[];
  garageId: string;
  setGarageId: (id: string) => void;
  month: string;
  setMonth: (m: string) => void;
  loading: boolean;
};

const AppCtx = createContext<AppState | null>(null);

function defaultMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [garages, setGarages] = useState<Garage[]>([]);
  const [garageId, setGarageIdState] = useState<string>("");
  const [month, setMonth] = useState<string>(defaultMonth());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/garages")
      .then((r) => r.json())
      .then((data: Garage[]) => {
        setGarages(data);
        const saved = typeof window !== "undefined" ? window.localStorage.getItem("parkalogic:garageId") : null;
        const initial = saved && data.some((g) => g.id === saved) ? saved : data[0]?.id ?? "";
        setGarageIdState(initial);
        setLoading(false);
      });
  }, []);

  function setGarageId(id: string) {
    setGarageIdState(id);
    if (typeof window !== "undefined") window.localStorage.setItem("parkalogic:garageId", id);
  }

  return (
    <AppCtx.Provider value={{ garages, garageId, setGarageId, month, setMonth, loading }}>{children}</AppCtx.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
