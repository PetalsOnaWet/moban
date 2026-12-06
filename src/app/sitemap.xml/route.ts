import { siteConfig } from "@/config/site";
import gamesData from "@/config/games-data.json";

import seoState from "../../../seo-state.json";
export async function GET() {
  const staticPages = ["", "/features", "/wiki", "/faq"];
  const dynamicPages = gamesData.map(game => `/${game.slug}`);
  const allPages = [...staticPages, ...dynamicPages];

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${allPages
    .map((page) => {
      const url = page === "" ? `${siteConfig.url}/` : `${siteConfig.url}${page}`;
      return `
  <url>
    <loc>${url}</loc>
    <lastmod>${new Date().toISOString()}</lastmod>
    <changefreq>daily</changefreq>
    <priority>${page === "" ? "1.0" : "0.8"}</priority>
  </url>`;
    })
    .join("")}
</urlset>`;

  return new Response(applyLastmod(sitemap), {
    headers: {
      "Content-Type": "application/xml",
    },
  });
}

// <lastmod> = date the page's visible text last changed, recorded by scripts/seo-sync.mjs after each deploy.
function applyLastmod(xml: string): string {
  const state = seoState as Record<string, { date: string }>;
  return xml.replace(/<loc>\s*([^<\s]+)\s*<\/loc>(\s*)<lastmod>[^<]*<\/lastmod>/g, (m, loc, ws) =>
    state[loc] ? `<loc>${loc}</loc>${ws}<lastmod>${state[loc].date}</lastmod>` : m
  );
}
