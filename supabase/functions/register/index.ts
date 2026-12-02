// Records a free (complimentary) workshop sign-up in `registrations`. No payment involved.
// Signing up twice with the same email is treated as success, so a retry never shows an error.
import { admin, json } from "../_shared/supabase.ts";

// The only event that can be registered for. The client says which one; anything else is rejected.
const EVENTS = new Set(["pcos-webinar-2026-12-06"]);

// The live site is served from www (the bare domain 308-redirects there). For local testing,
// add origins with: supabase secrets set ALLOWED_ORIGINS=https://www.therightmolecule.com,http://localhost:5173
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://www.therightmolecule.com")
  .split(",").map((o) => o.trim()).filter(Boolean);

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
// Letters (any script), spaces, and . ' - between words. No digits, URLs or markup.
const NAME_RE = /^[\p{L}\p{M}]+(?:[ .'-]+[\p{L}\p{M}]+)*\.?$/u;

// Text field: trimmed, internal whitespace collapsed. null when blank, undefined when not a string or too long.
function clean(v: unknown, max: number): string | null | undefined {
  if (v == null || v === "") return null;
  if (typeof v !== "string") return undefined;
  const s = v.trim().replace(/\s+/g, " ");
  return s.length > max ? undefined : s || null;
}

Deno.serve(async (req) => {
  // CORS only stops other websites' browsers; the checks below still apply to every caller.
  const origin = req.headers.get("Origin") ?? "";
  if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: "Origin not allowed" }, 403);
  const cors = corsHeaders(origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);
  if (!(req.headers.get("Content-Type") ?? "").startsWith("application/json")) {
    return json({ error: "Expected JSON" }, 415, cors);
  }
  if (Number(req.headers.get("Content-Length") ?? 0) > 2048) return json({ error: "Request too large" }, 413, cors);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400, cors);
  }

  const event = typeof body.event === "string" ? body.event : "";
  if (!EVENTS.has(event)) return json({ error: "Unknown event" }, 400, cors);

  const name = clean(body.name, 80);
  const email = clean(body.email, 254)?.toLowerCase();
  if (!name || name.length < 2 || !NAME_RE.test(name)) {
    return json({ error: "Please enter your name using letters only." }, 400, cors);
  }
  if (!email || !EMAIL_RE.test(email) || email.split("@")[0].length > 64) {
    return json({ error: "Please enter a valid email address." }, 400, cors);
  }

  const { error } = await admin.from("registrations").upsert(
    { event, customer_name: name, customer_email: email },
    { onConflict: "event,customer_email", ignoreDuplicates: true },
  );
  if (error) {
    console.error("registrations insert failed", error);
    return json({ error: "Could not reserve your seat. Please try again." }, 500, cors);
  }

  return json({ ok: true }, 200, cors);
});
