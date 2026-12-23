// Bundle the same built UI and Rust module into a downloadable local file.
// Refuse to ship a broken download if Vite changes the generated asset layout.
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const route = "verify/kassiber-verify.html";

async function bundle({dir}) {
  const page = await readFile(new URL("verify/index.html", dir), "utf8");
  const asset = async pattern => {
    const path = page.match(pattern)?.[1];
    assert(path, "Missing verifier asset " + pattern);
    return readFile(new URL(path, dir), "utf8");
  };
  const script = await asset(/src="\/(_astro\/verify\.[^"]+\.js)"/);
  const css = (await Promise.all([
    asset(/href="\/(_astro\/Layout\.[^"]+\.css)"/),
    asset(/href="\/(_astro\/verify\.[^"]+\.css)"/),
  ])).join("\n").replace(/@font-face\{[^}]+\}/g, "");
  const wasmPath = script.match(/\/(_astro\/kassiber_verify_bg\.[\w-]+\.wasm)/)?.[1];
  assert(wasmPath, "Missing verifier Wasm");
  const wasm = await readFile(new URL(wasmPath, dir), "base64");
  assert(!script.includes("</script>") && script.includes("offline-wasm"));
  const article = page.match(/<article\b.*?<\/article>/s)[0]
    .replace(/<a class="offline"[^>]*>.*?<\/a>/s, "")
    .replace("Checks run on your device. Download a copy to use offline.", "This offline copy runs on your device.")
    .replace("The host can see the page visit.", "This offline copy runs directly from a local file.")
    .replace("Once this page is loaded, you can disconnect. For later use, download the offline copy and open it in your browser.", "This copy works offline.");
  assert(!article.includes("src=") && !article.includes(route));
  await writeFile(new URL(route, dir), `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; form-action 'none'">
<title>Verify offline · Kassiber</title><style>${css}</style></head>
<body>${article}<script type="application/octet-stream" id="offline-wasm">${wasm}</script><script type="module">${script}</script></body></html>`);
}

export default {
  name: "offline-verify",
  hooks: {
    "astro:build:done": bundle,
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
