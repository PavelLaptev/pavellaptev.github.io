// Vercel Function: email sign-ups from the site's subscribe form.
//
// Sign-ups are double opt-in: this sends our own confirmation email (see
// api/_lib/newsletter.js), and the address goes on the list only once its
// link is clicked (api/confirm.js). Nobody gets mail before that.
//
// POST { email, website } → 200 { status: "check-inbox" | "already" }
//                         → 4xx/5xx { error }
// `website` is a honeypot: a field people never see, that bots fill in.

import { EMAIL, configured, json, lookup, makeToken, send, confirmationEmail } from "./_lib/newsletter.js";

// Vercel calls these by request method, with a web Request, and sends back
// the Response they return. (A default export would be called Node-style,
// with (req, res), and a returned Response would be ignored.)
export function GET() {
  return json({ error: "Use POST." }, 405);
}

export async function POST(request) {
  if (!configured()) return json({ error: "Sign-ups aren't set up yet." }, 503);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Bad request." }, 400);
  }

  // a bot filled in the hidden field: pretend it worked, send nothing
  if (body?.website) return json({ status: "check-inbox" });

  const email = String(body?.email ?? "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email))
    return json({ error: "That doesn't look like an email address." }, 400);

  try {
    const state = await lookup(email);
    if (state === "active") return json({ status: "already" });

    const link = `${new URL(request.url).origin}/api/confirm?t=${makeToken(email, "confirm")}`;
    await send({ to: email, ...confirmationEmail(link) });
    return json({ status: "check-inbox" });
  } catch (err) {
    console.error("sign-up failed", err);
    return json({ error: "Something went wrong. Try again in a bit." }, 502);
  }
}
