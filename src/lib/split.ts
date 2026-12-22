/**
 * Split engine. Claude only READS the receipt and the sentence; every cent
 * below is plain integer maths so totals always add up exactly.
 */

import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";

export const CURRENCIES = [
  "USD", "EUR", "GBP", "KZT", "RUB", "CAD", "AUD", "CHF",
  "JPY", "KRW", "CNY", "HKD", "SGD", "THB", "INR", "AED", "TRY", "PLN", "CZK", "SEK", "NOK", "DKK", "MXN", "BRL", "NZD",
] as const;
export type Currency = (typeof CURRENCIES)[number];

export type Handles = {
  venmo?: string;
  paypal?: string;
  revolut?: string;
  cashapp?: string;
  monzo?: string;
  wise?: string;
  /** Zelle email or phone: no payment link exists, so friends copy it. */
  zelle?: string;
  /** Anything else: a bank transfer, Kaspi number, IBAN... shown with a copy button. */
  other?: string;
};
export const HANDLE_KEYS = ["venmo", "paypal", "cashapp", "revolut", "monzo", "wise", "zelle", "other"] as const;
export type Item = { id: string; name: string; cents: number; people: string[] };
export type Bill = {
  v: 1;
  title: string;
  currency: Currency;
  payer: string;
  people: string[];
  items: Item[];
  taxCents: number;
  tipCents: number;
  /** true: tax and tip are split equally among everyone; default splits them by what each person had. */
  evenFees?: boolean;
  /** Collect in another currency (e.g. a trip bill in TRY paid back in USD). rate = collect units per 1 bill unit. */
  collect?: { currency: Currency; rate: number };
  handles: Handles;
};

export type PersonTotal = { items: number; tax: number; tip: number; total: number };
export type Settlement = { from: string; to: string; cents: number };
export type Totals = {
  perPerson: Record<string, PersonTotal>;
  subtotal: number;
  grandTotal: number;
  settlements: Settlement[];
};

export const LIMITS = { people: 20, items: 80, name: 70, title: 60, cents: 100_000_000 };

/* ----------------------------- allocation ------------------------------ */

/** Split `total` cents across `weights` (largest-remainder, deterministic). Sum is always exact. */
export function allocate(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const t = Math.round(total);
  const sign = t < 0 ? -1 : 1;
  const abs = Math.abs(t);
  let w = weights.map((x) => (Number.isFinite(x) ? Math.max(0, x) : 0));
  let sumW = w.reduce((a, b) => a + b, 0);
  if (sumW <= 0) {
    w = w.map(() => 1);
    sumW = n;
  }
  const raw = w.map((x) => (abs * x) / sumW);
  const out = raw.map(Math.floor);
  const rem = abs - out.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; k < rem; k++) out[order[k % n].i] += 1;
  return out.map((x) => x * sign);
}

/** Who shares an item. No (known) people ticked means everyone shares it. */
export function participants(item: Item, people: string[]): string[] {
  const known = Array.from(new Set(item.people.filter((p) => people.includes(p))));
  return known.length ? known : people;
}

export function computeTotals(bill: Bill): Totals {
  const people = bill.people;
  const perPerson: Record<string, PersonTotal> = {};
  for (const p of people) perPerson[p] = { items: 0, tax: 0, tip: 0, total: 0 };
  if (people.length === 0) return { perPerson, subtotal: 0, grandTotal: 0, settlements: [] };

  let subtotal = 0;
  for (const item of bill.items) {
    const who = participants(item, people);
    const shares = allocate(item.cents, who.map(() => 1));
    who.forEach((p, i) => (perPerson[p].items += shares[i]));
    subtotal += item.cents;
  }

  const weights = bill.evenFees ? people.map(() => 1) : people.map((p) => perPerson[p].items);
  const taxShares = allocate(bill.taxCents, weights);
  const tipShares = allocate(bill.tipCents, weights);
  people.forEach((p, i) => {
    perPerson[p].tax = taxShares[i];
    perPerson[p].tip = tipShares[i];
    perPerson[p].total = perPerson[p].items + taxShares[i] + tipShares[i];
  });

  const settlements: Settlement[] = [];
  for (const p of people) {
    if (p === bill.payer) continue;
    const cents = perPerson[p].total;
    if (cents > 0) settlements.push({ from: p, to: bill.payer, cents });
  }
  return { perPerson, subtotal, grandTotal: subtotal + bill.taxCents + bill.tipCents, settlements };
}

