"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { load, save } from "./client";
import { TRANSLATIONS } from "./translations";

export const UI_LANGS = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "pt", label: "Português" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "ru", label: "Русский" },
  { code: "kk", label: "Қазақша" },
  { code: "tr", label: "Türkçe" },
  { code: "hi", label: "हिन्दी" },
  { code: "zh", label: "中文" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "id", label: "Bahasa Indonesia" },
] as const;

export type UiLang = (typeof UI_LANGS)[number]["code"];

/** The best UI language for a browser locale such as "pt-BR". */
export function detectUiLang(locale: string): UiLang {
  const base = locale.toLowerCase().split("-")[0];
  const alias: Record<string, UiLang> = { in: "id", ms: "id", uk: "ru", be: "ru", ca: "es", gl: "es" };
  const code = (alias[base] ?? base) as UiLang;
  return UI_LANGS.some((l) => l.code === code) ? code : "en";
}

type Vars = Record<string, string | number>;
type Ctx = { lang: UiLang; setLang: (l: UiLang) => void; t: (key: string, vars?: Vars) => string };

export function translate(lang: UiLang, key: string, vars?: Vars): string {
  const raw = lang === "en" ? key : TRANSLATIONS[lang]?.[key] ?? key;
  return vars ? raw.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : raw;
}

const I18n = createContext<Ctx>({ lang: "en", setLang: () => {}, t: (k, v) => translate("en", k, v) });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<UiLang>("en");
  useEffect(() => {
    const saved = load<string | null>("oioi.ui", null);
    const l = saved && UI_LANGS.some((x) => x.code === saved) ? (saved as UiLang) : detectUiLang(navigator.language || "en");
    setLangState(l);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: UiLang) => {
    setLangState(l);
    save("oioi.ui", l);
  }, []);
  const value = useMemo<Ctx>(() => ({ lang, setLang, t: (k, v) => translate(lang, k, v) }), [lang, setLang]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export const useT = () => useContext(I18n).t;
export const useLang = () => useContext(I18n);
