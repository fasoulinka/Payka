import { load, save } from "./client";

/** Optional sign-in by emailed code. Uses Supabase's REST endpoints directly (no extra library). */
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || "";
const SESSION = "oioi.session";

export type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string } };

export const authEnabled = () => !!URL_ && !!KEY;
export const getSession = (): Session | null => load<Session | null>(SESSION, null);
export function signOut() {
  try {
    localStorage.removeItem(SESSION);
  } catch {
    /* ignore */
  }
}

const H = { apikey: KEY, "Content-Type": "application/json" };

function toSession(j: { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; user?: { id: string; email?: string } }): Session {
  return {
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at ?? Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
    user: { id: j.user?.id ?? "", email: j.user?.email ?? "" },
  };
}

export async function sendCode(email: string): Promise<void> {
  const res = await fetch(`${URL_}/auth/v1/otp`, { method: "POST", headers: H, body: JSON.stringify({ email, create_user: true }) });
  if (!res.ok) throw new Error(res.status === 429 ? "rate" : "send");
}

export async function verifyCode(email: string, token: string): Promise<Session> {
  const res = await fetch(`${URL_}/auth/v1/verify`, { method: "POST", headers: H, body: JSON.stringify({ type: "email", email, token: token.replace(/\s/g, "") }) });
  if (!res.ok) throw new Error("code");
  const s = toSession(await res.json());
  save(SESSION, s);
  return s;
}

/** A valid access token, refreshed when it is about to expire. null if signed out. */
export async function accessToken(): Promise<string | null> {
  const s = getSession();
  if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  try {
    const res = await fetch(`${URL_}/auth/v1/token?grant_type=refresh_token`, { method: "POST", headers: H, body: JSON.stringify({ refresh_token: s.refresh_token }) });
    if (!res.ok) {
      signOut();
      return null;
    }
    const n = toSession(await res.json());
    n.user = n.user.id ? n.user : s.user;
    save(SESSION, n);
    return n.access_token;
  } catch {
    return s.access_token;
  }
}

export type Bundle = Record<string, unknown>;

export async function pullBundle(): Promise<Bundle | null> {
  const t = await accessToken();
  if (!t) return null;
  const res = await fetch(`${URL_}/rest/v1/user_prefs?select=data`, { headers: { apikey: KEY, Authorization: `Bearer ${t}` }, cache: "no-store" });
  if (!res.ok) throw new Error("pull");
  const rows = (await res.json()) as { data: Bundle }[];
  return rows[0]?.data ?? null;
}

export async function pushBundle(data: Bundle): Promise<void> {
  const t = await accessToken();
  const s = getSession();
  if (!t || !s) return;
  const res = await fetch(`${URL_}/rest/v1/user_prefs?on_conflict=user_id`, {
    method: "POST",
    headers: { apikey: KEY, Authorization: `Bearer ${t}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ user_id: s.user.id, data, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error("push");
}
