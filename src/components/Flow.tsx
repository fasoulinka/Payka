"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Cat, MascotFrame } from "./Cat";
import { CameraView } from "./Camera";
import { Icon } from "./Icon";
import { ACCESSORIES, type Accessory } from "@/lib/cat";
import { Screen } from "./Screen";
import { Account } from "./Account";
import { accessToken, authEnabled, getSession, pullBundle, pushBundle, signOut, type Bundle, type Session } from "@/lib/auth";
import { LiveBillCard } from "./LiveBillCard";
import { fetchRate, guessHomeCurrency } from "@/lib/home";
import { createLive, liveEnabled, newSecret } from "@/lib/live";
import { APP_NAME, TAGLINE } from "@/lib/config";
import { fileToResizedDataUrl, load, newId, save } from "@/lib/client";
import {
  CURRENCIES,
  cleanHandleFor,
  HANDLE_KEYS,
  cleanName,
  computeTotals,
  decodeBill,
  encodeBill,
  convertCents,
  formatMoney,
  parseMoneyToCents,
  sameName,
  type Bill,
  type Currency,
  type Handles,
  type Item,
} from "@/lib/split";

type Step = "home" | "camera" | "talk" | "review" | "share" | "bills" | "account";
type Entry = { hash: string; title: string; date: string; payer: string; people: string[]; currency: string; collect?: Bill["collect"]; live?: { id: string; secret: string } };

