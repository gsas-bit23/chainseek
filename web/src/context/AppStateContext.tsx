import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useChainSeekGame } from "../hooks/useChainSeekGame";
import { THEME_LIST, type ChainSeekGameController, type ThemeId } from "../types/theme";

const THEME_STORAGE_KEY = "chainseek_theme";

const THEME_BG: Record<ThemeId, string> = {
  sonar: "#050d17",
  heist: "#08162b",
  static: "#050608",
};

function normalizeTheme(raw: string | null | undefined): ThemeId | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v === "sonar" || v === "heist" || v === "static") return v;
  // Migrate leftover dark/light values from earlier builds.
  if (v === "dark" || v === "light") return "sonar";
  return null;
}

function getInitialTheme(): ThemeId {
  if (typeof window === "undefined") return "sonar";
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = normalizeTheme(params.get("theme"));
    if (fromQuery) return fromQuery;

    const fromStorage = normalizeTheme(localStorage.getItem(THEME_STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch {}
  return "sonar";
}

interface AppStateContextValue {
  game: ChainSeekGameController;
  theme: ThemeId;
  setTheme: (next: ThemeId) => void;
  cycleTheme: () => void;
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

  const cycleTheme = useCallback(() => {
    setThemeState((prev) => {
      const idx = THEME_LIST.findIndex((t) => t.id === prev);
      const next = THEME_LIST[(idx + 1) % THEME_LIST.length].id;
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
      meta.setAttribute("content", THEME_BG[theme]);
    }
  }, [theme]);

  return (
    <AppStateContext.Provider value={{ game, theme, setTheme, cycleTheme }}>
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
