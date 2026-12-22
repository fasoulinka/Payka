"use client";

import { useEffect, useMemo, useState } from "react";
import { MascotFrame } from "./Cat";
import { Screen } from "./Screen";
import { Icon } from "./Icon";
import { APP_NAME } from "@/lib/config";
import { load, save } from "@/lib/client";
import { allocate, computeTotals, convertCents, formatMoney, participants, paymentLinks, type Bill } from "@/lib/split";

export function PayView({ bill, hash, who, onBack, onPaid, note }: { bill: Bill; hash: string; who?: string; onBack?: () => void; onPaid?: (name: string, paid: boolean) => void; note?: string }) {
  const [ready, setReady] = useState(false);
  const [iam, setIam] = useState<string | null>(null);
  const [paid, setPaid] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState("");
  const totals = useMemo(() => computeTotals(bill), [bill]);
  const money = (c: number) => formatMoney(c, bill.currency);
  const cmoney = (c: number) => (bill.collect ? formatMoney(convertCents(c, bill.collect.rate), bill.collect.currency) : money(c));
  const label = bill.title || "our bill";
  const iamKey = `oioi.iam.${hash}`;
  const paidKey = `oioi.paid.${hash}`;

  useEffect(() => {
    const fromLink = who ? bill.people.find((p) => p.toLowerCase() === who.toLowerCase()) : undefined;
    const saved = load<string | null>(iamKey, null);
    if (fromLink) setIam(fromLink);
    else if (saved && bill.people.includes(saved)) setIam(saved);
    setPaid(load(paidKey, {}));
    setReady(true);
  }, [bill.people, iamKey, paidKey, who]);

  function pick(name: string) {
    setIam(name);
    save(iamKey, name);
  }
  function togglePaid(name: string) {
    const next = { ...paid, [name]: !paid[name] };
    setPaid(next);
    save(paidKey, next);
    onPaid?.(name, !!next[name]);
  }
  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      /* ignore */
    }
  }
  async function nudge(name: string, cents: number) {
    const text = `Hey ${name}! Your share for ${label} is ${cmoney(cents)} Tap to pay: ${window.location.href}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(name);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      /* ignore */
    }
  }

  /** What this person's share is made of, line by line. */
  function lines(name: string) {
    const out: { name: string; cents: number }[] = [];
    for (const it of bill.items) {
      const who = participants(it, bill.people);
      const idx = who.indexOf(name);
      if (idx < 0) continue;
      out.push({ name: it.name + (who.length > 1 ? ` (1/${who.length})` : ""), cents: allocate(it.cents, who.map(() => 1))[idx] });
    }
    return out;
  }

  if (!ready) {
    return (
      <Screen tone="blue" title="One sec…">
        <div className="center">
          <MascotFrame mood="sleepy" tone="peach" />
        </div>
      </Screen>
    );
  }

  /* ------------------------- who are you? ------------------------------ */
  if (!iam) {
    return (
      <Screen tone="blue" title={<>{bill.payer} paid.<br />Which one are you?</>} kicker={label}>
        <MascotFrame mood="thinking" tone="peach" />
        <div className="chips">
          {bill.people.map((p) => (
            <button key={p} className="chip big" onClick={() => pick(p)}>
              {p}
            </button>
          ))}
        </div>
        <p className="fine">Total {money(totals.grandTotal)} · {APP_NAME} · no account needed</p>
      </Screen>
    );
  }

  const mine = totals.perPerson[iam];
  const payButton = (l: ReturnType<typeof paymentLinks>[number], primary: boolean) =>
    l.href ? (
      <a key={l.id} className={`btn ${primary ? "big" : "ghost"}`} href={l.href} target="_blank" rel="noopener noreferrer">
        Pay with {l.label}
      </a>
    ) : (
      <button key={l.id} className={`btn ${primary ? "big" : "ghost"}`} onClick={() => copyText(l.id, l.copy || "")}>
        {copied === l.id ? "Copied" : `${l.label}: copy ${l.id === "zelle" ? "email / phone" : "details"}`}
        <small className="sub">{l.copy}</small>
      </button>
    );

  /* ------------------------- the person who paid ----------------------- */
  if (iam === bill.payer) {
    return (
      <Screen tone="lav" title={<>You paid.<br />Here's who owes you.</>} kicker={label} onBack={onBack ?? (() => setIam(null))}>
        <MascotFrame mood="money" tone="lime" />
        <div className="card">
          {totals.settlements.length === 0 && <p className="fine">Nobody owes anything.</p>}
          {totals.settlements.map((s) => (
            <div key={s.from} className="row" style={{ justifyContent: "space-between" }}>
              <div>
                <strong>{s.from}</strong>
                <div>{cmoney(s.cents)}</div>
              </div>
              <button className="btn ghost small" onClick={() => nudge(s.from, s.cents)}>
                {copied === s.from ? "Copied" : "Copy nudge"}
              </button>
            </div>
          ))}
        </div>
        <p className="fine">“Copy nudge” writes a friendly reminder you can paste into your chat.</p>
        <Breakdown bill={bill} totals={totals} money={money} />
      </Screen>
    );
  }

  /* ------------------------- someone who owes -------------------------- */
  const links = paymentLinks(bill, mine.total, `${label} (${APP_NAME})`);
  const isPaid = !!paid[iam];
  const mylines = lines(iam);
  return (
    <Screen
      tone={isPaid ? "lime" : "peach"}
      title={isPaid ? <>All square!</> : <>Hey {iam}!</>}
      kicker={label}
      onBack={onBack ?? (() => setIam(null))}
    >
      <MascotFrame mood={isPaid ? "happy" : "money"} tone={isPaid ? "lime" : "blue"} />
      <div className="amountcard">
        <div className="who">You owe {bill.payer}</div>
        <div className="amt">{cmoney(mine.total)}</div>
        {bill.collect && <div className="fine">{money(mine.total)} at 1 {bill.currency} = {bill.collect.rate} {bill.collect.currency}</div>}
      </div>

      {mine.total > 0 && !isPaid && (
        <div className="paybtns">
          {links.length === 0 && <p className="note">{bill.payer} hasn't added a way to pay yet. Ask them how they'd like to be paid.</p>}
          {links.slice(0, 1).map((l) => payButton(l, true))}
          {links.length > 1 && (
            <details className="more">
              <summary>Other ways to pay</summary>
              <div className="paybtns">{links.slice(1).map((l) => payButton(l, false))}</div>
            </details>
          )}
          {links.some((l) => !l.hasAmount) && <p className="fine">Some apps can't take the amount from a link, so send exactly {cmoney(mine.total)}.</p>}
        </div>
      )}
      {mine.total > 0 && (
        <button className={`btn ${isPaid ? "ghost" : "done"}`} onClick={() => togglePaid(iam)}>
          {isPaid ? "Undo: not paid yet" : <><Icon name="check" /> I paid</>}
        </button>
      )}
      {mine.total === 0 && <p className="lead">You don't owe anything.</p>}

      <div className="card lines">
        <h2>Your share</h2>
        {mylines.map((l, i) => (
          <div key={i} className="trow">
            <span>{l.name}</span>
            <span>{money(l.cents)}</span>
          </div>
        ))}
        {mine.tax > 0 && (
          <div className="trow">
            <span>Tax</span>
            <span>{money(mine.tax)}</span>
          </div>
        )}
        {mine.tip > 0 && (
          <div className="trow">
            <span>Tip</span>
            <span>{money(mine.tip)}</span>
          </div>
        )}
        <div className="trow sum">
          <span>Total</span>
          <span>{money(mine.total)}</span>
        </div>
      </div>
      {note && <p className="fine">{note}</p>}
      <p className="fine">“Paid” is only remembered on this phone. {APP_NAME} never moves money; the buttons open your own payment app.</p>
    </Screen>
  );
}

function Breakdown({ bill, totals, money }: { bill: Bill; totals: ReturnType<typeof computeTotals>; money: (c: number) => string }) {
  return (
    <div className="card lines">
      <h2>The whole bill</h2>
      {bill.items.map((it) => (
        <div key={it.id} className="trow">
          <span>
            {it.name} <small>({participants(it, bill.people).join(", ")})</small>
          </span>
          <span>{money(it.cents)}</span>
        </div>
      ))}
      {bill.taxCents > 0 && (
        <div className="trow">
          <span>Tax</span>
          <span>{money(bill.taxCents)}</span>
        </div>
      )}
      {bill.tipCents > 0 && (
        <div className="trow">
          <span>Tip</span>
          <span>{money(bill.tipCents)}</span>
        </div>
      )}
      <div className="trow sum">
        <span>Total</span>
        <span>{money(totals.grandTotal)}</span>
      </div>
    </div>
  );
}
