import React from "react";
import { Moon, Sun } from "lucide-react";
import type { ThemeId } from "../types/theme";

interface ThemeSwitcherProps {
  theme: ThemeId;
  onToggle: () => void;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ theme, onToggle }) => {
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button
      type="button"
      className="theme-switcher theme-toggle"
      onClick={onToggle}
      aria-label={label}
      title={label}
    >
      {isDark ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
    </button>
  );
};
