// Vercel Function: the unsubscribe link in our own emails (the welcome).
// Newsletters go out as Resend broadcasts, which carry their own links.
//
// GET /api/unsubscribe?t=… shows a page that posts the token straight back,
// so a mail scanner opening the link doesn't unsubscribe anyone.
// POST /api/unsubscribe?t=… does it. That's also what a mail app's own
// "Unsubscribe" button sends (List-Unsubscribe-Post, RFC 8058), with the
// token in the address; a form post from the page sends it as a field.
// Unsubscribe links don't expire.

import { configured, readToken, unsubscribe, htmlPage, postBackPage, backLink } from "./_lib/newsletter.js";

const SIGN_UP = `<p>Changed your mind? You can sign up again on the site.</p>${backLink}`;
const invalid = () =>
  htmlPage(
    "This link doesn't work",
    `<h1>This link doesn't work</h1><p>It may have got cut short on the way. Every newsletter has its own unsubscribe link at the bottom too.</p>${backLink}`,
    400
  );

export function GET(request) {
  const t = new URL(request.url).searchParams.get("t") ?? "";
  if (!readToken(t, "unsubscribe")) return invalid();
  return postBackPage("/api/unsubscribe", t, "Unsubscribing…", "Unsubscribe");
}

export async function POST(request) {
  if (!configured()) return htmlPage("Not set up yet", `<h1>This isn't set up yet</h1>${backLink}`, 503);
  const form = await request.formData().catch(() => null);
  const t = form?.get("t") ?? new URL(request.url).searchParams.get("t");
  const email = readToken(t, "unsubscribe");
  if (!email) return invalid();

  try {
    await unsubscribe(email); // not on the list any more: already done
  } catch (err) {
    console.error("unsubscribe failed", err);
    return htmlPage("Something went wrong", `<h1>Something went wrong</h1><p>Try the link again in a bit.</p>${backLink}`, 502);
  }
  return htmlPage("You're off the list", `<h1>You're off the list</h1><p>No more emails from me. Thanks for reading!</p>${SIGN_UP}`);
}
