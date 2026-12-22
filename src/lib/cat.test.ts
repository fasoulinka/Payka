import { describe, expect, it } from "vitest";
import { CAT_H, CAT_W, catPixels, type Mood } from "./cat";

describe("pixel cat", () => {
  it.each(["happy", "thinking", "sad", "sleepy", "money"] as Mood[])("%s fits the grid and is left-right symmetric in the eyes", (mood) => {
    const px = catPixels(mood);
    expect(px.length).toBeGreaterThan(100);
    for (const p of px) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(CAT_W);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(CAT_H);
    }
    // Eye rows (5-7) must mirror across the centre line.
    const key = (x: number, y: number) => px.find((p) => p.x === x && p.y === y)?.fill;
    for (let y = 5; y <= 7; y++) for (let x = 0; x < 8; x++) expect(key(x, y)).toBe(key(CAT_W - 1 - x, y));
  });

  it("every base row is exactly 16 wide (checked via full-row coverage)", () => {
    const px = catPixels("happy");
    for (let y = 4; y <= 9; y++) {
      expect(px.filter((p) => p.y === y)).toHaveLength(CAT_W);
    }
  });
});

import { ACCESSORIES as _ACC } from "./cat";
describe("cat accessories", () => {
  it.each(_ACC)("%s stays inside the grid and changes the cat", (acc) => {
    const plain = catPixels("happy");
    const px = catPixels("happy", acc);
    for (const p of px) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(CAT_W);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(CAT_H);
    }
    expect(JSON.stringify(px)).not.toBe(JSON.stringify(plain));
  });
});
