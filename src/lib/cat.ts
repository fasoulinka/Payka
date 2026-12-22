// Original pixel-art orange tabby, built from a tiny grid so it can change mood.
export type Mood = "happy" | "thinking" | "sad" | "sleepy" | "money";
export type Accessory = "glasses" | "tongue" | "heart" | "wink" | "blush";
export const ACCESSORIES: Accessory[] = ["glasses", "tongue", "heart", "wink", "blush"];
export const CAT_W = 16;
export const CAT_H = 13;

const PALETTE: Record<string, string> = {
  o: "#1b1b1b", // outline
  f: "#f6a04d", // fur
  s: "#d9772b", // stripes
  c: "#ffe9cc", // cream muzzle
  p: "#f9a7b6", // pink ears / cheeks
  n: "#e5607a", // nose
  k: "#1b1b1b", // eyes + mouth
  w: "#ffffff", // eye shine
  b: "#5cc8ff", // tear
  g: "#ffd23f", // coin
  d: "#e39b00", // coin centre
};

const wide = "o" + "f".repeat(14) + "o";
const narrow = ".o" + "f".repeat(12) + "o.";
const BASE = [
  "..oo........oo..",
  ".oppo......oppo.",
  ".opffooooooffpo.",
  narrow,
  wide,
  wide,
  wide,
  wide,
  wide,
  wide,
  narrow,
  "..o" + "f".repeat(10) + "o..",
  "...oooooooooo...",
];

export function catPixels(mood: Mood, accessory?: Accessory): { x: number; y: number; fill: string }[] {
  const g = BASE.map((r) => r.split(""));
  const set = (r: number, c: number, ch: string) => {
    g[r][c] = ch;
  };
  const both = (r: number, c: number, ch: string) => {
    set(r, c, ch);
    set(r, CAT_W - 1 - c, ch);
  };

  // face
  for (let r = 8; r <= 10; r++) for (let c = 5; c <= 10; c++) set(r, c, "c");
  both(8, 7, "n");
  both(8, 8, "n");
  [[3, 7], [3, 8], [4, 7], [4, 8]].forEach(([r, c]) => set(r, c, "s"));
  both(4, 5, "s");
  both(5, 1, "s");
  both(7, 1, "s");

  const smile = () => {
    set(9, 6, "k");
    set(9, 9, "k");
    set(10, 7, "k");
    set(10, 8, "k");
  };

  switch (mood) {
    case "happy":
      both(5, 5, "k");
      both(6, 4, "k");
      both(6, 6, "k");
      both(8, 3, "p");
      smile();
      break;
    case "thinking":
      [[5, 4], [5, 5], [6, 4], [6, 5]].forEach(([r, c]) => both(r, c, "k"));
      both(5, 4, "w");
      set(10, 7, "k");
      set(10, 8, "k");
      break;
    case "sad":
      [[5, 4], [5, 6], [6, 5], [7, 4], [7, 6]].forEach(([r, c]) => both(r, c, "k"));
      both(8, 4, "b");
      set(10, 6, "k");
      set(10, 9, "k");
      set(9, 7, "k");
      set(9, 8, "k");
      break;
    case "sleepy":
      both(6, 4, "k");
      both(6, 5, "k");
      both(6, 6, "k");
      set(10, 7, "k");
      set(10, 8, "k");
      break;
    case "money":
      for (let r = 5; r <= 7; r++) for (let c = 4; c <= 6; c++) both(r, c, "g");
      both(6, 5, "d");
      both(8, 3, "p");
      smile();
      break;
  }

  // Accessories give every friend their own cat. They are drawn over the mood.
  if (accessory === "glasses") {
    for (let r = 5; r <= 6; r++) for (const c of [3, 4, 5, 6, 9, 10, 11, 12]) set(r, c, "k");
    set(5, 7, "k");
    set(5, 8, "k");
    set(5, 4, "w");
    set(5, 10, "w");
  } else if (accessory === "tongue") {
    smile();
    set(11, 7, "n");
    set(11, 8, "n");
  } else if (accessory === "heart") {
    for (const c of [4, 6]) {
      set(5, c, "n");
      set(5, CAT_W - 1 - c, "n");
    }
    for (const c of [4, 5, 6]) {
      set(6, c, "n");
      set(6, CAT_W - 1 - c, "n");
    }
    set(7, 5, "n");
    set(7, CAT_W - 1 - 5, "n");
  } else if (accessory === "wink") {
    // left eye open (happy arc), right eye a flat line
    for (const [r, c] of [[5, 5], [6, 4], [6, 6]]) set(r, c, "k");
    for (const [r, c] of [[5, 5], [6, 4], [6, 6], [6, 5], [7, 4], [7, 6]]) set(r, CAT_W - 1 - c, "f");
    for (const c of [9, 10, 11]) set(6, c, "k");
    smile();
  } else if (accessory === "blush") {
    smile();
    both(8, 3, "p");
    both(8, 4, "p");
    both(9, 3, "p");
    both(9, 4, "p");
  }

  const out: { x: number; y: number; fill: string }[] = [];
  g.forEach((row, y) =>
    row.forEach((ch, x) => {
      if (ch !== ".") out.push({ x, y, fill: PALETTE[ch] });
    }),
  );
  return out;
}

/** Standalone SVG string (used to generate app icons). */
export function catSvg(mood: Mood, size: number, bg?: string, pad = 0): string {
  const side = CAT_W + pad * 2; // always square, cat centred vertically
  const dy = Math.floor((side - CAT_H) / 2);
  const rects = catPixels(mood)
    .map((p) => `<rect x="${p.x + pad}" y="${p.y + dy}" width="1" height="1" fill="${p.fill}"/>`)
    .join("");
  const back = bg ? `<rect width="${side}" height="${side}" fill="${bg}"/>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" width="${size}" height="${size}" shape-rendering="crispEdges">${back}${rects}</svg>`;
}
