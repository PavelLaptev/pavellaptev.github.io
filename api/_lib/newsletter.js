// Shared by api/subscribe.js, api/confirm.js and api/unsubscribe.js. (Files under api/_lib aren't
// functions of their own: Vercel skips paths that start with an underscore.)
//
// Everything goes through Resend (https://resend.com):
//   - the list is its contacts; newsletters go out as Resend broadcasts,
//     which add their own unsubscribe links
//   - the two emails around signing up are written here and sent through
//     its API: the confirmation ("one click and you're in") and the welcome
//   - links in them carry a signed token, so there's nothing to store
//     between steps
// Nothing outside this file knows it's Resend: to move the list elsewhere,
// change lookup(), addConfirmed(), unsubscribe() and send().
//
// Environment variables (Vercel → Settings → Environment Variables):
//   RESEND_API_KEY      the list and sending
//   SUBSCRIBE_SECRET    signs confirmation links (any long random string)
//   MAIL_FROM           e.g. "Pavel Laptev <hi@pavellaptev.me>", on a domain
//                       verified in Resend
//   MAIL_REPLY_TO       optional: where replies go
//   RESEND_SEGMENT_ID   optional: a segment new subscribers join

import { createHmac, timingSafeEqual } from "node:crypto";

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// The public site: emails load the duck from it and read its RSS feed. Links
// that run our functions (confirm, unsubscribe) go to wherever this code runs
// instead, since a preview deployment sits behind Vercel's login and mail
// apps can't fetch from it.
export const SITE = "https://pavellaptev.me";
const LINK_DAYS = 7; // how long a confirmation link works

export const configured = () =>
  ["RESEND_API_KEY", "SUBSCRIBE_SECRET", "MAIL_FROM"].every((k) => process.env[k]);

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// ---------------------------------------------------------------------------
// signed links: base64url("purpose|email|expiry") + "." + HMAC of that.
// The purpose keeps a confirmation link from working as an unsubscribe link
// and back; unsubscribe links never expire (expiry 0).
// ---------------------------------------------------------------------------
const b64 = (s) => Buffer.from(s).toString("base64url");
const sign = (data) => createHmac("sha256", process.env.SUBSCRIBE_SECRET).update(data).digest("base64url");

/** purpose: "confirm" (works for LINK_DAYS) or "unsubscribe" (works for good) */
export function makeToken(email, purpose = "confirm", now = Date.now()) {
  const exp = purpose === "confirm" ? now + LINK_DAYS * 864e5 : 0;
  const data = b64(`${purpose}|${email}|${exp}`);
  return `${data}.${sign(data)}`;
}

/** The email the token was made for, or null if it's forged, expired or for something else. */
export function readToken(token, purpose = "confirm", now = Date.now()) {
  const [data, sig] = String(token ?? "").split(".");
  if (!data || !sig) return null;
  const want = Buffer.from(sign(data));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const [kind, email, exp] = Buffer.from(data, "base64url").toString().split("|");
  if (kind !== purpose || !EMAIL.test(email ?? "")) return null;
  if (Number(exp) !== 0 && !(Number(exp) > now)) return null;
  return email;
}