/* ------------------------------- money --------------------------------- */

export function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

/** "12.40", "$12,40", "1,234.50" -> cents. Returns null if it is not a number. */
export function parseMoneyToCents(input: string): number | null {
  let s = input.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(s)) return null;
  const neg = s.startsWith("-");
  s = s.replace(/-/g, "");
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = Math.max(lastDot, lastComma);
    s = s.slice(0, dec).replace(/[.,]/g, "") + "." + s.slice(dec + 1);
  } else if (lastComma >= 0) {
    const after = s.length - lastComma - 1;
    s = after > 0 && after <= 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  }
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return null;
  const cents = Math.round(n * 100);
  return neg ? -cents : cents;
}

/* ------------------------------ sanitising ----------------------------- */

export function cleanName(x: unknown): string {
  return typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, LIMITS.name) : "";
}

export function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function cleanHandle(x: unknown): string | undefined {
  if (typeof x !== "string") return undefined;
  const h = x.trim().replace(/^[@$]/, "");
  return /^[A-Za-z0-9._-]{1,40}$/.test(h) ? h : undefined;
}

/** Zelle email/phone and free-text "other" accept more characters than a username. */
export function cleanHandleFor(key: keyof Handles, x: unknown): string | undefined {
  if (typeof x !== "string") return undefined;
  if (key === "zelle") {
    const z = x.trim();
    return /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(z) || /^\+?[\d\s().-]{7,20}$/.test(z) ? z.slice(0, 60) : undefined;
  }
  if (key === "other") {
    // eslint-disable-next-line no-control-regex
    const o = x.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
    return o || undefined;
  }
  return cleanHandle(x);
}

function cleanCents(x: unknown): number | null {
  if (typeof x !== "number" || !Number.isFinite(x)) return null;
  const c = Math.round(x);
  return Math.abs(c) <= LIMITS.cents ? c : null;
}

/** Validates anything untrusted (URL data, model output) into a safe Bill, or null. */
export function validateBill(x: unknown): Bill | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (!Array.isArray(o.people) || !Array.isArray(o.items)) return null;

  const people: string[] = [];
  for (const raw of o.people.slice(0, LIMITS.people)) {
    const name = cleanName(raw);
    if (name && !people.some((p) => sameName(p, name))) people.push(name);
  }
  if (people.length === 0) return null;
  const canon = (n: string) => people.find((p) => sameName(p, n));

  const payerRaw = cleanName(o.payer);
  const payer = canon(payerRaw) ?? people[0];

  const items: Item[] = [];
  o.items.slice(0, LIMITS.items).forEach((raw, idx) => {
    if (!raw || typeof raw !== "object") return;
    const r = raw as Record<string, unknown>;
    const cents = cleanCents(r.cents);
    const name = cleanName(r.name);
    if (cents === null || !name) return;
    const who = Array.isArray(r.people)
      ? Array.from(new Set(r.people.map((p) => canon(cleanName(p))).filter((p): p is string => !!p)))
      : [];
    items.push({ id: typeof r.id === "string" && r.id ? r.id.slice(0, 12) : `i${idx}`, name, cents, people: who });
  });

  const handlesIn = (o.handles && typeof o.handles === "object" ? o.handles : {}) as Record<string, unknown>;
  const handles: Handles = {};
  for (const k of HANDLE_KEYS) {
    const h = cleanHandleFor(k, handlesIn[k]);
    if (h) handles[k] = h;
  }

  const currency = (CURRENCIES as readonly string[]).includes(o.currency as string)
    ? (o.currency as Currency)
    : "USD";

  let collect: Bill["collect"];
  const c = o.collect as { currency?: unknown; rate?: unknown } | undefined;
  if (c && (CURRENCIES as readonly string[]).includes(c.currency as string) && c.currency !== currency) {
    const rate = Number(c.rate);
    if (Number.isFinite(rate) && rate > 0 && rate < 1e7) collect = { currency: c.currency as Currency, rate: Math.round(rate * 1e6) / 1e6 };
  }

  return {
    v: 1,
    title: typeof o.title === "string" ? o.title.replace(/\s+/g, " ").trim().slice(0, LIMITS.title) : "",
    currency,
    payer,
    people,
    items,
    taxCents: Math.max(0, cleanCents(o.taxCents) ?? 0),
    tipCents: Math.max(0, cleanCents(o.tipCents) ?? 0),
    ...(o.evenFees === true ? { evenFees: true } : {}),
    ...(collect ? { collect } : {}),
    handles,
  };
}

