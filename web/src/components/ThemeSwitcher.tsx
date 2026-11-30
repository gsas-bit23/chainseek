import React from "react";
import { motion } from "motion/react";
import { Compass, Radio, Tv, Repeat } from "lucide-react";
import { THEME_LIST, type ThemeId } from "../types/theme";

interface ThemeSwitcherProps {
  theme: ThemeId;
  setTheme: (t: ThemeId) => void;
  cycleTheme: () => void;
}

const ICONS: Record<ThemeId, React.ReactNode> = {
  sonar: <Radio size={14} />,
  heist: <Compass size={14} />,
  static: <Tv size={14} />,
};

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ theme, setTheme, cycleTheme }) => {
  return (
    <div className="theme-switcher" role="group" aria-label="Visual theme selector">
      <div className="theme-switcher__segments">
        {THEME_LIST.map((item) => {
          const active = item.id === theme;
          return (
            <motion.button
              key={item.id}
              type="button"
              data-magnetic="true"
              className={`theme-switcher__btn ${active ? "is-active" : ""}`}
              onClick={() => setTheme(item.id)}
              aria-pressed={active}
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
            >
              {active && (
                <motion.span
                  layoutId="chainseek-theme-active-pill"
                  className="theme-switcher__pill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <span className="theme-switcher__content">
                {ICONS[item.id]}
                <span className="theme-switcher__label-full">{item.label}</span>
                <span className="theme-switcher__label-short">{item.shortLabel}</span>
              </span>
            </motion.button>
          );
        })}
      </div>
      <motion.button
        type="button"
        data-magnetic="true"
        className="theme-switcher__cycle"
        onClick={cycleTheme}
        title="Cycle theme (Sonar Abyss → Paper Heist → Signal Static)"
        aria-label="Cycle theme"
        whileHover={{ rotate: 90 }}
        whileTap={{ scale: 0.9 }}
      >
        <Repeat size={14} />
      </motion.button>
    </div>
  );
};
