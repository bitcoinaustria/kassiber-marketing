import { readFile, writeFile } from "node:fs/promises";
import { defineHastPlugin, markdownToHtml } from "satteri";
import { isPublished, RELEASES_API, type Release } from "./releases";

const notesOnly = defineHastPlugin({
  name: "release-notes",
  raw(node, ctx) { ctx.removeNode(node); },
  element: {
    filter: ["img", "a"],
    visit(node, ctx) {
      // Keep public source links. Never embed remote media from release text.
      if (node.tagName === "img" || !String(node.properties.href).startsWith("https://github.com/")) {
        ctx.replaceNode(node, { type: "text", value: ctx.textContent(node) });
      }
    },
  },
});

export function renderNotes(body: string | null) {
  const notes = (body ?? "")
    .split(/^### Verify the Linux |^<!-- kassiber-signed-manifest:begin -->/m, 1)[0]
    .replace(/^Changes since .*\bwithdrawn\b.*$/im, "")
    .trim();
  return markdownToHtml(notes, { hastPlugins: [notesOnly] }).html;
}

async function fetchReleases() {
  const releases = [];
  for (let page = 1; ; page++) {
    const response = await fetch(`${RELEASES_API}?per_page=100&page=${page}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`GitHub releases returned ${response.status}`);
    const batch: Release[] = await response.json();
    for (const release of batch.filter(isPublished)) {
      releases.push({ tag: release.tag_name, date: release.published_at, body: release.body });
    }
    if (batch.length < 100) break;
  }
  return releases.sort((a, b) => b.date.localeCompare(a.date));
}

// Cache the source Markdown locally for offline previews. Production builds
// always request fresh data. Visitors never need to contact GitHub.
const cache = ".astro/changelog.json";
type ReleaseList = Awaited<ReturnType<typeof fetchReleases>>;
export async function changelog() {
  const saved = await readFile(cache, "utf8").catch(() => null);
  const previous: { updated: number; releases: ReleaseList } | null = saved && JSON.parse(saved);
  if (import.meta.env.DEV && previous && Date.now() - previous.updated < 300_000) {
    return previous.releases;
  }
  try {
    const releases = await fetchReleases();
    await writeFile(cache, JSON.stringify({ updated: Date.now(), releases })).catch(console.warn);
    return releases;
  } catch (error) {
    console.warn("Could not refresh the changelog", error);
    return previous?.releases ?? [];
  }
}
