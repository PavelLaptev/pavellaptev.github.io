// The site's RSS feed, /rss.xml: the digest's issues, the articles on this
// site and the ones published elsewhere, newest first. Built from the same
// Markdown files the pages read (src/content), so it never needs updating by
// hand. Served by the dev server too.
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { marked } from "marked";
import type { Plugin } from "vite";
import { externalArticles } from "./src/lib/externalArticles.ts";

const SITE = "https://pavellaptev.me";
const TITLE = "Pavel Laptev";
const ABOUT = "Articles and a monthly digest of links from Pavel Laptev, a digital designer in Berlin.";
const LIMIT = 40;

type Item = { title: string; link: string; date: Date; description?: string; html?: string };

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// CDATA can't hold "]]>", so split it across two sections
const cdata = (s: string) => `<![CDATA[${s.replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
// site-relative links and images in the content, made absolute for readers
const absolute = (html: string) => html.replace(/(href|src)="\//g, `$1="${SITE}/`);

function readMarkdown(dir: string) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const raw = fs.readFileSync(path.join(dir, f), "utf8");
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
      const data = ((m && yaml.load(m[1])) ?? {}) as Record<string, any>;
      return { slug: f.replace(/\.md$/, ""), data, body: m ? m[2] : raw };
    });
}

function items(root: string): Item[] {
  const content = path.join(root, "src/content");

  const digest = readMarkdown(path.join(content, "digest")).map(({ slug, data, body }) => {
    const sections = (data.sections ?? []) as { title: string; links: { title: string; url: string; description?: string }[] }[];
    const list = sections
      .map(
        (s) =>
          `<h3>${esc(s.title)}</h3><ul>${s.links
            .map(
              (l) =>
                `<li><a href="${esc(l.url)}">${esc(l.title)}</a>${l.description ? ` — ${esc(l.description)}` : ""}</li>`,
            )
            .join("")}</ul>`,
      )
      .join("");
    const intro = body.trim() ? (marked.parse(body) as string) : "";
    return {
      title: `Digest No. ${data.number}: ${data.title}`,
      link: `${SITE}/#/digest/${slug}`,
      date: new Date(data.date),
      description: data.description,
      html: absolute(intro + list),
    };
  });

  const articles = readMarkdown(path.join(content, "articles")).map(({ slug, data, body }) => ({
    title: data.title ?? slug,
    link: data.url ?? `${SITE}/#/articles/${slug}`,
    date: new Date(data.date),
    description: data.description,
    html: data.url ? undefined : absolute(marked.parse(body) as string),
  }));

  const elsewhere = externalArticles.map((a) => ({ title: a.title, link: a.url, date: new Date(a.date) }));

  return [...digest, ...articles, ...elsewhere]
    .filter((i) => !Number.isNaN(i.date.getTime()))
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, LIMIT);
}

export function rss(root: string): string {
  const list = items(root);
  const entries = list
    .map(
      (i) => `    <item>
      <title>${esc(i.title)}</title>
      <link>${esc(i.link)}</link>
      <guid isPermaLink="true">${esc(i.link)}</guid>
      <pubDate>${i.date.toUTCString()}</pubDate>${i.description ? `\n      <description>${esc(i.description)}</description>` : ""}${i.html ? `\n      <content:encoded>${cdata(i.html)}</content:encoded>` : ""}
    </item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${esc(TITLE)}</title>
    <link>${SITE}/</link>
    <description>${esc(ABOUT)}</description>
    <language>en</language>
    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml"/>${list[0] ? `\n    <lastBuildDate>${list[0].date.toUTCString()}</lastBuildDate>` : ""}
${entries}
  </channel>
</rss>
`;
}

// Writes rss.xml into the build, and serves it while developing
export function rssPlugin(): Plugin {
  let root = process.cwd();
  return {
    name: "rss",
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use("/rss.xml", (_req, res) => {
        res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
        res.end(rss(root));
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "rss.xml", source: rss(root) });
    },
  };
}
