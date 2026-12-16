// Vercel Function: email sign-ups from the site's subscribe form.
//
// The form only ever talks to this endpoint; this is the one place that knows
// the list lives with Buttondown (https://docs.buttondown.com). To move the
// list elsewhere later, change subscribe() below and nothing else.
//
// Sign-ups are double opt-in: Buttondown emails a confirmation link, and
// nobody gets mail until they click it.
//
// Needs the BUTTONDOWN_API_KEY environment variable (Vercel → Settings →
// Environment Variables).
//
// POST { email, website } → 200 { status: "check-inbox" | "already" }
//                         → 4xx/5xx { error }
// `website` is a honeypot: a field people never see, that bots fill in.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// Adds the address to the list, unconfirmed; Buttondown sends the
// confirmation email. Returns "check-inbox", "already" or "unavailable".
async function subscribe(email, ip) {
  const res = await fetch("https://api.buttondown.com/v1/subscribers", {
    method: "POST",
    headers: {
      Authorization: `Token ${process.env.BUTTONDOWN_API_KEY}`,
      "Content-Type": "application/json",
      "X-API-Version": "2026-11-10",
    },
    body: JSON.stringify({
      email_address: email,
      type: "unactivated", // double opt-in
      // passed on for Buttondown's spam checks: every request comes from
      // this function, so without it they'd all share Vercel's addresses
      ...(ip ? { ip_address: ip } : {}),
    }),
  });
  if (res.ok) return "check-inbox";

  const text = await res.text();
  if (res.status === 400) {
    // already on the list: subscribed, waiting to confirm, or unsubscribed
    // (who has to come back through Buttondown's own page, not this form)
    if (/already|exists|subscriber_suppressed/i.test(text)) return "already";
    if (/newsletter_not_accepting_subscribers/.test(text)) return "unavailable";
  }
  console.error("Buttondown sign-up failed", res.status, text);
  throw new Error("sign-up failed");
}

// Vercel calls these by request method, with a web Request, and sends back
// the Response they return. (A default export would be called Node-style,
// with (req, res), and a returned Response would be ignored.)
export function GET() {
  return json({ error: "Use POST." }, 405);
}

export async function POST(request) {
  if (!process.env.BUTTONDOWN_API_KEY) return json({ error: "Sign-ups aren't set up yet." }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Bad request." }, 400);
  }

  // a bot filled in the hidden field: pretend it worked, add nothing
  if (body?.website) return json({ status: "check-inbox" });

  const email = String(body?.email ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email))
    return json({ error: "That doesn't look like an email address." }, 400);

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();

  try {
    const status = await subscribe(email, ip);
    if (status === "unavailable") return json({ error: "Sign-ups are paused. Try again later." }, 503);
    return json({ status });
  } catch {
    return json({ error: "Something went wrong. Try again in a bit." }, 502);
  }
}