// ---------------------------------------------------------------------------
// the list: Resend contacts (https://resend.com/docs/api-reference/contacts)
// ---------------------------------------------------------------------------
function resend(path, init = {}) {
  return fetch(`https://api.resend.com${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", ...init.headers },
  });
}
const contact = (email) => `/contacts/${encodeURIComponent(email)}`;

/** "new" | "active" | "returning" (unsubscribed earlier) */
export async function lookup(email) {
  const res = await resend(contact(email));
  if (res.status === 404) return "new";
  if (!res.ok) throw new Error(`Resend contact lookup ${res.status}: ${await res.text()}`);
  const { unsubscribed } = await res.json();
  return unsubscribed ? "returning" : "active";
}

/** Puts a confirmed address on the list. Returns false if it was already on it. */
export async function addConfirmed(email) {
  const state = await lookup(email);
  if (state === "active") return false;
  const segment = process.env.RESEND_SEGMENT_ID;
  const res =
    state === "new"
      ? await resend("/contacts", {
          method: "POST",
          body: JSON.stringify({ email, unsubscribed: false, ...(segment ? { segments: [{ id: segment }] } : {}) }),
        })
      : await resend(contact(email), { method: "PATCH", body: JSON.stringify({ unsubscribed: false }) });
  if (!res.ok) throw new Error(`Resend contact add ${res.status}: ${await res.text()}`);
  return true;
}

/** Takes an address off the list. Returns false if it wasn't on it. */
export async function unsubscribe(email) {
  if ((await lookup(email)) !== "active") return false;
  const res = await resend(contact(email), { method: "PATCH", body: JSON.stringify({ unsubscribed: true }) });
  if (!res.ok) throw new Error(`Resend unsubscribe ${res.status}: ${await res.text()}`);
  return true;
}

// ---------------------------------------------------------------------------
// the two emails, sent one at a time through the API
// ---------------------------------------------------------------------------
export async function send({ to, subject, html, text, headers }) {
  const res = await resend("/emails", {
    method: "POST",
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [to],
      subject,
      html,
      text,
      ...(process.env.MAIL_REPLY_TO ? { reply_to: process.env.MAIL_REPLY_TO } : {}),
      ...(headers ? { headers } : {}),
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Plain, mail-client-safe HTML: one centred column, inline styles only.
const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif`;
const P = `margin:0 0 16px;font:15px/1.6 ${FONT};color:#222`;
function layout(inner, foot) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#ffffff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:32px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px"><tr><td align="left">
${inner}
<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #eeeeee;font:12px/1.5 ${FONT};color:#999">${foot}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;
}

export function confirmationEmail(link) {
  const html = layout(
    `<p style="${P}">Hi! Pavel here.</p>
<p style="${P}">Someone (hopefully you) asked to get my new articles and the monthly digest by email. Click below so I know it's really you.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr><td style="background:#111;border-radius:6px">
<a href="${esc(link)}" style="display:inline-block;padding:12px 20px;font:600 15px/1 ${FONT};color:#ffffff;text-decoration:none">Yes, sign me up</a>
</td></tr></table>
<p style="${P}">Not you? Just ignore this. Nothing happens unless you click.</p>`,
    `This link works for ${LINK_DAYS} days.`
  );
  const text = `Hi! Pavel here.

Someone (hopefully you) asked to get my new articles and the monthly digest by email. Click below so I know it's really you.

Yes, sign me up: ${link}

Not you? Just ignore this. Nothing happens unless you click.`;
  return { subject: "One click and you're in", html, text };
}

/** `api`: the origin our functions run on; `latest`: { label, url } of the newest digest issue, or null */
export function welcomeEmail(api, email, latest) {
  const unsub = `${api}/api/unsubscribe?t=${makeToken(email, "unsubscribe")}`;
  const li = `margin:0 0 8px;font:15px/1.6 ${FONT};color:#222`;
  const latestHtml = latest
    ? `<p style="${P}">While you wait for the next issue, here's the latest one: <a href="${esc(latest.url)}" style="color:#222">${esc(latest.label)}</a>.</p>`
    : "";
  const html = layout(
    `<img src="${SITE}/assets/email/duck.png" width="240" alt="A duck waddling in to say hi" style="display:block;width:240px;max-width:100%;height:auto;margin:0 0 24px;border:0">
<p style="${P}">Thanks for subscribing! Here's what you'll get:</p>
<ul style="margin:0 0 16px;padding-left:20px">
<li style="${li}"><strong>The digest, once a month:</strong> a handful of links I thought were worth keeping, like design engineering, tools, CSS tricks and odd corners of the web.</li>
<li style="${li}"><strong>New articles, when I write them:</strong> on CSS, colour, design tools and building things. Not often, I promise.</li>
</ul>
<p style="${P}">That's all: no ads, and every email has a one-click unsubscribe at the bottom.</p>
${latestHtml}
<p style="${P}">And if you ever want to say hi, just reply. It comes straight to me.</p>
<p style="${P}">Pavel</p>`,
    `You're getting this because you signed up at <a href="${SITE}" style="color:#999">pavellaptev.me</a>. <a href="${esc(unsub)}" style="color:#999">Unsubscribe</a>`
  );
  const text = `Thanks for subscribing! Here's what you'll get:

- The digest, once a month: a handful of links I thought were worth keeping, like design engineering, tools, CSS tricks and odd corners of the web.
- New articles, when I write them: on CSS, colour, design tools and building things. Not often, I promise.

That's all: no ads, and every email has a one-click unsubscribe at the bottom.
${latest ? `\nWhile you wait for the next issue, here's the latest one: ${latest.label} (${latest.url})\n` : ""}
And if you ever want to say hi, just reply. It comes straight to me.

Pavel

--
Unsubscribe: ${unsub}`;
  return {
    subject: "You're in 🦆",
    html,
    text,
    // the mail app's own "Unsubscribe" button, one click (RFC 8058)
    headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

/** The newest digest issue, read from the site's RSS feed. */
export async function latestDigest() {
  try {
    const xml = await (await fetch(`${SITE}/rss.xml`)).text();
    for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
      const link = item.match(/<link>([^<]+)<\/link>/)?.[1];
      const no = item.match(/<title>(Digest No\. \d+)/)?.[1];
      if (link && no && link.includes("/digest/")) return { label: no.replace("No. ", "No. "), url: link };
    }
  } catch {}
  return null;
}

// ---------------------------------------------------------------------------
// the small pages the links open
// ---------------------------------------------------------------------------
export const backLink = `<p><a href="${SITE}">Back to pavellaptev.me</a></p>`;

export function htmlPage(title, body, status = 200) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fff;color:#222;
    font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
  main{max-width:360px;padding:32px 24px}
  img{display:block;width:180px;height:auto;margin:0 0 20px}
  h1{font-size:15px;margin:0 0 4px} p{margin:0 0 16px;color:#666}
  a{color:#222} button{font:inherit;padding:10px 16px;border:0;border-radius:6px;background:#111;color:#fff;cursor:pointer}
</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/**
 * The page a GET on a signed link shows: it posts the token straight back
 * (a form, submitted by script on load, with a button for when script is
 * off). Mail scanners open links to check them; only the POST acts.
 */
export function postBackPage(action, token, heading, button) {
  return htmlPage(
    heading,
    `<form method="post" action="${esc(action)}"><input type="hidden" name="t" value="${esc(token)}">
<h1>${esc(heading)}</h1><noscript><p>One more click:</p><button>${esc(button)}</button></noscript></form>
<script>document.forms[0].submit()</script>`
  );
}
