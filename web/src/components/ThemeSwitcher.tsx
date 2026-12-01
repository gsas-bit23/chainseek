import React from "react";
import { motion } from "motion/react";
import { Compass, Radio, Repeat, Tv } from "lucide-react";
import { THEME_LIST, type ThemeId } from "../types/theme";

interface ThemeSwitcherProps {
  theme: ThemeId;
  setTheme: (t: ThemeId) => void;
  cycleTheme: () => void;
}

const ICONS: Record<ThemeId, React.ReactNode> = {
  sonar: <Radio size={13} strokeWidth={1.75} aria-hidden="true" />,
  heist: <Compass size={13} strokeWidth={1.75} aria-hidden="true" />,
  static: <Tv size={13} strokeWidth={1.75} aria-hidden="true" />,
};

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ theme, setTheme, cycleTheme }) => {
  return (
    <div className="theme-switcher" role="group" aria-label="Visual theme selector">
      <div className="theme-switcher__segments">
        {THEME_LIST.map((item) => {
          const active = item.id === theme;
          return (
            <button
              key={item.id}
              type="button"
              className={`theme-switcher__btn${active ? " is-active" : ""}`}
              onClick={() => setTheme(item.id)}
              aria-pressed={active}
              title={item.label}
            >
              {active && (
                <motion.span
                  layoutId="chainseek-theme-active-pill"
                  className="theme-switcher__pill"
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                />
              )}
              <span className="theme-switcher__content">
                <span className="theme-switcher__icon">{ICONS[item.id]}</span>
                <span className="theme-switcher__label-full">{item.label}</span>
                <span className="theme-switcher__label-short">{item.shortLabel}</span>
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="theme-switcher__cycle"
        onClick={cycleTheme}
        title="Cycle theme (Sonar Abyss → Paper Heist → Signal Static)"
        aria-label="Cycle theme"
      >
        <Repeat size={13} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
};
