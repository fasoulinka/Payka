import type { Bill } from "./split";

export function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode etc. — the app still works without it */
  }
}

/** Shrinks a phone photo so the upload is small and fast (and fits Vercel's request limit). */
export async function fileToResizedDataUrl(file: File, maxDim = 1280, quality = 0.78): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  return canvas.toDataURL("image/jpeg", quality);
}

export function demoBill(me: string): Bill {
  const you = me || "Me";
  const friends = ["Molly", "Dani"];
  return {
    v: 1,
    title: "Sushi night",
    currency: "USD",
    payer: you,
    people: [you, ...friends],
    items: [
      { id: "d0", name: "Dragon roll", cents: 1600, people: [you] },
      { id: "d1", name: "Salmon nigiri", cents: 1200, people: ["Dani"] },
      { id: "d2", name: "Mochi ice cream", cents: 750, people: ["Molly"] },
      { id: "d3", name: "Edamame (to share)", cents: 600, people: [] },
      { id: "d4", name: "Green tea", cents: 450, people: [you, "Molly"] },
    ],
    taxCents: 360,
    tipCents: 900,
    handles: {},
  };
}

export function newId(): string {
  return "i" + Math.random().toString(36).slice(2, 8);
}
