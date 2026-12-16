// Vercel Function: the link in the confirmation email.
//
// GET /api/confirm?t=… shows a page that posts the token straight back; only
// that POST signs anyone up (see postBackPage in _lib/newsletter.js: mail
// scanners open links, and a GET that confirmed would let them confirm
// addresses nobody clicked for).
//
// POST t=… → puts the address on the list, sends the welcome email and
// shows "You're in".

import {
  configured,
  readToken,
  addConfirmed,
  send,
  welcomeEmail,
  latestDigest,
  htmlPage,
  postBackPage,
  backLink,
} from "./_lib/newsletter.js";

const expired = () =>
  htmlPage(
    "This link has expired",
    `<h1>This link has expired</h1><p>Or it got cut short on the way. Sign up again on the site and use the link in the new email.</p>${backLink}`,
    400
  );

export function GET(request) {
  const t = new URL(request.url).searchParams.get("t") ?? "";
  if (!readToken(t, "confirm")) return expired();
  return postBackPage("/api/confirm", t, "Confirming…", "Yes, sign me up");
}

export async function POST(request) {
  if (!configured()) return htmlPage("Not set up yet", `<h1>Sign-ups aren't set up yet</h1>${backLink}`, 503);
  const form = await request.formData().catch(() => null);
  const email = readToken(form?.get("t"), "confirm");
  if (!email) return expired();

  const origin = new URL(request.url).origin;
  try {
    if (!(await addConfirmed(email)))
      return htmlPage("Already on the list", `<h1>You're already on the list</h1><p>Thanks!</p>${backLink}`);
  } catch (err) {
    console.error("confirm failed", err);
    return htmlPage("Something went wrong", `<h1>Something went wrong</h1><p>Try the link again in a bit.</p>${backLink}`, 502);
  }

  // they're on the list now; a welcome that fails to send isn't worth an error page
  try {
    await send({ to: email, ...welcomeEmail(origin, email, await latestDigest(origin)) });
  } catch (err) {
    console.error("welcome email failed", err);
  }
  return htmlPage(
    "You're in",
    `<img src="/assets/email/duck.png" alt="A duck waddling in to say hi">
<h1>You're in 🦆</h1><p>Thanks for confirming. A welcome email is on its way.</p>${backLink}`
  );
}
