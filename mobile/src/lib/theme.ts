import { createContext, useContext } from "react";

export type ThemeMode = "light" | "dark";
export const ThemeContext = createContext<ThemeMode>("light");

export function useTheme(): ThemeMode {
  return useContext(ThemeContext);
}
