import { useEffect, useState } from "react";

type Theme = "light" | "dark";
const KEY = "roadtoc1.theme";

/** Aplica el tema guardado antes del primer render (también en la pantalla de examen, que no usa el Layout). */
export function applyInitialTheme() {
  document.documentElement.dataset.theme = initial();
}

function initial(): Theme {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* almacenamiento bloqueado */
  }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initial);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* sin persistencia */
    }
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) };
}
