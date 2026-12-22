import { describe, expect, it } from "vitest";
import {
  allocate,
  computeTotals,
  decodeBill,
  encodeBill,
  paymentLinks,
  parseMoneyToCents,
  validateBill,
  type Bill,
} from "./split";

const base = (over: Partial<Bill> = {}): Bill => ({
  v: 1,
  title: "Dinner",
  currency: "USD",
  payer: "Kamilla",
  people: ["Kamilla", "Molly", "Dani"],
  items: [],
  taxCents: 0,
  tipCents: 0,
  handles: {},
  ...over,
});

describe("allocate", () => {
  it("always sums exactly", () => {
    for (const total of [0, 1, 2, 99, 100, 1000, 1001, 123457]) {
      for (const n of [1, 2, 3, 4, 7]) {
        const out = allocate(total, Array(n).fill(1));
        expect(out.reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.max(...out) - Math.min(...out)).toBeLessThanOrEqual(1);
      }
    }
  });
  it("splits proportionally and still sums exactly", () => {
    const out = allocate(1000, [3333, 3333, 3334]);
    expect(out.reduce((a, b) => a + b, 0)).toBe(1000);
  });
  it("falls back to equal when all weights are zero", () => {
    expect(allocate(10, [0, 0])).toEqual([5, 5]);
  });
  it("handles negative totals (discounts)", () => {
    const out = allocate(-1000, [1, 1, 1]);
    expect(out.reduce((a, b) => a + b, 0)).toBe(-1000);
  });
});

describe("computeTotals", () => {
  it("assigns items, shares tax and tip in proportion, and everything adds up", () => {
    const bill = base({
      items: [
        { id: "1", name: "Sushi", cents: 2400, people: ["Kamilla"] },
        { id: "2", name: "Ice cream", cents: 600, people: ["Molly"] },
        { id: "3", name: "Fries", cents: 900, people: [] }, // shared by all three
      ],
      taxCents: 330,
      tipCents: 600,
    });
    const t = computeTotals(bill);
    expect(t.subtotal).toBe(3900);
    expect(t.grandTotal).toBe(3900 + 330 + 600);
    const sum = Object.values(t.perPerson).reduce((a, p) => a + p.total, 0);
    expect(sum).toBe(t.grandTotal);
    // Dani only had a third of the fries
    expect(t.perPerson.Dani.items).toBe(300);
    expect(t.perPerson.Kamilla.items).toBe(2700);
    // Kamilla paid, so only Molly and Dani owe her
    expect(t.settlements.map((s) => s.from).sort()).toEqual(["Dani", "Molly"]);
    expect(t.settlements.every((s) => s.to === "Kamilla")).toBe(true);
  });

  it("splits an item between two people exactly, even with an odd cent", () => {
    const bill = base({ items: [{ id: "1", name: "Taxi", cents: 1001, people: ["Molly", "Dani"] }] });
    const t = computeTotals(bill);
    expect(t.perPerson.Molly.total + t.perPerson.Dani.total).toBe(1001);
    expect(t.perPerson.Kamilla.total).toBe(0);
  });

  it("ignores unknown names and shares with everyone instead", () => {
    const bill = base({ items: [{ id: "1", name: "Pizza", cents: 900, people: ["Nobody"] }] });
    const t = computeTotals(bill);
    expect(Object.values(t.perPerson).map((p) => p.total)).toEqual([300, 300, 300]);
  });

  it("works when tax and tip are zero and nobody ordered", () => {
    const t = computeTotals(base());
    expect(t.grandTotal).toBe(0);
    expect(t.settlements).toEqual([]);
  });
});

describe("parseMoneyToCents", () => {
  it.each([
    ["12.40", 1240],
    ["$12.4", 1240],
    ["12,40", 1240],
    ["1,234.50", 123450],
    ["1.234,50", 123450],
    ["1,234", 123400],
    ["-5", -500],
    ["20", 2000],
  ])("%s -> %i", (input, cents) => {
    expect(parseMoneyToCents(input)).toBe(cents);
  });
  it("rejects non-numbers", () => {
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("")).toBeNull();
  });
});

