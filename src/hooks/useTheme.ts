import { useEffect, useState } from "react";

export type Theme = "dark" | "light";
const STORAGE_KEY = "climaagora-theme";

function saved(): Theme | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = theme;
  const tc = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (tc) tc.content = theme === "light" ? "#f4efe6" : "#1c1a17";
}

// Tema do app. Sem escolha da pessoa, segue o sistema (e acompanha se o
// sistema mudar); ao tocar no botão, a escolha fica salva neste aparelho.
// public/theme-init.js aplica o mesmo tema antes de a página aparecer.
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => saved() ?? systemTheme());

  useEffect(() => {
    apply(theme);
  }, [theme]);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: light)");
    if (!mq) return;
    const onChange = () => {
      if (!saved()) setThemeState(mq.matches ? "light" : "dark");
    };
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  function setTheme(t: Theme) {
    try {
      localStorage.setItem(STORAGE_KEY, t);
    } catch {
      // sem armazenamento: vale só enquanto a página estiver aberta
    }
    setThemeState(t);
  }

  return { theme, setTheme };
}
