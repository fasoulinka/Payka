import { describe, expect, it } from "vitest";
import { billFromModel } from "./parse";
import { computeTotals } from "./split";

describe("billFromModel", () => {
  it("turns model output into a safe bill with cents", () => {
    const out = billFromModel(
      {
        title: "Sushi Place",
        currency: "USD",
        people: ["Molly", "Dani"],
        payer: "Kamilla",
        items: [
          { name: "Sushi", price: 24, people: ["Kamilla"] },
          { name: "Ice cream", price: 5.5, people: ["molly"] },
          { name: "Fries", price: 9.99, people: [] },
        ],
        tax: 3.3,
        tip: 6,
        unclear: "Fries unassigned",
      },
      "Kamilla",
      ["Molly"],
    );
    expect(out).not.toBeNull();
    const b = out!.bill;
    expect(b.people).toEqual(["Kamilla", "Molly", "Dani"]);
    expect(b.items.map((i) => i.cents)).toEqual([2400, 550, 999]);
    expect(b.items[1].people).toEqual(["Molly"]);
    expect(b.taxCents).toBe(330);
    const t = computeTotals(b);
    expect(Object.values(t.perPerson).reduce((a, p) => a + p.total, 0)).toBe(t.grandTotal);
    expect(out!.unclear).toBe("Fries unassigned");
  });

  it("survives junk", () => {
    expect(billFromModel(null, "Me", [])).toBeNull();
    expect(billFromModel("nope", "Me", [])).toBeNull();
    const out = billFromModel({ people: [], items: [{ name: "x", price: "abc", people: [] }] }, "Me", []);
    expect(out!.bill.items[0].cents).toBe(0);
    expect(out!.bill.people).toEqual(["Me"]);
  });
});
