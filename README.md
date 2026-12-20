# Oioi

Snap a receipt, say who had what, send one link. Friends tap their name and pay: no accounts, no logging.

> **Name check:** a quick web search found no bill-splitting app called Oioi. It did find an unrelated
> baby/maternity brand called OiOi (Australia) and a pending US trademark application for OIOI covering
> furniture. That is not a legal clearance: search the USPTO (and your launch countries) and check the
> domain and app-store names before launching. The name lives in one file, `src/lib/config.ts`.

## How it works

1. **Snap**: a photo of the receipt (optional) and a sentence like *"Molly got the ice cream, I had the sushi, we split the fries"* (typed or spoken, any language).
2. **Read**: `/api/parse` sends the photo + sentence to Claude, which returns the line items and who had each one.
3. **Check**: you review and fix anything on screen.
4. **Maths**: all money is plain integer cents in `src/lib/split.ts` (largest-remainder rounding), so totals always add up. Claude only *reads*; it never does the arithmetic.
5. **Share**: the bill is encoded in the link (`/b/<data>`), so nothing is stored on a server. Friends pick their name and get pay buttons (Venmo, PayPal.me, Cash App, Revolut) that open their own app with the amount filled in. The app never moves money.

## Run it

```bash
npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000
npm test                     # engine + parser tests
npm run build
```

## Deploy (Vercel)

1. Import this repo in Vercel (Add New → Project). Next.js is detected automatically.
2. Settings → Environment Variables → add `ANTHROPIC_API_KEY` (mark it **Sensitive**), then redeploy.
3. In the Anthropic Console, set a **monthly spend limit** for the key. `/api/parse` has a basic per-instance rate limit, but serverless instances don't share memory, so the spend limit is the real safety net.

## Known limits

- "Paid" ticks are saved only on that friend's own phone (there is no database).
- Revolut links can't carry an amount; Venmo and Cash App links only appear for USD bills.
- Voice input uses the browser's speech recognition (best on Chrome/Android and iOS Safari); everywhere else, use the keyboard's dictation.
- The camera opens on one tap (browsers don't allow opening it automatically).