describe("validateBill + link codec", () => {
  it("round-trips a bill through a share link", () => {
    const bill = base({
      title: "Суши",
      items: [{ id: "1", name: "Ролл", cents: 1250, people: ["Molly"] }],
      handles: { venmo: "kamilla-s" },
    });
    const noIds = (b: typeof bill | null) => ({ ...b, items: b!.items.map(({ id: _id, ...r }) => r) });
    expect(noIds(decodeBill(encodeBill(bill)))).toEqual(noIds(bill));
  });

  it("matches names case-insensitively and drops junk", () => {
    const b = validateBill({
      people: ["Kamilla", "molly", "Molly "],
      payer: "KAMILLA",
      items: [
        { name: "Cake", cents: 500, people: ["MOLLY", "ghost"] },
        { name: "", cents: 100, people: [] },
        { name: "Bad", cents: "oops", people: [] },
      ],
      handles: { venmo: "bad handle!!", paypal: "ok_name" },
      currency: "XXX",
    });
    expect(b).not.toBeNull();
    expect(b!.people).toEqual(["Kamilla", "molly"]);
    expect(b!.payer).toBe("Kamilla");
    expect(b!.items).toHaveLength(1);
    expect(b!.items[0].people).toEqual(["molly"]);
    expect(b!.handles).toEqual({ paypal: "ok_name" });
    expect(b!.currency).toBe("USD");
  });

  it("rejects garbage and oversized links", () => {
    expect(decodeBill("not base64 at all !!!")).toBeNull();
    expect(decodeBill("a".repeat(30000))).toBeNull();
    expect(validateBill({ people: [], items: [] })).toBeNull();
    expect(validateBill(null)).toBeNull();
  });
});

describe("paymentLinks", () => {
  it("builds amount-filled links and hides USD-only apps for other currencies", () => {
    const usd = base({ handles: { venmo: "kam", paypal: "kam", cashapp: "kam", revolut: "kam" } });
    const links = paymentLinks(usd, 1240, "Dinner");
    expect(links.map((l) => l.id)).toEqual(["venmo", "paypal", "cashapp", "revolut"]);
    expect(links[0].href).toContain("amount=12.40");
    expect(links[1].href).toBe("https://www.paypal.com/paypalme/kam/12.40USD");

    const eur = base({ currency: "EUR", handles: { venmo: "kam", paypal: "kam", revolut: "kam" } });
    expect(paymentLinks(eur, 1240, "x").map((l) => l.id)).toEqual(["paypal", "revolut"]);
  });
  it("encodes the note safely", () => {
    const b = base({ handles: { venmo: "kam" } });
    const href = paymentLinks(b, 100, "a&b=c d")[0].href;
    expect(href).toContain("note=a%26b%3Dc%20d");
  });
});

import { computeTotals as _ct, type Bill as _B } from "./split";
describe("even fees and shared items", () => {
  const base: _B = {
    v: 1, title: "", currency: "USD", payer: "A", people: ["A", "B", "C"],
    items: [
      { id: "1", name: "Teapot for two", cents: 1000, people: ["A", "B"] },
      { id: "2", name: "Cake", cents: 2000, people: ["C"] },
    ],
    taxCents: 300, tipCents: 0, handles: {},
  };
  it("splits a two-person item equally", () => {
    const t = _ct(base);
    expect(t.perPerson.A.items).toBe(500);
    expect(t.perPerson.B.items).toBe(500);
  });
  it("splits tax by what each had by default", () => {
    const t = _ct(base);
    expect(t.perPerson.C.tax).toBe(200);
    expect(t.perPerson.A.tax).toBe(50);
  });
  it("splits tax evenly when evenFees is set", () => {
    const t = _ct({ ...base, evenFees: true });
    expect([t.perPerson.A.tax, t.perPerson.B.tax, t.perPerson.C.tax]).toEqual([100, 100, 100]);
    expect(t.perPerson.A.total + t.perPerson.B.total + t.perPerson.C.total).toBe(3300);
  });
});

