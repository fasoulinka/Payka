import { validateBill, type Bill, type Item } from "./split";

/** Live bills: shared through a small online database so friends can pick their own items. */
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || "";

export const liveEnabled = () => !!URL_ && !!KEY;

export type PaidState = Record<string, "said" | "confirmed">;
export type LiveState = { bill: Bill; claims: Record<string, number[]>; paid: PaidState };

async function rpc<T>(name: string, args: Record<string, unknown>, token?: string): Promise<T> {
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`live ${name} ${res.status}`);
  return (await res.json()) as T;
}

export function newSecret(): string {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Items start claimed by whoever the speech/receipt already named. Items with nobody stay open. */
export function initialClaims(bill: Bill): Record<string, number[]> {
  const claims: Record<string, number[]> = {};
  for (const p of bill.people) claims[p] = [];
  bill.items.forEach((it, i) => {
    for (const p of it.people) if (claims[p] && !claims[p].includes(i)) claims[p].push(i);
  });
  return claims;
}

export async function createLive(bill: Bill, secret: string, token?: string): Promise<string> {
  const open: Bill = { ...bill, items: bill.items.map((it) => ({ ...it, people: [] })) };
  const id = await rpc<string>("create_bill", { p_data: { bill: open, claims: initialClaims(bill) }, p_secret: secret }, token);
  const claims = initialClaims(bill);
  // seed claims one person at a time (set_claims is the only writer for claims)
  for (const p of Object.keys(claims)) if (claims[p].length) await rpc("set_claims", { p_id: id, p_person: p, p_items: claims[p] });
  return id;
}

export async function getLive(id: string): Promise<LiveState | null> {
  const r = await rpc<{ data: { bill: unknown }; claims: Record<string, number[]>; paid: PaidState } | null>("get_bill", { p_id: id });
  if (!r) return null;
  const bill = validateBill(r.data?.bill);
  if (!bill) return null;
  return { bill, claims: r.claims || {}, paid: r.paid || {} };
}

export const saveClaims = (id: string, person: string, items: number[]) =>
  rpc<Record<string, number[]>>("set_claims", { p_id: id, p_person: person, p_items: items });

export const savePaid = (id: string, person: string, paid: boolean, secret?: string) =>
  rpc<PaidState>("set_paid", { p_id: id, p_person: person, p_paid: paid, p_secret: secret ?? null });

/** The bill as it stands from the picks so far; items nobody picked yet are set aside. */
export function effective(bill: Bill, claims: Record<string, number[]>): { bill: Bill; unclaimed: Item[]; claimedBy: string[][] } {
  const claimedBy = bill.items.map((_, i) => bill.people.filter((p) => (claims[p] || []).includes(i)));
  const items: Item[] = [];
  const unclaimed: Item[] = [];
  bill.items.forEach((it, i) => {
    if (claimedBy[i].length) items.push({ ...it, people: claimedBy[i] });
    else unclaimed.push(it);
  });
  return { bill: { ...bill, items }, unclaimed, claimedBy };
}
