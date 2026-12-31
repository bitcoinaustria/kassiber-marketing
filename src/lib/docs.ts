import type { CollectionEntry } from "astro:content";

export const sections = ["Getting started", "Transactions & reports", "Privacy & tools"] as const;
export type Guide = CollectionEntry<"docs">;

export function groupGuides(guides: Guide[]) {
  return sections.map(section => ({
    section,
    guides: guides.filter(g => g.data.section === section)
      .sort((a, b) => a.data.order - b.data.order || a.id.localeCompare(b.id)),
  }));
}

export const guideUrl = (guide: Guide) => `/docs/${guide.id}/`;
