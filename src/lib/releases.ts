const REPO = "bitcoinaustria/kassiber";
export const RELEASES_URL = `https://github.com/${REPO}/releases`;
export const RELEASES_API = `https://api.github.com/repos/${REPO}/releases`;

interface ReleaseInfo {
  tag_name: string;
  published_at: string;
  name: string | null;
  draft: boolean;
}

// Include published alphas. The desktop updater skips titles marked [hold].
export function isPublished(release: ReleaseInfo) {
  return !release.draft && !!release.published_at
    && /^v[1-9]\d*\.\d+\.\d+(?:-[\w.-]+)?$/.test(release.tag_name)
    && !/\[hold\]|\bwithdrawn\b/i.test(release.name ?? "");
}

export interface Release extends ReleaseInfo {
  body: string | null;
  assets: { name: string; browser_download_url: string; size: number }[];
}

export async function fetchLatestRelease(): Promise<Release> {
  const response = await fetch(`${RELEASES_API}?per_page=20`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`GitHub releases request failed: ${response.status}`);

  const releases: Release[] = await response.json();
  const [release] = releases.filter(isPublished).sort((a, b) => b.published_at.localeCompare(a.published_at));
  if (!release) throw new Error("No published Kassiber release found");
  return release;
}
