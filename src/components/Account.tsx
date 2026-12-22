"use client";

import { useState } from "react";
import { Screen } from "./Screen";
import { Icon } from "./Icon";
import { sendCode, verifyCode, type Session } from "@/lib/auth";

export function Account({ session, syncing, onBack, onSignedIn, onSignOut }: { session: Session | null; syncing: boolean; onBack: () => void; onSignedIn: (s: Session) => void; onSignOut: () => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function send() {
    setErr("");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setErr("That email doesn't look right.");
    setBusy(true);
    try {
      await sendCode(email.trim());
      setSent(true);
    } catch (e) {
      setErr(e instanceof Error && e.message === "rate" ? "Too many tries. Wait a minute and try again." : "Couldn't send the code. Check the email and try again.");
    }
    setBusy(false);
  }
  async function verify() {
    setErr("");
    setBusy(true);
    try {
      onSignedIn(await verifyCode(email.trim(), code));
    } catch {
      setErr("That code didn't work. Check it, or ask for a new one.");
    }
    setBusy(false);
  }

  if (session) {
    return (
      <Screen tone="peach" title="Your account" onBack={onBack}>
        <div className="card flat">
          <p className="lead">Signed in as <strong>{session.user.email}</strong></p>
          <p className="fine">{syncing ? "Syncing your bills…" : "Your bills, friends and payment details are saved to your account and follow you to any phone."}</p>
        </div>
        <button className="btn ghost" onClick={onSignOut}>Sign out</button>
        <p className="fine">Signing out keeps what's on this phone. It just stops syncing.</p>
      </Screen>
    );
  }

  return (
    <Screen tone="peach" title="Keep your bills safe" onBack={onBack}>
      <ul className="why">
        <li><Icon name="check" /> <span><strong>Switch phones, keep everything.</strong> Your bills, friends and payment details come with you.</span></li>
        <li><Icon name="check" /> <span><strong>Nothing disappears.</strong> Without an account, bills live only in this browser. Clearing it, or Safari after a week unused, wipes them.</span></li>
        <li><Icon name="check" /> <span><strong>Keep control of live bills.</strong> See who picked and who paid, from any device.</span></li>
      </ul>
      <p className="fine left">Totally optional. You never need an account to split a bill, and your friends never do either.</p>
      {!sent ? (
        <>
          <label className="field">
            <span>Your email</span>
            <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
          </label>
          <button className="btn big" disabled={busy} onClick={send}>{busy ? "Sending…" : "Email me a code"}</button>
        </>
      ) : (
        <>
          <p className="lead">We sent a code to {email}. Type it here.</p>
          <label className="field">
            <span>Code from the email</span>
            <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" maxLength={10} />
          </label>
          <button className="btn big" disabled={busy || code.replace(/\s/g, "").length < 6} onClick={verify}>{busy ? "Checking…" : "Sign in"}</button>
          <button className="link" onClick={() => { setSent(false); setCode(""); }}>Use a different email</button>
        </>
      )}
      {err && <p className="err">{err}</p>}
      <p className="fine">We only use your email to sign you in. No password, no spam.</p>
    </Screen>
  );
}
