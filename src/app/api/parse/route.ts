import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { DEFAULT_MODEL } from "@/lib/config";
import { SUBMIT_BILL_TOOL, SYSTEM_PROMPT, billFromModel } from "@/lib/parse";
import { cleanName } from "@/lib/split";

export const runtime = "nodejs";
export const maxDuration = 60;

// Best-effort per-instance rate limit so a leaked URL can't drain your Anthropic credit.
// Serverless instances don't share memory, so ALSO set a monthly spend limit in the Anthropic Console.
const hits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_HITS = 15;

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_HITS;
}

const MAX_IMAGE_CHARS = 5_500_000; // ~4 MB of base64
const IMAGE_RE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "The app isn't connected to Claude yet. Add ANTHROPIC_API_KEY in Vercel settings." },
      { status: 503 },
    );
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (limited(ip)) {
    return NextResponse.json({ error: "Easy there! Too many tries. Wait a few minutes and try again." }, { status: 429 });
  }

  let body: { contacts?: unknown; alternatives?: unknown; transcript?: unknown; image?: unknown; me?: unknown; people?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "That request didn't look right." }, { status: 400 });
  }

  const transcript = typeof body.transcript === "string" ? body.transcript.trim().slice(0, 2000) : "";
  const alternatives = Array.isArray(body.alternatives)
    ? body.alternatives.filter((x): x is string => typeof x === "string").slice(0, 12).map((x) => x.slice(0, 300))
    : [];
  const me = cleanName(body.me) || "Me";
  const known = Array.isArray(body.people) ? body.people.slice(0, 20).map(cleanName).filter(Boolean) : [];

  const contacts = Array.isArray(body.contacts) ? body.contacts.slice(0, 60).map(cleanName).filter(Boolean) : [];

  let imageBlock: Anthropic.ImageBlockParam | null = null;
  if (typeof body.image === "string" && body.image) {
    if (body.image.length > MAX_IMAGE_CHARS) {
      return NextResponse.json({ error: "That photo is too big. Try again closer to the receipt." }, { status: 413 });
    }
    const m = IMAGE_RE.exec(body.image);
    if (!m) return NextResponse.json({ error: "I can only read JPG, PNG or WebP photos." }, { status: 400 });
    imageBlock = {
      type: "image",
      source: { type: "base64", media_type: m[1] as "image/jpeg" | "image/png" | "image/webp" | "image/gif", data: m[2] },
    };
  }
  if (!imageBlock && !transcript) {
    return NextResponse.json({ error: "Snap a receipt or tell me what everyone had." }, { status: 400 });
  }

  const prompt =
    `Call the ${SUBMIT_BILL_TOOL.name} tool with the result. Do not reply in plain text.\n\n` +
    `The speaker's name is "${me}".` +
    (known.length ? ` People the speaker marked as present at this meal (include them): ${known.join(", ")}.` : "") +
    (contacts.length ? ` Spelling reference for names they often split with: ${contacts.join(", ")}.` : "") +
    `\n\nWhat the speaker said (may be empty), as typed by speech recognition. It may have misheard rare words, especially dish and drink names:\n"""${transcript}"""` +
    (alternatives.length ? `\n\nThe recognizer's alternative guesses per phrase (best guess | other guesses):\n${alternatives.map((a) => "- " + a).join("\n")}` : "");

  try {
    const client = new Anthropic({ apiKey });
    const msg = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      tools: [SUBMIT_BILL_TOOL],
      tool_choice: { type: "auto" },
      messages: [
        {
          role: "user",
          content: imageBlock ? [imageBlock, { type: "text", text: prompt }] : [{ type: "text", text: prompt }],
        },
      ],
    });

    const call = msg.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    const parsed = call ? billFromModel(call.input, me, Array.from(new Set([...known, ...contacts]))) : null;
    if (!parsed || parsed.bill.items.length === 0) {
      return NextResponse.json(
        { error: "I couldn't find any items. Try a clearer photo, or say what everyone had." },
        { status: 422 },
      );
    }
    return NextResponse.json({ bill: parsed.bill, unclear: parsed.unclear, date: parsed.date });
  } catch (err) {
    const status = err instanceof Anthropic.APIError ? err.status : undefined;
    console.error("parse failed", status, err instanceof Error ? err.message : err);
    if (status === 401) return NextResponse.json({ error: "The Claude key isn't valid. Check ANTHROPIC_API_KEY." }, { status: 503 });
    if (status === 429 || status === 529) return NextResponse.json({ error: "Claude is busy right now. Try again in a moment." }, { status: 503 });
    const detail = err instanceof Error ? err.message.toLowerCase() : "";
    if (status === 402 || detail.includes("credit balance")) {
      return NextResponse.json({ error: "The Anthropic account is out of credits. Add credits in the Anthropic Console (Plans & Billing)." }, { status: 503 });
    }
    if (status === 404 || detail.includes("model")) {
      return NextResponse.json({ error: "Claude model name not recognised. Remove ANTHROPIC_MODEL in Vercel or set it to a valid model." }, { status: 503 });
    }
    if (status === 403) return NextResponse.json({ error: "The Claude key doesn't have permission. Create a new key in the Anthropic Console." }, { status: 503 });
    if (status === 400) return NextResponse.json({ error: "Claude rejected that request. Try a smaller photo or fewer words." }, { status: 502 });
    return NextResponse.json({ error: "Something went wrong reading that. Please try again." }, { status: 502 });
  }
}
