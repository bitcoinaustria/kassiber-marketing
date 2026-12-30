// Bundle the same built UI and Rust module into a downloadable local file.
// Refuse to ship a broken download if Vite changes the generated asset layout.
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

const route = "verify/kassiber-verify.html";

async function bundle({dir}) {
  const page = await readFile(new URL("verify/index.html", dir), "utf8");
  // Vite may name shared chunks after a different page. Follow the generated
  // tags in document order and identify the verifier by its offline entry.
  const assets = pattern => Promise.all(Array.from(page.matchAll(pattern),
    ([, path]) => readFile(new URL(path, dir), "utf8")));
  const scripts = await assets(/<script\b[^>]*\ssrc="\/(_astro\/[\w.-]+\.js)"/g);
  const verifiers = scripts.filter(source => source.includes("offline-wasm"));
  assert.equal(verifiers.length, 1, "Expected exactly one offline verifier module");
  const [script] = verifiers;
  const styles = await assets(/<link\b(?=[^>]*\srel="stylesheet")[^>]*\shref="\/(_astro\/[\w.-]+\.css)"/g);
  assert(styles.length && styles.some(style => style.includes(".verify")), "Missing verifier styles");
  const css = styles.join("\n").replace(/@font-face\{[^}]+\}/g, "");
  const wasmPath = script.match(/\/(_astro\/kassiber-proof\.[\w-]+\.wasm)/)?.[1];
  assert(wasmPath, "Missing verifier Wasm");
  const wasm = gzipSync(await readFile(new URL(wasmPath, dir)), {level: 9}).toString("base64");
  assert(!script.includes("</script>"));
  const article = page.match(/<article\b.*?<\/article>/s)[0]
    .replace(/<a [^>]*href="\/proof"[^>]*>.*?<\/a>/s, "")
    .replace(/<a id="download"[^>]*>.*?<\/a>/s, "")
    .replace(/<div class="offline"[^>]*>/, '$&<span id="local-copy">Network connections are blocked</span>');
  assert(article.includes('id="local-copy"'));
  const sample = article.match(/href="\/(_astro\/example\.[\w-]+\.pdf)"/);
  assert(sample, "Missing example");
  const example = await readFile(new URL(sample[1], dir), "base64");
  const body = article.replace(sample[0], `href="data:application/pdf;base64,${example}"`);
  assert(!body.includes("src=") && !body.includes(route));
  assert(!body.includes('href="/'), "Local verifier links must work outside the site");
  await writeFile(new URL(route, dir), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Verify offline · Kassiber</title><style>${css}</style></head>
<body>${body}<script type="application/octet-stream" id="offline-wasm">${wasm}</script><script type="module">${script}</script></body></html>`);
}

/** What the page may do on the web: load its own parts and nothing else. The
 * small scripts of the layout are named by their hash. */
async function policy({dir}) {
  const page = await readFile(new URL("verify/index.html", dir), "utf8");
  const inline = [...page.matchAll(/<script\b(?![^>]*\ssrc=)[^>]*>(.*?)<\/script>/gs)].map(([, code]) =>
    `'sha256-${createHash("sha256").update(code).digest("base64")}'`);
  const rules = [
    "default-src 'none'", `script-src 'self' 'wasm-unsafe-eval' ${inline.join(" ")}`.trim(),
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self' data:",
    "worker-src blob: data:", "connect-src 'self'",
    "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ];
  await writeFile(new URL("_headers", dir),
    `/verify/*\n  Content-Security-Policy: ${rules.join("; ")}\n  Permissions-Policy: camera=()\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n`);
}

export default {
  name: "offline-verify",
  hooks: {
    "astro:build:done": async options => { await bundle(options); await policy(options); },
    "astro:server:setup": ({server}) => {
      // Dev mode serves the last production bundle. Never inline HMR clients.
      server.middlewares.use("/" + route, async (_req, res) => {
        try {
          const content = await readFile(new URL("../dist/" + route, import.meta.url));
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Content-Disposition", "attachment; filename=kassiber-verify.html");
          res.end(content);
        } catch {
          res.statusCode = 404;
          res.end("Run pnpm build to create the offline copy.");
        }
      });
    },
  },
};
