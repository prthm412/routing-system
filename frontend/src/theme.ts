export type Theme = "dark" | "light";

// the same key is read by the small script in index.html, which sets the theme before the page paints
const STORAGE_KEY = "conduit-theme";

// dark is the default; storage can be blocked or empty, so any trouble means dark
export function readTheme(): Theme {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function saveTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // blocked storage only means the choice is not remembered for the next visit
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
}