"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon } from "./Icon";
import { effective, getLive, savePaid, type LiveState } from "@/lib/live";
import { computeTotals, convertCents, formatMoney } from "@/lib/split";

type E = { title: string; date: string; payer: string; currency: string; live: { id: string; secret: string } };

export function LiveBillCard({ e, dateText, onRemind, onRemove, remindedKey }: { e: E; dateText: string; onRemind: (name: string, cents: number) => void; onRemove: () => void; remindedKey: string }) {
  const [s, setS] = useState<LiveState | null>(null);
  const load = useCallback(async () => {
    try {
      setS(await getLive(e.live.id));
    } catch {
      /* offline: keep last */
    }
  }, [e.live.id]);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);

  const col = s?.bill.collect;
  const money = (c: number) => (col ? formatMoney(convertCents(c, col.rate), col.currency) : formatMoney(c, e.currency));
  const eff = s ? effective(s.bill, s.claims) : null;
  const tot = eff ? computeTotals(eff.bill) : null;
  const rows = tot ? tot.settlements.map((x) => ({ name: x.from, cents: x.cents, st: s?.paid[x.from] })) : [];
  const waiting = s ? s.bill.people.filter((p) => p !== e.payer && !(s.claims[p] || []).length) : [];
  const open = rows.filter((r) => r.st !== "confirmed").reduce((a, r) => a + r.cents, 0);

  async function toggle(name: string, on: boolean) {
    try {
      const paid = await savePaid(e.live.id, name, on, e.live.secret);
      setS((x) => (x ? { ...x, paid } : x));
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="card billcard">
      <div className="billhead">
        <div>
          <div className="billtitle">{e.title}</div>
          <div className="fine left">{dateText} · {e.payer} paid · friends pick items</div>
        </div>
        <span className={`status ${open > 0 || waiting.length ? "open" : "done"}`}>{!s ? "…" : open > 0 ? `${money(open)} open` : waiting.length ? "Waiting" : "All settled"}</span>
      </div>
      {rows.map((r) => (
        <div key={r.name} className="billrow">
          <div className="who2">
            <strong>{r.name}</strong>
            <span className="fine left">{money(r.cents)}{r.st === "said" ? " · says paid" : ""}</span>
          </div>
          <button className="pill" disabled={r.st === "confirmed"} onClick={() => onRemind(r.name, r.cents)}>
            <Icon name="bell" /> {remindedKey === r.name ? "Copied" : "Remind"}
          </button>
          <button className={`pill ${r.st === "confirmed" ? "on" : ""}`} onClick={() => toggle(r.name, r.st !== "confirmed")}>
            <Icon name="check" /> Paid
          </button>
        </div>
      ))}
      {waiting.length > 0 && <p className="fine left">Haven't picked yet: {waiting.join(", ")}.</p>}
      {eff && eff.unclaimed.length > 0 && <p className="fine left">Nobody has picked: {eff.unclaimed.map((u) => u.name).join(", ")}.</p>}
      <div className="billfoot">
        <button className="pill wide" onClick={() => onRemind("", 0)}>
          <Icon name="copy" /> Copy link
        </button>
        <button className="pill wide" onClick={load}>
          <Icon name="arrow" /> Refresh
        </button>
        <button className="pill sq" onClick={onRemove} aria-label="Remove this bill">
          <Icon name="trash" />
        </button>
      </div>
    </div>
  );
}
