// The list of articles, shared by the home page and the 2026 redesign.
// Articles on other sites are listed in ./externalArticles.ts; ones on this
// site are Markdown files in src/content/articles.
import { getArticles } from "./contentUtils";
import { externalArticles } from "./externalArticles";

export { externalArticles };
export type { ExternalArticle } from "./externalArticles";

export type ListedArticle = {
  title: string;
  date: string;
  url?: string;
  slug?: string;
  external: boolean;
};

// Local and external articles together, newest first
export function getAllArticles(): ListedArticle[] {
  return [
    ...getArticles().map((a) => ({
      title: a.title,
      date: a.date,
      slug: a.slug,
      external: false as const,
      url: a.url
    })),
    ...externalArticles
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}