import { paymentLinks as _pl, validateBill as _vb } from "./split";
describe("payment methods", () => {
  const mk = (handles: Record<string, string>, currency = "USD") =>
    _vb({ v: 1, title: "", currency, payer: "A", people: ["A", "B"], items: [{ id: "1", name: "x", cents: 1000, people: [] }], taxCents: 0, tipCents: 0, handles })!;
  it("zelle and other are copy-only", () => {
    const l = _pl(mk({ zelle: "a@b.co", other: "Kaspi +7 701 000 00 00" }), 500, "n");
    expect(l.map((x) => [x.id, !!x.href, x.copy])).toEqual([["zelle", false, "a@b.co"], ["other", false, "Kaspi +7 701 000 00 00"]]);
  });
  it("rejects a bad zelle value", () => {
    expect(mk({ zelle: "not valid" }).handles.zelle).toBeUndefined();
  });
  it("monzo only for GBP and carries the amount", () => {
    expect(_pl(mk({ monzo: "kam" }, "USD"), 500, "n")).toHaveLength(0);
    expect(_pl(mk({ monzo: "kam" }, "GBP"), 500, "n")[0].href).toContain("/kam/5.00");
  });
});

import { encodeBill as _enc, decodeBill as _dec } from "./split";
describe("link codec", () => {
  const bill: _B = {
    v: 1, title: "Sushi night", currency: "USD", payer: "Kamilla", people: ["Kamilla", "Molly", "Dani"],
    items: [
      { id: "i0", name: "Dragon roll", cents: 1600, people: ["Kamilla"] },
      { id: "i1", name: "Edamame", cents: 600, people: [] },
      { id: "i2", name: "Salep (hot drink)", cents: 450, people: ["Molly", "Dani"] },
      { id: "i3", name: "Miso soup", cents: 500, people: ["Dani"] },
      { id: "i4", name: "Green tea", cents: 300, people: ["Molly"] },
    ],
    taxCents: 210, tipCents: 400, evenFees: true, handles: { venmo: "kamilla", zelle: "kam@example.com" },
  };
  it("round-trips", () => {
    const noIds = (b: _B | null) => ({ ...b, items: b!.items.map(({ id: _id, ...r }) => r) });
    expect(noIds(_dec(_enc(bill)))).toEqual(noIds(bill));
  });
  it("is much shorter than the old format", () => {
    const old = btoa(JSON.stringify(bill)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(_enc(bill).length).toBeLessThan(old.length * 0.7);
  });
  it("still opens old links", () => {
    const old = btoa(JSON.stringify(bill)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(_dec(old)?.items.length).toBe(5);
  });
  it("rejects garbage", () => {
    expect(_dec("zAAAA")).toBeNull();
  });
});

describe("collect in another currency", () => {
  const base = { v: 1 as const, title: "Istanbul", currency: "TRY" as const, payer: "A", people: ["A", "B"], items: [{ id: "i0", name: "Kebab", cents: 100000, people: ["B"] }], taxCents: 0, tipCents: 0, handles: { venmo: "a" } };
  it("round-trips through the link and converts pay links", () => {
    const bill = { ...base, collect: { currency: "USD" as const, rate: 0.0231 } };
    const back = decodeBill(encodeBill(bill));
    expect(back?.collect).toEqual({ currency: "USD", rate: 0.0231 });
    const links = paymentLinks(back!, 100000, "x");
    expect(links[0].href).toContain("amount=23.10");
  });
  it("drops a nonsense rate or same currency", () => {
    expect(validateBill({ ...base, collect: { currency: "USD", rate: -1 } })?.collect).toBeUndefined();
    expect(validateBill({ ...base, collect: { currency: "TRY", rate: 2 } })?.collect).toBeUndefined();
  });
});
