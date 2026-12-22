"use client";

import { useT } from "@/lib/i18n";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Cat, MascotFrame } from "./Cat";
import { Screen } from "./Screen";
import { Icon } from "./Icon";
import { PayView } from "./PayView";
import { load, save } from "@/lib/client";
import { effective, getLive, saveClaims, savePaid, type LiveState } from "@/lib/live";
import { allocate, computeTotals, convertCents, formatMoney } from "@/lib/split";

export function LiveView({ id, who }: { id: string; who?: string }) {
  const t = useT();
  const [state, setState] = useState<LiveState | null>(null);
  const [missing, setMissing] = useState(false);
  const [me, setMe] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [mine, setMine] = useState<number[] | null>(null);
  const dirty = useRef(false);
  const meKey = `oioi.iam.live.${id}`;

  const refresh = useCallback(async () => {
    try {
      const s = await getLive(id);
      if (!s) return setMissing(true);
      setState(s);
    } catch {
      /* keep what we have; retry on the next tick */
    }
  }, [id]);

  useEffect(() => {
    refresh();
    const t = setInterval(() => {
      if (!dirty.current) refresh();
    }, 6000);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    if (!state || me) return;
    const fromLink = who ? state.bill.people.find((p) => p.toLowerCase() === who.toLowerCase()) : undefined;
    const saved = load<string | null>(meKey, null);
    if (fromLink) setMe(fromLink);
    else if (saved && state.bill.people.includes(saved)) setMe(saved);
  }, [state, me, who, meKey]);

  useEffect(() => {
    if (state && me && mine === null) setMine(state.claims[me] || []);
  }, [state, me, mine]);

  const eff = useMemo(() => (state ? effective(state.bill, mine && me ? { ...state.claims, [me]: mine } : state.claims) : null), [state, mine, me]);

  if (missing) {
    return (
      <Screen tone="coral" title={t("Hmm, that link is broken.")}>
        <MascotFrame mood="sad" />
        <p className="lead">{t("Ask whoever sent it to share it again.")}</p>
        <a className="btn" href="/">{t("Split a new bill")}</a>
      </Screen>
    );
  }
  if (!state || !eff) {
    return (
      <Screen tone="peach" title={t("One sec…")}>
        <div className="center"><MascotFrame mood="sleepy" /></div>
      </Screen>
    );
  }

  const bill = state.bill;
  const money = (c: number) => (bill.collect ? formatMoney(convertCents(c, bill.collect.rate), bill.collect.currency) : formatMoney(c, bill.currency));

  if (!me) {
    return (
      <Screen tone="peach" title={<>{t("{name} paid.", { name: bill.payer })}<br />{t("Which one are you?")}</>} kicker={bill.title}>
        <div className="chips">
          {bill.people.map((p) => (
            <button key={p} className="chip big" onClick={() => { setMe(p); save(meKey, p); }}>{p}</button>
          ))}
        </div>
      </Screen>
    );
  }

  if (paying) {
    return (
      <PayView
        bill={eff.bill}
        hash={`live-${id}`}
        who={me}
        onBack={() => setPaying(false)}
        onPaid={(name, paid) => { savePaid(id, name, paid).catch(() => {}); }}
        note={t("Shared items get cheaper if more people pick them, so this can change a little.")}
      />
    );
  }

  function toggle(i: number) {
    const cur = mine || [];
    const next = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i];
    setMine(next);
    dirty.current = true;
    saveClaims(id, me as string, next)
      .then((claims) => setState((s) => (s ? { ...s, claims } : s)))
      .catch(() => {})
      .finally(() => { dirty.current = false; });
  }

  const myTotal = computeTotals(eff.bill).perPerson[me]?.total ?? 0;
  const picked = new Set(mine || []);
  return (
    <Screen tone="peach" title={t("What did you have?")} kicker={`${t("{name} paid", { name: bill.payer })}${bill.title ? ` · ${bill.title}` : ""}`}>
      <p className="lead">{t("Tap your items. Shared ones split between everyone who taps them.")}</p>
      <div className="card flat">
        {bill.items.map((it, i) => {
          const others = eff.claimedBy[i].filter((p) => p !== me);
          const n = others.length + (picked.has(i) ? 1 : 0);
          return (
            <button key={i} className={`pickrow ${picked.has(i) ? "on" : ""}`} onClick={() => toggle(i)} aria-pressed={picked.has(i)}>
              <span className="tick">{picked.has(i) && <Icon name="check" />}</span>
              <span className="pname">
                {it.name}
                {others.length > 0 && <small> · {t("also {names}", { names: others.join(", ") })}</small>}
              </span>
              <span>{money(picked.has(i) && n > 1 ? allocate(it.cents, Array(n).fill(1))[0] : it.cents)}</span>
            </button>
          );
        })}
      </div>
      <div className="pickbar">
        <div className="pickcat"><Cat mood={myTotal > 0 ? "money" : "sleepy"} /></div>
        <div>
          <div className="fine left">{t("Your share so far, with tax and tip")}</div>
          <strong>{money(myTotal)}</strong>
        </div>
      </div>
      <button className="btn big stick" disabled={myTotal === 0} onClick={() => setPaying(true)}>
        {me === bill.payer ? t("See who owes me") : t("Show me how to pay")} <Icon name="arrow" />
      </button>
      {eff.unclaimed.length > 0 && <p className="fine">{t("Not picked yet: {names}.", { names: eff.unclaimed.map((u) => u.name).join(", ") })}</p>}
    </Screen>
  );
}
