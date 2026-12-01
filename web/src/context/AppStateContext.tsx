import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useChainSeekGame } from "../hooks/useChainSeekGame";
import type { ChainSeekGameController, ThemeId } from "../types/theme";

const THEME_STORAGE_KEY = "chainseek_theme";

function normalizeTheme(raw: string | null | undefined): ThemeId | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "dark" || v === "light") return v;
  return null;
}

function getInitialTheme(): ThemeId {
  if (typeof window === "undefined") return "dark";
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = normalizeTheme(params.get("theme"));
    if (fromQuery) return fromQuery;

    const fromStorage = normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch {}
  return "dark";
}

interface AppStateContextValue {
  game: ChainSeekGameController;
  theme: ThemeId;
  setTheme: (next: ThemeId) => void;
  toggleTheme: () => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeId>(getInitialTheme);
  // Mounted once at the app root so wallet, Semaphore identity, round, and sandbox state survive route changes.
  const game = useChainSeekGame();

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeId = prev === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.body.setAttribute("data-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "dark" ? "#09090B" : "#FAFAFA");
    }
  }, [theme]);

  return (
    <AppStateContext.Provider value={{ game, theme, setTheme, toggleTheme }}>
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error("useAppState must be used within AppStateProvider");
  }
  return ctx;
}