/* -------------------------------- link codec --------------------------- */

function toB64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64Url(s: string): string {
  const b = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

function bytesToB64Url(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Compact link format: a small array (no repeated key names, people by index), deflated, base64url, prefixed "z".
 * Old links (plain base64 JSON, starting "e") still decode.
 */
export function encodeBill(bill: Bill): string {
  const at = (n: string) => bill.people.indexOf(n);
  const arr = [
    2,
    bill.title,
    bill.currency,
    bill.people,
    at(bill.payer),
    bill.items.map((i) => [i.name, i.cents, i.people.map(at).filter((x) => x >= 0)]),
    bill.taxCents,
    bill.tipCents,
    bill.evenFees ? 1 : 0,
    bill.handles,
    bill.collect ? [bill.collect.currency, bill.collect.rate] : 0,
  ];
  return "z" + bytesToB64Url(deflateSync(strToU8(JSON.stringify(arr)), { level: 9 }));
}

export function decodeBill(data: string): Bill | null {
  try {
    if (data.startsWith("z")) {
      if (data.length > 8_000) return null;
      const text = strFromU8(inflateSync(b64UrlToBytes(data.slice(1))));
      if (text.length > 100_000) return null;
      const a = JSON.parse(text) as unknown[];
      const people = a[3] as string[];
      return validateBill({
        v: 1,
        title: a[1],
        currency: a[2],
        people,
        payer: people[a[4] as number],
        items: (a[5] as [string, number, number[]][]).map((it, i) => ({
          id: `i${i}`,
          name: it[0],
          cents: it[1],
          people: it[2].map((x) => people[x]).filter(Boolean),
        })),
        taxCents: a[6],
        tipCents: a[7],
        evenFees: a[8] === 1,
        handles: a[9],
        collect: Array.isArray(a[10]) ? { currency: a[10][0], rate: a[10][1] } : undefined,
      });
    }
    if (data.length > 20_000) return null;
    return validateBill(JSON.parse(fromB64Url(data)));
  } catch {
    return null;
  }
}

/** Converts an amount to the collect currency. Each person is rounded on their own. */
export function convertCents(cents: number, rate: number): number {
  return Math.round(cents * rate);
}

/* ------------------------------ pay links ------------------------------ */

export type PayLink = {
  id: keyof Handles;
  label: string;
  /** Opens the payer's app. Absent for copy-only methods. */
  href?: string;
  /** Text to copy for methods with no payment link (Zelle, bank details). */
  copy?: string;
  hasAmount: boolean;
};

/** Deep links that open the payer's own payment app. Oioi never moves money. */
export function paymentLinks(input: Bill, billCents: number, note: string): PayLink[] {
  const bill: Bill = input.collect ? { ...input, currency: input.collect.currency } : input;
  const cents = input.collect ? convertCents(billCents, input.collect.rate) : billCents;
  const amount = (cents / 100).toFixed(2);
  const e = encodeURIComponent;
  const out: PayLink[] = [];
  const h = bill.handles;
  if (h.venmo && bill.currency === "USD")
    out.push({
      id: "venmo",
      label: "Venmo",
      hasAmount: true,
      href: `https://venmo.com/${e(h.venmo)}?txn=pay&amount=${amount}&note=${e(note)}`,
    });
  if (h.paypal)
    out.push({ id: "paypal", label: "PayPal", hasAmount: true, href: `https://www.paypal.com/paypalme/${e(h.paypal)}/${amount}${bill.currency}` });
  if (h.cashapp && bill.currency === "USD")
    out.push({ id: "cashapp", label: "Cash App", hasAmount: true, href: `https://cash.app/$${e(h.cashapp)}/${amount}` });
  if (h.monzo && bill.currency === "GBP")
    out.push({ id: "monzo", label: "Monzo", hasAmount: true, href: `https://monzo.me/${e(h.monzo)}/${amount}?d=${e(note)}` });
  if (h.revolut)
    out.push({ id: "revolut", label: "Revolut", hasAmount: false, href: `https://revolut.me/${e(h.revolut)}` });
  if (h.wise)
    out.push({ id: "wise", label: "Wise", hasAmount: false, href: `https://wise.com/pay/me/${e(h.wise)}` });
  if (h.zelle) out.push({ id: "zelle", label: "Zelle", hasAmount: false, copy: h.zelle });
  if (h.other) out.push({ id: "other", label: "Bank / other", hasAmount: false, copy: h.other });
  return out;
}
