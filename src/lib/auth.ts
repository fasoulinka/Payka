import { load, save } from "./client";

/** Optional sign-in by emailed code. Uses Supabase's REST endpoints directly (no extra library). */
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY || "";
const SESSION = "oioi.session";

export type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string; name?: string } };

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

export async function sendLink(email: string, name?: string): Promise<void> {
  const redirect = encodeURIComponent(window.location.origin);
  const res = await fetch(`${URL_}/auth/v1/otp?redirect_to=${redirect}`, { method: "POST", headers: H, body: JSON.stringify({ email, create_user: true, data: name ? { name } : undefined }) });
  if (!res.ok) throw new Error(res.status === 429 ? "rate" : "send");
}

/** When the emailed link opens the app, it carries the session in the URL hash. Reads it, saves it, cleans the URL. */
export async function sessionFromUrl(): Promise<Session | null> {
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const access = h.get("access_token");
  const refresh = h.get("refresh_token");
  if (!access || !refresh) return null;
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  try {
    const res = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${access}` } });
    if (!res.ok) return null;
    const u = (await res.json()) as { id: string; email?: string; user_metadata?: { name?: string } };
    const s: Session = {
      access_token: access,
      refresh_token: refresh,
      expires_at: Math.floor(Date.now() / 1000) + Number(h.get("expires_in") || 3600),
      user: { id: u.id, email: u.email ?? "", name: u.user_metadata?.name },
    };
    save(SESSION, s);
    return s;
  } catch {
    return null;
  }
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
