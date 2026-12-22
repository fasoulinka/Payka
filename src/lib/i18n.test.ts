import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TRANSLATIONS } from "./translations";
import { UI_LANGS, detectUiLang, translate } from "./i18n";

const dir = "src/components";
const used = new Set<string>();
for (const f of readdirSync(dir).filter((x) => x.endsWith(".tsx"))) {
  const src = readFileSync(`${dir}/${f}`, "utf8");
  for (const m of src.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) used.add(m[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\"));
}
used.add("Snap the receipt, say who had what, send each friend their link.");

describe("translations", () => {
  it("covers every string used in the UI for every language", () => {
    for (const l of UI_LANGS.filter((x) => x.code !== "en")) {
      const missing = [...used].filter((k) => !TRANSLATIONS[l.code]?.[k]);
      expect(missing, l.code).toEqual([]);
    }
  });
  it("keeps {placeholders} intact", () => {
    for (const [lang, dict] of Object.entries(TRANSLATIONS))
      for (const [k, v] of Object.entries(dict)) {
        const ph = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join();
        expect(ph(v), `${lang}: ${k}`).toBe(ph(k));
      }
  });
  it("detects and fills in", () => {
    expect(detectUiLang("pt-BR")).toBe("pt");
    expect(detectUiLang("kk-KZ")).toBe("kk");
    expect(detectUiLang("xx")).toBe("en");
    expect(translate("ru", "Hi {name}!", { name: "Ада" })).toBe("Привет, Ада!");
    expect(translate("de", "not in the table")).toBe("not in the table");
  });
});
