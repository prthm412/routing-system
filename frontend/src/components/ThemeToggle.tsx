import { useEffect, useState } from "react";
import { applyTheme, readTheme, saveTheme } from "../theme";
import type { Theme } from "../theme";

// a sharp-cornered switch: the moon while dark, the sun while light
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  function toggle(): void {
    const next: Theme = theme === "dark" ? "light" : "dark";
    saveTheme(next);
    setTheme(next);
  }

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme"}
    >
      {theme === "dark" ? "🌙" : "☀️"}
    </button>
  );
}