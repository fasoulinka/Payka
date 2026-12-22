import type { Currency } from "./split";

const BY_REGION: Record<string, Currency> = {
  US: "USD", GB: "GBP", KZ: "KZT", RU: "RUB", CA: "CAD", AU: "AUD", CH: "CHF", JP: "JPY", KR: "KRW", CN: "CNY", HK: "HKD",
  SG: "SGD", TH: "THB", IN: "INR", AE: "AED", TR: "TRY", PL: "PLN", CZ: "CZK", SE: "SEK", NO: "NOK", DK: "DKK", MX: "MXN", BR: "BRL", NZ: "NZD",
  DE: "EUR", FR: "EUR", ES: "EUR", IT: "EUR", NL: "EUR", PT: "EUR", IE: "EUR", AT: "EUR", BE: "EUR", FI: "EUR", GR: "EUR",
};

/** Best guess of the person's own currency from the phone's language/region. */
export function guessHomeCurrency(locale: string): Currency {
  const region = locale.split("-")[1]?.toUpperCase();
  if (region && BY_REGION[region]) return BY_REGION[region];
  const lang = locale.split("-")[0].toLowerCase();
  const byLang: Record<string, Currency> = { kk: "KZT", ru: "RUB", tr: "TRY", ja: "JPY", ko: "KRW", zh: "CNY", hi: "INR", pt: "BRL", es: "EUR", fr: "EUR", de: "EUR", id: "USD" };
  return byLang[lang] ?? "USD";
}

/** Today's market rate: how many `to` you get for 1 `from`. null if it can't be fetched. */
export async function fetchRate(from: string, to: string): Promise<number | null> {
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);
    if (!res.ok) return null;
    const j = (await res.json()) as { rates?: Record<string, number> };
    const r = j.rates?.[to];
    return typeof r === "number" && r > 0 ? r : null;
  } catch {
    return null;
  }
}
