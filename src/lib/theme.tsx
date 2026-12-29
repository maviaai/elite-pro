import { createContext, useContext } from "react";
export type ThemeChoice = "light" | "dark" | "system";

export const KEY = "ep-theme";

export function resolveTheme(choice: ThemeChoice) {
  if (choice === "system" && typeof window !== "undefined") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return choice === "dark" ? "dark" : "light";
}

export function applyTheme(choice: ThemeChoice) {
  if (typeof document === "undefined") return "light" as const;
  const resolved = resolveTheme(choice);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.choice = choice;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", resolved === "dark" ? "#000000" : "#ffffff");
  return resolved;
}

export function readThemeChoice(): ThemeChoice {
  if (typeof localStorage === "undefined") return "system";
  try {
    const stored = localStorage.getItem(KEY);
    return stored === "light" || stored === "dark" || stored === "system"
      ? stored
      : "dark";
  } catch {
    return "dark";
  }
}

export const ThemeContext = createContext<{
  choice: ThemeChoice;
  resolved: "light" | "dark";
  setChoice: (choice: ThemeChoice) => void;
}>({ choice: "system", resolved: "light", setChoice: () => undefined });

export function useTheme() {
  return useContext(ThemeContext);
}

export const THEME_BOOT = `(function(){try{var k="ep-theme",t=localStorage.getItem(k)||"dark";var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var r=d?"dark":"light";document.documentElement.dataset.theme=r;document.documentElement.dataset.choice=t==="light"||t==="dark"||t==="system"?t:"system";}catch(e){document.documentElement.dataset.theme="dark";}})();`;
