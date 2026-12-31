import { getCollection } from "astro:content";
import type { APIRoute } from "astro";
import { guideUrl } from "../lib/docs";

export const GET: APIRoute = async ({ site }) => {
  const paths = [
    "/", "/download", "/screens", "/support", "/contribute", "/changelog", "/proof", "/verify/", "/legal", "/privacy-policy",
    "/terms-of-service", "/security-policy", "/imprint", "/docs/",
    ...(await getCollection("docs")).map(guideUrl).sort(),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map(path => `  <url><loc>${new URL(path, site)}</loc></url>`).join("\n")}
</urlset>\n`, { headers: { "Content-Type": "application/xml" } });
};