const BUBBLE_COLORS = ["#f6c6d8", "#f9d5e0", "#f2b5cb", "#e9b8e2", "#ffd3da"];
function colorFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return BUBBLE_COLORS[h % BUBBLE_COLORS.length];
}
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function prettyDate(iso: string) {
  const d = new Date(iso + "T12:00:00");
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const LANGS = [
  { code: "en-US", label: "English (US)" },
  { code: "en-GB", label: "English (UK)" },
  { code: "en-IN", label: "English (India)" },
  { code: "en-AU", label: "English (AU)" },
  { code: "en-CA", label: "English (Canada)" },
  { code: "ru-RU", label: "Русский" },
  { code: "kk-KZ", label: "Қазақша" },
  { code: "uz-UZ", label: "Oʻzbekcha" },
  { code: "ky-KG", label: "Кыргызча" },
  { code: "uk-UA", label: "Українська" },
  { code: "tr-TR", label: "Türkçe" },
  { code: "es-ES", label: "Español (España)" },
  { code: "es-MX", label: "Español (México)" },
  { code: "fr-FR", label: "Français" },
  { code: "de-DE", label: "Deutsch" },
  { code: "it-IT", label: "Italiano" },
  { code: "pt-PT", label: "Português (PT)" },
  { code: "pt-BR", label: "Português (BR)" },
  { code: "nl-NL", label: "Nederlands" },
  { code: "pl-PL", label: "Polski" },
  { code: "cs-CZ", label: "Čeština" },
  { code: "sk-SK", label: "Slovenčina" },
  { code: "hu-HU", label: "Magyar" },
  { code: "ro-RO", label: "Română" },
  { code: "bg-BG", label: "Български" },
  { code: "sr-RS", label: "Српски" },
  { code: "hr-HR", label: "Hrvatski" },
  { code: "sl-SI", label: "Slovenščina" },
  { code: "el-GR", label: "Ελληνικά" },
  { code: "sv-SE", label: "Svenska" },
  { code: "nb-NO", label: "Norsk" },
  { code: "da-DK", label: "Dansk" },
  { code: "fi-FI", label: "Suomi" },
  { code: "is-IS", label: "Íslenska" },
  { code: "lt-LT", label: "Lietuvių" },
  { code: "lv-LV", label: "Latviešu" },
  { code: "et-EE", label: "Eesti" },
  { code: "ar-SA", label: "العربية" },
  { code: "he-IL", label: "עברית" },
  { code: "fa-IR", label: "فارسی" },
  { code: "hi-IN", label: "हिन्दी" },
  { code: "bn-BD", label: "বাংলা" },
  { code: "ur-PK", label: "اردو" },
  { code: "ta-IN", label: "தமிழ்" },
  { code: "te-IN", label: "తెలుగు" },
  { code: "mr-IN", label: "मराठी" },
  { code: "gu-IN", label: "ગુજરાતી" },
  { code: "th-TH", label: "ไทย" },
  { code: "vi-VN", label: "Tiếng Việt" },
  { code: "id-ID", label: "Bahasa Indonesia" },
  { code: "ms-MY", label: "Bahasa Melayu" },
  { code: "fil-PH", label: "Filipino" },
  { code: "ja-JP", label: "日本語" },
  { code: "ko-KR", label: "한국어" },
  { code: "zh-CN", label: "中文 (普通话)" },
  { code: "zh-TW", label: "中文 (台灣)" },
  { code: "yue-Hant-HK", label: "粵語" },
  { code: "ka-GE", label: "ქართული" },
  { code: "hy-AM", label: "Հայերեն" },
  { code: "az-AZ", label: "Azərbaycanca" },
  { code: "sw-KE", label: "Kiswahili" },
  { code: "af-ZA", label: "Afrikaans" },
];

export function Flow() {
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>("home");
  const [photo, setPhoto] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [me, setMe] = useState("");
  const [friends, setFriends] = useState<string[]>([]);
  const [present, setPresent] = useState<string[]>([]);
  const [handles, setHandles] = useState<Handles>({});
  const [bill, setBill] = useState<Bill | null>(null);
  const [unclear, setUnclear] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [lang, setLang] = useState("en-US");
  const [listening, setListening] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [newFriend, setNewFriend] = useState("");
  const [history, setHistory] = useState<Entry[]>([]);
  const [billDate, setBillDate] = useState("");
  const [paidTick, setPaidTick] = useState(0);
  const [editPeople, setEditPeople] = useState(false);
  const [editMe, setEditMe] = useState(false);
  const [cats, setCats] = useState<Record<string, Accessory>>({});
  const [editingHash, setEditingHash] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState("");
  const [payPick, setPayPick] = useState<keyof Handles | null>(null);
  const [toast, setToast] = useState("");
  const [acct, setAcct] = useState<Session | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [removed, setRemoved] = useState<string[]>([]);
  const syncReady = useRef(false);
  const [pickMode, setPickMode] = useState(false);
  const [home, setHome] = useState<Currency>("USD");
  const [rateMsg, setRateMsg] = useState("");
  const [liveRef, setLiveRef] = useState<{ id: string; secret: string } | null>(null);
  const [busyIdx, setBusyIdx] = useState(0);
  const recRef = useRef<any>(null);
  const wantRef = useRef(false);
  const altsRef = useRef<string[]>([]);
  const [interim, setInterim] = useState("");
  const [micMsg, setMicMsg] = useState("");

  useEffect(() => {
    setMe(load("oioi.me", ""));
    const f = load<string[]>("oioi.friends", []);
    setFriends(f);
    setPresent([]);
    setHistory(load<Entry[]>("oioi.history", []));
    setCats(load<Record<string, Accessory>>("oioi.cats", {}));
    setHandles(load("oioi.handles", {}));
    {
      const nav = (navigator.language || "en-US").toLowerCase();
      const guess =
        LANGS.find((l) => l.code.toLowerCase() === nav)?.code ||
        LANGS.find((l) => l.code.toLowerCase().split("-")[0] === nav.split("-")[0])?.code ||
        "en-US";
      setLang(load("oioi.lang", guess));
    }
    setRemoved(load<string[]>("oioi.removed", []));
    setAcct(getSession());
    setHome(load("oioi.home", guessHomeCurrency(navigator.language || "en-US")) as Currency);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (new URLSearchParams(window.location.search).get("shared") === "1") {
      window.history.replaceState(null, "", "/");
      caches
        .open("oioi-share")
        .then(async (c) => {
          const r = await c.match("/shared-receipt");
          if (!r) return;
          const blob = await r.blob();
          await c.delete("/shared-receipt");
          setPhoto(await fileToResizedDataUrl(new File([blob], "receipt.jpg", { type: blob.type })));
          setStep("talk");
        })
        .catch(() => {});
    }
    setMicOk(!!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition));
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    save("oioi.me", me);
    save("oioi.friends", friends);
    save("oioi.handles", handles);
    save("oioi.lang", lang);
    save("oioi.home", home);
    save("oioi.removed", removed);
    save("oioi.history", history);
    save("oioi.cats", cats);
  }, [ready, me, friends, handles, lang, history, cats, home, removed]);

  // every new person gets the next kind of cat (glasses, tongue, hearts...), and keeps it
  useEffect(() => {
    if (!ready) return;
    setCats((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const f of friends) {
        if (!next[f]) {
          next[f] = ACCESSORIES[Object.keys(next).length % ACCESSORIES.length];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [ready, friends]);

  useEffect(() => {
    if (!busy) return;
    setBusyIdx(0);
    const t = setInterval(() => setBusyIdx((i) => i + 1), 2400);
    return () => clearInterval(t);
  }, [busy]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const totals = useMemo(() => (bill ? computeTotals(bill) : null), [bill]);

  /* ------------------------------ actions ------------------------------ */

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      setPhoto(await fileToResizedDataUrl(file));
      setStep("talk");
    } catch {
      setError("I couldn't open that photo. Try taking it again.");
    }
  }

  function toggleMic() {
    if (listening) {
      wantRef.current = false;
      recRef.current?.stop();
      setListening(false);
      setInterim("");
      return;
    }
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    wantRef.current = true;
    setMicMsg("");
    const begin = () => {
      const rec = new Ctor();
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 5;
      rec.onresult = (e: any) => {
        let finalText = "";
        let partial = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) {
            finalText += r[0].transcript + " ";
            const alts: string[] = [];
            for (let k = 1; k < r.length; k++) if (r[k]?.transcript) alts.push(String(r[k].transcript).trim());
            if (alts.length) altsRef.current.push(`${String(r[0].transcript).trim()} | other guesses: ${alts.join(" / ")}`);
          }
          else partial += r[0].transcript;
        }
        setInterim(partial.trim());
        if (finalText.trim()) setTranscript((t) => (t ? t.trimEnd() + " " : "") + finalText.trim());
      };
      rec.onerror = (e: any) => {
        const code = e?.error;
        if (code === "not-allowed" || code === "service-not-allowed") {
          wantRef.current = false;
          setMicMsg("Microphone is blocked. Allow it in your browser settings, or use the keyboard mic to dictate.");
        } else if (code === "audio-capture") {
          wantRef.current = false;
          setMicMsg("I can't find a microphone.");
        } else if (code === "language-not-supported") {
          wantRef.current = false;
          setMicMsg("This browser can't hear that language. Try English, or type it.");
        }
        // "no-speech" and "network" blips: onend restarts below
      };
      rec.onend = () => {
        setInterim("");
        // browsers (especially Safari/Chrome mobile) stop on silence; keep going until the user taps stop
        if (wantRef.current) {
          try {
            setTimeout(() => wantRef.current && begin(), 250);
            return;
          } catch {
            /* fall through */
          }
        }
        setListening(false);
      };
      try {
        rec.start();
        recRef.current = rec;
        setListening(true);
      } catch {
        wantRef.current = false;
        setListening(false);
      }
    };
    begin();
  }

  function addFriend() {
    const name = cleanName(newFriend);
    if (!name || sameName(name, me)) return;
    if (!friends.some((f) => sameName(f, name))) setFriends([...friends, name]);
    if (!present.some((f) => sameName(f, name))) setPresent([...present, name]);
    setNewFriend("");
  }

  async function split() {
    const name = cleanName(me);
    if (!name) {
      setError("Tell me your name first so I know who “I” is.");
      return;
    }
    if (!photo && !transcript.trim()) {
      setError("Snap a receipt or tell me what everyone had.");
      return;
    }
    wantRef.current = false;
    recRef.current?.stop();
    setListening(false);
    setInterim("");
    setError("");
    setBusy(true);
    try {
      const payload = JSON.stringify({ image: photo, transcript, me: name, people: present, contacts: friends, alternatives: altsRef.current.slice(-12) });
      const send = () => {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 55_000);
        return fetch("/api/parse", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: payload,
          signal: ctl.signal,
        }).finally(() => clearTimeout(timer));
      };
      let res: Response;
      try {
        res = await send();
      } catch {
        // iOS Safari often drops the first request ("Load failed") after the camera or mic; try once more
        await new Promise((r) => setTimeout(r, 800));
        try {
          res = await send();
        } catch {
          throw new Error("Couldn't reach the server. Check your connection and tap Split again. If it keeps happening, retake the photo.");
        }
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.bill) throw new Error(data.error || "Something went wrong. Please try again.");
      const b: Bill = { ...data.bill, handles };
      // remember new people for next time
      const fresh = b.people.filter((p: string) => !sameName(p, name) && !friends.some((f) => sameName(f, p)));
      if (fresh.length) setFriends([...friends, ...fresh]);
      setBill(b);
      setUnclear(data.unclear || "");
      setBillDate(data.date || todayISO());
      setStep("review");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setEditingHash(null);
    setSentTo("");
    setPhoto(null);
    setTranscript("");
    setBill(null);
    setLink("");
    setUnclear("");
    setError("");
    setStep("home");
  }

  async function makeLink() {
    if (!bill) return;
    const final: Bill = { ...bill, handles: cleanHandles(handles) };
    let hash = encodeBill(final);
    let live: { id: string; secret: string } | undefined;
    if (pickMode && liveEnabled()) {
      setBusy(true);
      try {
        const secret = newSecret();
        const id = await createLive(final, secret, (await accessToken()) ?? undefined);
        live = { id, secret };
        hash = `live-${id}`;
      } catch {
        setBusy(false);
        setError("Couldn't make a pick-your-items link right now. Try again, or turn that option off.");
        return;
      }
      setBusy(false);
    }
    setLiveRef(live ?? null);
    setLink(live ? `${window.location.origin}/l/${live.id}` : `${window.location.origin}/b/${hash}`);
    const entry: Entry = {
      hash,
      title: final.title.trim() || `Bill · ${prettyDate(billDate || todayISO())}`,
      date: billDate || todayISO(),
      payer: final.payer,
      people: final.people,
      currency: final.currency,
      collect: final.collect,
      live,
    };
    if (editingHash && editingHash !== hash && !live) {
      const oldPaid = load<Record<string, boolean>>(`oioi.paid.${editingHash}`, {});
      save(`oioi.paid.${hash}`, oldPaid);
    }
    setHistory((h) => [entry, ...h.filter((x) => x.hash !== hash && x.hash !== editingHash)].slice(0, 60));
    setEditingHash(null);
    const fresh = final.people.filter((p) => !sameName(p, me) && !friends.some((f) => sameName(f, p)));
    if (fresh.length) setFriends([...friends, ...fresh]);
    setStep("share");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* the link box is selectable as a fallback */
    }
  }

  /* ------------------------------ bill edits --------------------------- */

  const cleanHandles = (h: Handles): Handles => {
    const out: Handles = {};
    for (const k of HANDLE_KEYS) {
      const v = cleanHandleFor(k, h[k]);
      if (v) out[k] = v;
    }
    return out;
  };
  function makeBundle(): Bundle {
    let hist = history.slice(0, 40);
    const paid: Record<string, Record<string, boolean>> = {};
    const build = () => ({ me, friends, handles, cats, home, lang, removed: removed.slice(-80), history: hist, paid });
    for (const e of hist) {
      const p = load<Record<string, boolean>>(`oioi.paid.${e.hash}`, {});
      if (Object.keys(p).length) paid[e.hash] = p;
    }
    while (JSON.stringify(build()).length > 36000 && hist.length > 5) hist = hist.slice(0, hist.length - 5);
    return build();
  }

  async function syncDown(session: Session | null) {
    if (!session) return;
    setSyncing(true);
    try {
      const r = (await pullBundle()) as Record<string, any> | null;
      if (r) {
        const gone = new Set<string>([...removed, ...((r.removed as string[]) || [])]);
        setRemoved(Array.from(gone).slice(-80));
        setHistory((h) => {
          const seen = new Set(h.map((x) => x.hash));
          const extra = ((r.history as Entry[]) || []).filter((x) => x && x.hash && !seen.has(x.hash));
          return [...h, ...extra].filter((x) => !gone.has(x.hash)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 60);
        });
        setFriends((f) => Array.from(new Set([...f, ...(((r.friends as string[]) || []).filter((x) => typeof x === "string"))])));
        setHandles((h) => ({ ...(r.handles || {}), ...h }));
        setCats((c) => ({ ...(r.cats || {}), ...c }));
        setMe((m) => m || (typeof r.me === "string" ? r.me : ""));
        for (const [hash, p] of Object.entries((r.paid as Record<string, Record<string, boolean>>) || {})) {
          const key = `oioi.paid.${hash}`;
          save(key, { ...p, ...load<Record<string, boolean>>(key, {}) });
        }
        setPaidTick((t) => t + 1);
      }
    } catch {
      /* offline: try again next time */
    }
    syncReady.current = true;
    setSyncing(false);
  }

  useEffect(() => {
    if (ready && acct) syncDown(acct);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, acct?.user.id]);

  useEffect(() => {
    if (!ready || !acct || !syncReady.current) return;
    const t = setTimeout(() => {
      pushBundle(makeBundle()).catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, acct, me, friends, handles, cats, home, history, removed, paidTick, syncing]);

  function removeEntry(hash: string) {
    setHistory((h) => h.filter((x) => x.hash !== hash));
    setRemoved((r) => [...r.filter((x) => x !== hash), hash].slice(-80));
  }

  async function setCollect(on: boolean) {
    if (!bill) return;
    if (!on) {
      setRateMsg("");
      const { collect: dropped, ...rest } = bill;
      void dropped;
      setBill(rest);
      return;
    }
    setRateMsg("Getting today's rate…");
    const r = await fetchRate(bill.currency, home);
    setRateMsg(r ? "Today's market rate. Edit it if your bank's is different." : "Couldn't get today's rate. Type the rate you'll use.");
    patchBill({ collect: { currency: home, rate: r ?? 1 } });
  }
  const patchBill = (p: Partial<Bill>) => setBill((b) => (b ? { ...b, ...p } : b));
  const patchItem = (id: string, p: Partial<Item>) =>
    setBill((b) => (b ? { ...b, items: b.items.map((i) => (i.id === id ? { ...i, ...p } : i)) } : b));
  const toggleWho = (item: Item, person: string) =>
    patchItem(item.id, {
      people: item.people.includes(person) ? item.people.filter((p) => p !== person) : [...item.people, person],
    });
  const removeItem = (id: string) => setBill((b) => (b ? { ...b, items: b.items.filter((i) => i.id !== id) } : b));
  const addItem = () =>
    setBill((b) => (b ? { ...b, items: [...b.items, { id: newId(), name: "New item", cents: 0, people: [] }] } : b));
  function addPersonToBill() {
    const name = cleanName(newFriend);
    if (!name || !bill || bill.people.some((p) => sameName(p, name))) return;
    patchBill({ people: [...bill.people, name] });
    if (!friends.some((f) => sameName(f, name))) setFriends([...friends, name]);
    setNewFriend("");
  }

  const unpaidOf = (e: Entry) => {
    const b = decodeBill(e.hash);
    if (!b) return { total: 0, rows: [] as { name: string; cents: number; paid: boolean }[] };
    const paid = load<Record<string, boolean>>(`oioi.paid.${e.hash}`, {});
    const rows = computeTotals(b).settlements.map((s) => ({ name: s.from, cents: s.cents, paid: !!paid[s.from] }));
    return { total: rows.filter((r) => !r.paid).reduce((a, r) => a + r.cents, 0), rows };
  };
  void paidTick;
  const openBills = history.filter((e) => unpaidOf(e).total > 0).length;
  function togglePaidFor(e: Entry, name: string) {
    const key = `oioi.paid.${e.hash}`;
    const cur = load<Record<string, boolean>>(key, {});
    save(key, { ...cur, [name]: !cur[name] });
    setPaidTick((t) => t + 1);
  }
  function pastGroups() {
    const seen = new Set<string>();
    const out: string[][] = [];
    for (const e of history) {
      const names = e.people.filter((p) => !sameName(p, me));
      const key = names.map((n) => n.toLowerCase()).sort().join("|");
      if (names.length < 2 || seen.has(key)) continue;
      seen.add(key);
      out.push(names);
      if (out.length >= 4) break;
    }
    return out;
  }
  const isPresent = (f: string) => present.some((p) => sameName(p, f));
  const togglePresent = (f: string) =>
    setPresent((p) => (p.some((x) => sameName(x, f)) ? p.filter((x) => !sameName(x, f)) : [...p, f]));
  function removeContact(f: string) {
    setFriends((fs) => fs.filter((x) => !sameName(x, f)));
    setPresent((p) => p.filter((x) => !sameName(x, f)));
  }

  async function sendTo(hash: string, title: string, payer: string, currency: string, name: string, cents: number, collect?: Bill["collect"]) {
    const url = `${window.location.origin}${hash.startsWith("live-") ? `/l/${hash.slice(5)}` : `/b/${hash}`}?for=${encodeURIComponent(name)}`;
    const text = cents > 0 ? `Hey ${name}! Your share for ${title || "our bill"} is ${collect ? formatMoney(convertCents(cents, collect.rate), collect.currency) : formatMoney(cents, currency)}. Tap to pay ${payer}:` : `Hey ${name}! Tap what you had on ${title || "our bill"} and pay ${payer}:`;
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ text, url });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setSentTo(`${hash}:${name}`);
      setTimeout(() => setSentTo(""), 1800);
    } catch {
      /* ignore */
    }
  }
  function editBill(e: Entry) {
    const b = decodeBill(e.hash);
    if (!b) return;
    setBill(b);
    setBillDate(e.date);
    setUnclear("");
    setEditingHash(e.hash);
    setStep("review");
  }

  /* -------------------------------- views ------------------------------ */

  if (!ready) return <Screen key={step} tone="lime" title={TAGLINE}><div className="center"><MascotFrame mood="sleepy" tone="lime" /></div></Screen>;

  if (step === "camera") {
    return (
      <CameraView
        onClose={() => setStep("home")}
        onShot={(url) => {
          setPhoto(url);
          setStep("talk");
        }}
        onFile={(f) => onPhoto(f)}
      />
    );
  }

  if (step === "home") {
    return (
      <Screen key={step} tone="lime" title={<>Split bills<br />by talking.</>} sub={TAGLINE}>
        {toast && <p className="toast"><Icon name="check" /> {toast}</p>}
        <MascotFrame mood="happy" tone="blue" />
        <button className="btn big" onClick={() => setStep("camera")}>
          <Icon name="camera" /> Snap the receipt
        </button>
        <button className="btn ghost" onClick={() => setStep("talk")}>
          <Icon name="mic" /> No receipt? Just talk
        </button>
        {history.length > 0 && (
          <button className="btn ghost" onClick={() => setStep("bills")}>
            <Icon name="bills" /> My bills{openBills > 0 ? ` · ${openBills} open` : ""}
          </button>
        )}
        {error && <p className="err">{error}</p>}
        <p className="fine">
          {acct ? `Signed in as ${acct.user.email}.` : "No account needed. Bills are saved on this phone."}{" "}
          {authEnabled() && (
            <button className="link inline" onClick={() => setStep("account")}>
              {acct ? "Account" : "Keep them safe across phones"}
            </button>
          )}
        </p>
      </Screen>
    );
  }

  if (step === "talk") {
    return (
      <Screen key={step} tone="blue" title={busy ? "Reading it…" : "Who had what?"} kicker="Step 2" onBack={busy ? undefined : () => setStep("home")}>
        {busy ? (
          <div className="center">
            <MascotFrame mood="thinking" tone="peach" />
            <p className="lead">{(photo ? ["Reading the receipt…", "Matching who had what…", "Doing the math…", "Almost there…"] : ["Listening to what you said…", "Matching who had what…", "Doing the math…", "Almost there…"])[Math.min(busyIdx, 3)]}</p>
          </div>
        ) : (
          <>
            {photo && (
              <div className="photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="Your receipt" />
                <button className="x" onClick={() => setPhoto(null)} aria-label="Remove photo">
                  ×
                </button>
              </div>
            )}

            <label className="field">
              <span>Tell me, like you'd tell a friend</span>
              <textarea
                rows={4}
                value={transcript}
                onChange={(e) => { altsRef.current = []; setTranscript(e.target.value); }}
                placeholder="Molly got the ice cream, I had the sushi, we split the fries…"
              />
            </label>

            {listening && interim && <p className="fine">…{interim}</p>}
            {micMsg && <p className="err">{micMsg}</p>}
            <div className="row">
              {micOk ? (
                <button className={`btn ${listening ? "rec" : "ghost"}`} onClick={toggleMic}>
                  {listening ? <><Icon name="stop" /> Listening… tap to stop</> : <><Icon name="mic" /> Talk instead</>}
                </button>
              ) : (
                <p className="fine">Tip: use the mic on your keyboard to dictate.</p>
              )}
              <select value={lang} onChange={(e) => { wantRef.current = false; recRef.current?.stop(); setListening(false); setLang(e.target.value); }} aria-label="Voice language">
                {LANGS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            {me && !editMe ? (
              <p className="fine left">
                Hi {me}!{" "}
                <button className="link inline" onClick={() => setEditMe(true)}>
                  Not you?
                </button>
              </p>
            ) : (
              <label className="field">
                <span>Your name</span>
                <input value={me} onChange={(e) => setMe(e.target.value)} onBlur={() => me.trim() && setEditMe(false)} placeholder="Your name" maxLength={40} />
              </label>
            )}

            <div className="field">
              <span>Who's here?</span>
              {pastGroups().length > 0 && (
                <div className="chips">
                  {pastGroups().map((g) => (
                    <button key={g.join("|")} className="chip" onClick={() => setPresent(g)}>
                      <Icon name="users" /> {g.slice(0, 3).join(", ")}
                      {g.length > 3 ? ` +${g.length - 3}` : ""}
                    </button>
                  ))}
                </div>
              )}
              <div className="bubbles">
                {friends.map((f, i) => (
                  <div key={f} className="bwrap" style={{ animationDelay: `${(i % 5) * -0.7}s` }}>
                    <button
                      className={`bubble ${isPresent(f) ? "on" : ""}`}
                      style={{ background: colorFor(f) }}
                      onClick={() => togglePresent(f)}
                      aria-pressed={isPresent(f)}
                      aria-label={f}
                    >
                      <Cat mood={isPresent(f) ? "happy" : "sleepy"} accessory={isPresent(f) ? cats[f] : undefined} />
                    </button>
                    <span className="bname">{f}</span>
                    {editPeople && (
                      <button className="bx" onClick={() => removeContact(f)} aria-label={`Remove ${f}`}>
                        ×
                      </button>
                    )}
                  </div>
                ))}
                <div className="bwrap">
                  <span className="bubble add">+</span>
                  <input
                    className="baddinput"
                    value={newFriend}
                    onChange={(e) => setNewFriend(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addFriend()}
                    onBlur={addFriend}
                    placeholder="add name"
                    maxLength={40}
                    aria-label="Add a person"
                  />
                </div>
              </div>
              <small>
                Tap who's at this meal. I'll also pick up any names you say.{" "}
                {friends.length > 0 && (
                  <button className="link inline" onClick={() => setEditPeople((v) => !v)}>
                    {editPeople ? "Done" : "Edit contacts"}
                  </button>
                )}
              </small>
            </div>

            {error && (
              <div className="oops">
                <MascotFrame mood="sad" tone="coral" />
                <p className="err">{error}</p>
              </div>
            )}

            <button className="btn big stick" onClick={split}>
              Split it <Icon name="arrow" />
            </button>
          </>
        )}
      </Screen>
    );
  }

  if (step === "account") {
    return (
      <Account
        session={acct}
        syncing={syncing}
        onBack={() => setStep("home")}
        onSignedIn={(sess) => {
          setAcct(sess);
          setToast("Signed in. Your bills will follow you.");
          setStep("home");
        }}
        onSignOut={() => {
          signOut();
          setAcct(null);
          syncReady.current = false;
          setStep("home");
        }}
      />
    );
  }

  if (step === "bills") {
    const money = (c: number, cur: string, col?: Bill["collect"]) => (col ? formatMoney(convertCents(c, col.rate), col.currency) : formatMoney(c, cur));
    return (
      <Screen key={step} tone="peach" title="My bills" onBack={() => setStep("home")}>
        {history.length === 0 && <p className="lead">Nothing yet. Split a bill and it will be saved here.</p>}
        {history.map((e) => {
          if (e.live)
            return (
              <LiveBillCard
                key={e.hash}
                e={{ ...e, live: e.live }}
                dateText={prettyDate(e.date)}
                remindedKey={sentTo.startsWith(`${e.hash}:`) ? sentTo.split(":").slice(1).join(":") : ""}
                onRemind={async (name) => {
                  if (name) return sendTo(e.hash, e.title, e.payer, e.currency, name, 0);
                  try {
                    await navigator.clipboard.writeText(`${window.location.origin}/l/${e.live!.id}`);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  } catch {
                    /* ignore */
                  }
                }}
                onRemove={() => removeEntry(e.hash)}
              />
            );
          const u = unpaidOf(e);
          return (
            <div key={e.hash} className="card billcard">
              <div className="billhead">
                <div>
                  <div className="billtitle">{e.title}</div>
                  <div className="fine left">
                    {prettyDate(e.date)} · {e.payer} paid
                  </div>
                </div>
                <span className={`status ${u.total > 0 ? "open" : "done"}`}>{u.total > 0 ? `${money(u.total, e.currency, e.collect)} open` : "All settled"}</span>
              </div>
              {u.rows.map((r) => (
                <div key={r.name} className="billrow">
                  <div className="who2">
                    <strong>{r.name}</strong>
                    <span className="fine left">{money(r.cents, e.currency, e.collect)}</span>
                  </div>
                  <button
                    className="pill"
                    disabled={r.paid}
                    onClick={() => sendTo(e.hash, e.title, e.payer, e.currency, r.name, r.cents, e.collect)}
                  >
                    <Icon name="bell" /> {sentTo === `${e.hash}:${r.name}` ? "Copied" : "Remind"}
                  </button>
                  <button className={`pill ${r.paid ? "on" : ""}`} onClick={() => togglePaidFor(e, r.name)}>
                    <Icon name="check" /> Paid
                  </button>
                </div>
              ))}
              <div className="billfoot">
                <button className="pill wide" onClick={() => editBill(e)}>
                  <Icon name="pencil" /> Edit
                </button>
                <button
                  className="pill wide"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(`${window.location.origin}/b/${e.hash}`);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    } catch {
                      /* ignore */
                    }
                  }}
                >
                  <Icon name="copy" /> {copied ? "Copied" : "Copy link"}
                </button>
                <button className="pill sq" onClick={() => removeEntry(e.hash)} aria-label="Remove this bill">
                  <Icon name="trash" />
                </button>
              </div>
            </div>
          );
        })}
        <p className="fine">Bills are saved on this phone. Mark people as paid when they pay you back.</p>
      </Screen>
    );
  }

  if (step === "review" && bill && totals) {
    const money = (c: number) => formatMoney(c, bill.currency);
    const unassigned = bill.items.filter((i) => i.people.length === 0).length;
    return (
      <Screen key={step} tone="lav" title="Does this look right?" onBack={() => setStep(editingHash ? "bills" : "talk")}>
        <label className="field">
          <span>What was it?</span>
          <input value={bill.title} onChange={(e) => patchBill({ title: e.target.value })} placeholder="Sushi night" maxLength={60} />
        </label>

        {unclear && <p className="note">{unclear}</p>}
        {unassigned > 0 && !unclear && (
          <p className="note">
            {unassigned} item{unassigned > 1 ? "s" : ""} not assigned, so {unassigned > 1 ? "they're" : "it's"} shared by everyone. Tap names to change.
          </p>
        )}

        <ul className="items">
          {bill.items.map((it) => (
            <li key={it.id} className="item">
              <div className="itemtop">
                <input
                  className="iname"
                  value={it.name}
                  onChange={(e) => patchItem(it.id, { name: e.target.value.slice(0, 40) })}
                  aria-label="Item name"
                />
                <MoneyInput cents={it.cents} onChange={(c) => patchItem(it.id, { cents: c })} label={`Price of ${it.name}`} />
                <button className="x small" onClick={() => removeItem(it.id)} aria-label={`Remove ${it.name}`}>
                  ×
                </button>
              </div>
              <div className="chips">
                {bill.people.map((p) => (
                  <button key={p} className={`chip ${it.people.includes(p) ? "on" : ""}`} onClick={() => toggleWho(it, p)}>
                    {p}
                  </button>
                ))}
                {it.people.length === 0 && <span className="hint">everyone</span>}
              </div>
            </li>
          ))}
        </ul>
        <button className="btn ghost" onClick={addItem}>
          + Add item
        </button>

        <div className="grid2">
          <label className="field">
            <span>Tax</span>
            <MoneyInput cents={bill.taxCents} onChange={(c) => patchBill({ taxCents: Math.max(0, c) })} label="Tax" />
          </label>
          <label className="field">
            <span>Tip</span>
            <MoneyInput cents={bill.tipCents} onChange={(c) => patchBill({ tipCents: Math.max(0, c) })} label="Tip" />
          </label>
          <label className="field">
            <span>Who paid?</span>
            <select value={bill.payer} onChange={(e) => patchBill({ payer: e.target.value })}>
              {bill.people.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Currency</span>
            <select value={bill.currency} onChange={(e) => patchBill({ currency: e.target.value as Currency, collect: undefined })}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>

        {bill.currency !== home && (
          <div className="card flat collect">
            <label className="switchrow">
              <input type="checkbox" checked={!!bill.collect} onChange={(e) => setCollect(e.target.checked)} />
              <span>
                <strong>Collect in {home} instead</strong>
                <small>Friends see the amount in {home}, converted from {bill.currency}.</small>
              </span>
            </label>
            <label className="field">
              <span>My currency</span>
              <select
                value={home}
                onChange={async (e) => {
                  const c = e.target.value as Currency;
                  setHome(c);
                  if (bill.collect && c !== bill.currency) {
                    const r = await fetchRate(bill.currency, c);
                    patchBill({ collect: { currency: c, rate: r ?? bill.collect.rate } });
                  } else if (c === bill.currency) setCollect(false);
                }}
              >
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            {bill.collect && (
              <div className="raterow">
                <span>1 {bill.currency} =</span>
                <input
                  inputMode="decimal"
                  value={String(bill.collect.rate)}
                  onChange={(e) => {
                    const r = parseFloat(e.target.value.replace(",", "."));
                    if (Number.isFinite(r) && r > 0) patchBill({ collect: { currency: bill.collect!.currency, rate: r } });
                  }}
                  aria-label="Exchange rate"
                />
                <span>{bill.collect.currency}</span>
              </div>
            )}
            {rateMsg && <small className="fine left">{rateMsg}</small>}
          </div>
        )}

        <div className="field">
          <span>Someone missing?</span>
          <div className="row">
            <input
              value={newFriend}
              onChange={(e) => setNewFriend(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addPersonToBill()}
              placeholder="Add a name"
              maxLength={40}
            />
            <button className="btn ghost small" onClick={addPersonToBill}>
              Add
            </button>
          </div>
        </div>

        <div className="totals card">
          <h2>Everyone owes</h2>
          {bill.people.map((p) => (
            <div key={p} className="trow">
              <span>
                {p}
                {p === bill.payer && <em> paid</em>}
              </span>
              <strong>{money(totals.perPerson[p].total)}</strong>
            </div>
          ))}
          <div className="trow sum">
            <span>Total (incl. tax &amp; tip)</span>
            <strong>{money(totals.grandTotal)}</strong>
          </div>
        </div>

        <div className="pay">
          <p className="mini-title">How should friends pay {bill.payer}?</p>
          <div className="chips">
            {HANDLE_KEYS.map((k) => (
              <button key={k} className={`chip ${handles[k] ? "on" : ""} ${payPick === k ? "pick" : ""}`} onClick={() => setPayPick(payPick === k ? null : k)}>
                {handles[k] ? <Icon name="check" /> : null}
                {{ venmo: "Venmo", paypal: "PayPal", cashapp: "Cash App", revolut: "Revolut", monzo: "Monzo", wise: "Wise", zelle: "Zelle", other: "Bank / other" }[k]}
              </button>
            ))}
          </div>
          {payPick && (
            <>
              <input
                autoFocus
                value={handles[payPick] ?? ""}
                onChange={(e) => {
                  const h = { ...handles };
                  const raw = e.target.value.slice(0, 80);
                  if (raw.trim()) h[payPick] = raw;
                  else delete h[payPick];
                  setHandles(h);
                }}
                placeholder={{ venmo: "Venmo username", paypal: "PayPal.me username", cashapp: "Cash App cashtag", revolut: "Revolut.me username", monzo: "Monzo.me username (GBP bills)", wise: "Wise pay-link username", zelle: "Zelle email or phone", other: "e.g. Kaspi +7 701 000 00 00, or IBAN" }[payPick]}
                autoCapitalize="none"
                autoCorrect="off"
                inputMode={payPick === "zelle" ? "email" : "text"}
              />
              {handles[payPick] && !cleanHandleFor(payPick, handles[payPick]) && <small className="err">That doesn't look right, so it won't be added.</small>}
            </>
          )}
          <p className="fine left">Saved on this phone. Friends get a button that opens your app. {APP_NAME} never touches money.</p>
        </div>

        <p className="fine left">Tax and tip are split fairly, in proportion to what each person had.</p>
        {liveEnabled() && (
          <label className="switchrow">
            <input type="checkbox" checked={pickMode} onChange={(e) => setPickMode(e.target.checked)} />
            <span>
              <strong>Let friends pick their own items</strong>
              <small>Each friend taps what they had on their phone. Needs the bill saved online.</small>
            </span>
          </label>
        )}
        {error && <p className="err">{error}</p>}
        <button className="btn big stick" onClick={makeLink} disabled={busy}>
          {busy ? "Making your link…" : <>Looks right, get the link <Icon name="arrow" /></>}
        </button>
      </Screen>
    );
  }

  if (step === "share" && bill && totals) {
    const money = (c: number) => (bill.collect ? formatMoney(convertCents(c, bill.collect.rate), bill.collect.currency) : formatMoney(c, bill.currency));
    const hash = liveRef ? `live-${liveRef.id}` : link.split("/b/")[1] || "";
    return (
      <Screen key={step} tone="lime" title="Send it" onBack={() => setStep("review")}>
        <p className="lead">{liveRef ? "Each friend taps what they had. You see who has picked in My bills." : "Each friend gets their own link, so nobody has to pick their name."}</p>
        <div className="card flat">
          {liveRef &&
            bill.people.filter((p) => p !== bill.payer).map((p) => (
              <div key={p} className="trow">
                <span>
                  <strong>{p}</strong>
                  <br />
                  <small className="fine left">picks their items</small>
                </span>
                <button className="btn small" onClick={() => sendTo(hash, bill.title, bill.payer, bill.currency, p, 0)}>
                  {sentTo === `${hash}:${p}` ? "Copied" : <><Icon name="send" /> Send</>}
                </button>
              </div>
            ))}
          {!liveRef && totals.settlements.length === 0 && <p className="fine">Nobody owes anything.</p>}
          {!liveRef && totals.settlements.map((s) => (
            <div key={s.from} className="trow">
              <span>
                <strong>{s.from}</strong>
                <br />
                <small className="fine left">{money(s.cents)}</small>
              </span>
              <button className="btn small" onClick={() => sendTo(hash, bill.title, bill.payer, bill.currency, s.from, s.cents, bill.collect)}>
                {sentTo === `${hash}:${s.from}` ? "Copied" : <><Icon name="send" /> Send</>}
              </button>
            </div>
          ))}
        </div>
        <button className="link" onClick={copy}>
          {copied ? "Copied" : "Or copy one link for the group chat"}
        </button>
        <button
          className="btn big stick"
          onClick={() => {
            reset();
            setToast("Saved in My bills");
          }}
        >
          Done
        </button>
        <button className="link" onClick={() => setStep("review")}>
          <Icon name="pencil" /> Edit the bill
        </button>
        <p className="fine">Saved in My bills on this phone. Tick people off there as they pay you back.</p>
      </Screen>
    );
  }

  return null;
}

function MoneyInput({ cents, onChange, label }: { cents: number; onChange: (c: number) => void; label: string }) {
  const [text, setText] = useState((cents / 100).toFixed(2));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setText((cents / 100).toFixed(2));
  }, [cents, focus]);
  return (
    <input
      className="money"
      inputMode="decimal"
      aria-label={label}
      value={text}
      onFocus={(e) => {
        setFocus(true);
        e.currentTarget.select();
      }}
      onBlur={() => setFocus(false)}
      onChange={(e) => {
        setText(e.target.value);
        const c = parseMoneyToCents(e.target.value);
        if (c !== null) onChange(c);
      }}
    />
  );
}
