// Run from the site root after `astro build`. Drives the built page in a real
// Chromium with files from disk. CHROMIUM names the browser if it has another
// name. VERIFY_REPORTS may list more files, separated by colons: a PDF, or an
// export with its original .verify-qr.png beside it.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";

// The menus explain proofs, the footer keeps the direct check available.
// Only the verifier itself may load the proof engine.
const pages = readdirSync("dist", { recursive: true }).filter(path => path.endsWith(".html") && path !== "verify/kassiber-verify.html");
assert(pages.includes("proof/index.html") && pages.includes("verify/index.html"));
for (const path of pages) {
  const html = readFileSync("dist/" + path, "utf8");
  const header = html.match(/<header class="nav".*?<\/header>/s)?.[0] ?? "";
  if (path === "proof/index.html") {
    assert.match(header, /<nav [^>]*class="nav-pill".*?href="\/verify\/".*?<\/nav>/s, path);
  } else {
    assert.match(header, /<nav [^>]*class="nav-pill".*?href="\/proof".*?<\/nav>/s, path);
    assert.match(header, /id="nav-menu".*?href="\/proof"/s, path);
    assert(!header.includes('href="/verify/"'), path);
  }
  assert.match(html, /<footer\b.*?href="\/verify\/".*?<\/footer>/s, path);
  const code = html + [...html.matchAll(/\/_astro\/([^"' )]+\.js)/g)].map(([, name]) => readFileSync("dist/_astro/" + name, "utf8")).join("");
  assert.equal(/kassiber-proof\.[\w-]+\.wasm/.test(code), path === "verify/index.html", path);
}
assert(!/<(script|img|iframe|video|source)\b[^>]*\ssrc="(https?:)?\/\//.test(readFileSync("dist/verify/index.html", "utf8")), "third-party resource");

const folder = mkdtempSync(join(tmpdir(), "verify-"));
const save = (name, bytes) => { writeFileSync(join(folder, name), bytes); return join(folder, name); };
const types = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", wasm: "application/wasm", webp: "image/webp", pdf: "application/pdf" };
const headers = Object.fromEntries(readFileSync("dist/_headers", "utf8").split("\n").slice(1).filter(Boolean)
  .map(line => line.trim().split(/: (.*)/s).slice(0, 2)));
assert.equal(headers["Permissions-Policy"], "camera=()");
assert.match(headers["Content-Security-Policy"], /^default-src 'none';/);
const requests = [];
const server = createServer((request, response) => {
  requests.push(request.url);
  const path = request.url === "/proof" ? "dist/proof/index.html" : "dist" + request.url.replace(/\/$/, "/index.html");
  if (!existsSync(path)) return response.writeHead(404).end();
  // The host sends these with every part of the page.
  const policy = request.url.startsWith("/verify/") ? headers : {};
  response.writeHead(200, { ...policy, "Content-Type": types[path.split(".").pop()] ?? "application/octet-stream" }).end(readFileSync(path));
});
await new Promise(done => server.listen(0, "127.0.0.1", done));
const site = `http://127.0.0.1:${server.address().port}`;

const browser = spawn(process.env.CHROMIUM ?? "chromium", ["--headless=new", "--remote-debugging-port=0", "--no-first-run",
  `--user-data-dir=${join(folder, "profile")}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const address = await new Promise((done, failed) => {
  let text = "";
  browser.stderr.on("data", part => {
    text += part;
    const found = /ws:\/\/[^\s]+/.exec(text);
    if (found) done(found[0]);
  });
  browser.on("error", failed);
});
const socket = new WebSocket(address);
await new Promise(done => { socket.onopen = done; });
const answers = new Map();
let count = 0, session;
socket.onmessage = ({ data }) => {
  const { id, result, error } = JSON.parse(data);
  const answer = answers.get(id);
  if (answer) error ? answer.failed(Error(error.message)) : answer.done(result);
};
const send = (method, params = {}) => new Promise((done, failed) => {
  answers.set(++count, { done, failed });
  socket.send(JSON.stringify({ id: count, method, params, sessionId: session }));
});
const { targetId } = await send("Target.createTarget", { url: "about:blank" });
({ sessionId: session } = await send("Target.attachToTarget", { targetId, flatten: true }));
await send("DOM.enable");

const page = async expression => {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  assert(!exceptionDetails, exceptionDetails?.exception?.description);
  return result.value;
};
const until = async (test, what) => {
  for (let i = 0; i < 400; i++) {
    if (await page(test).catch(() => false)) return;
    await wait(50);
  }
  throw Error(`${what}: ${await page("document.getElementById('tool')?.innerText")}`);
};
const go = async url => {
  await send("Page.navigate", { url: "about:blank" });
  await send("Page.navigate", { url });
  await until("document.getElementById('choose')?.disabled === false", "start");
};
const shown = state => until(`document.getElementById('tool').dataset.state === '${state}'`, state);
const pick = async (...files) => {
  const { root } = await send("DOM.getDocument");
  const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: "#file" });
  await send("DOM.setFileInputFiles", { nodeId, files });
};
const answer = async () => {
  await shown("done");
  return page("({good: document.getElementById('result').dataset.ok, title: document.getElementById('verdict').textContent, text: document.getElementById('result').innerText})");
};
const check = async (...files) => { await pick(...files); return answer(); };
const shot = async name => {
  if (!process.env.VERIFY_SHOTS) return;
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(process.env.VERIFY_SHOTS, name + ".png"), Buffer.from(data, "base64"));
};

try {
  for (const width of [1280, 390]) {
    const reduced = width === 390;
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }],
    });
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
    await send("Page.navigate", { url: "about:blank" });
    await send("Page.navigate", { url: site + "/proof/" });
    await until(`document.readyState === 'complete' && !!document.querySelector('main a[href="/verify/#sample-report"]')`, "proof page");
    await page("document.fonts.ready.then(() => true)");
    assert(await page("document.documentElement.scrollWidth <= document.documentElement.clientWidth"));
    const main = "document.querySelector('main')";
    assert.equal(await page(`${main}.querySelectorAll('input[type=radio], [role=tab]').length`), 0);
    assert.equal(await page(`${main}.querySelector('a.offline').pathname`), "/verify/kassiber-verify.html");
    assert(await page(`Array.from(document.querySelectorAll(".page-proof .footer-sky .dither.is-fallback")).every(el =>
      getComputedStyle(el).backgroundImage.match(/radial-gradient/g)?.length === 2)`), "static sunrise");
    const sky = "document.querySelector('.proof-sky')";
    const sample = await page(`${main}.querySelector('a[download$=".pdf"]').pathname`);
    assert.deepEqual(readFileSync("dist" + sample), readFileSync("src/lib/kassiber-verify/example.pdf"));
    const fits = () => page(`Array.from(${main}.querySelectorAll("h1, h2, p, a, button, li div, strong, summary, table"))
      .every(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= document.documentElement.clientWidth && el.scrollWidth <= el.clientWidth + 1;
      })`);
    const click = selector => page(`document.querySelector('${selector}').click()`);
    const read = selector => page(`document.querySelector('${selector}').innerText`);
    const center = selector => page(`document.querySelector('${selector}').scrollIntoView({block:'center', behavior:'instant'})`);
    const drawn = selector => until(`(() => {
      const canvas = document.querySelector('${selector}');
      return canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height)
        .data.some((value, i) => i % 4 === 3 && value > 0);
    })()`, selector);
    await drawn(".proof-sky canvas");
    assert(await fits(), "proof content fits " + width);
    assert.match(await read(".proof-sky .lead"), /Privacy is a human right/);
    assert.deepEqual(await page('[...document.querySelectorAll(".entries b")].map(el => el.innerText)'), ["−€500", "+€2,400", "+€850", "+€1,250"]);
    assert.match(await read(".before"), /four fictional bitcoin sales.*total gain/);
    const distance = await page(`${sky}.offsetHeight - ${sky}.firstElementChild.offsetHeight`);
    assert.equal(distance > 0, !reduced, "scroll animation respects reduced motion");
    assert.match(await read(".proof-sky .status"), /experimental and unaudited/);
    await shot("wallet-" + width);
    for (const view of ["proof", "wallet"]) {
      await click(".proof-sky button");
      await until(`${sky}.dataset.view === "${view}" &&
        ${sky}.innerText.includes("${view === "proof" ? "2025 realized gain" : "12 Feb 2025"}")`, view);
      await until(`Math.abs(scrollY - ${view === "wallet" ? 0 : distance}) < 2`, "scroll settled");
      assert(await page(`Math.abs(${sky}.firstElementChild.getBoundingClientRect().top) < 2`), "comparison stays in view");
      const content = await read(".proof-sky");
      assert(await fits(), view + " content fits " + width);
      if (view === "proof") {
        assert.match(content, /2025 realized gain/);
        assert.match(content, /verify how the €4,000 gain was calculated without trusting the sender’s computer/);
        assert.match(content, /€4,000/);
        assert.match(content, /€14,000 in proceeds/);
        assert.match(content, /€10,000 cost basis/);
        assert.doesNotMatch(content, /12 Feb|8 May|19 Jul|3 Oct|Sold for/);
        assert(await page('document.querySelector(".proof-sky a").getClientRects().length > 0'));
        await shot("totals-" + width);
      } else {
        assert.match(content, /12 Feb 2025/);
        assert.doesNotMatch(content, /2025 realized gain/);
      }
    }
    await center(".journey");
    await drawn(".journey canvas");
    await shot("journey-" + width);
    assert.match(await read("#journey"), /privacy protects others/);
    const steps = await page(`[...document.querySelectorAll(".journey ol li")].map(step => step.innerText)`);
    assert.equal(steps.length, 3);
    assert.match(steps[0], /records you supply.*sales stay out of the proof/);
    assert.match(steps[1], /zero-knowledge proof.*signed with Kassiber’s release key/);
    assert.match(steps[2], /Compare the verified totals.*page 1.*all four sales on page 2/);
    const answers = [
      /Program approved by Kassiber[\s\S]*Calculation verified[\s\S]*€4,000 on page 1[\s\S]*oldest purchases first \(FIFO\).*€2,500/,
      /modified their copy[\s\S]*proof belongs to this PDF[\s\S]*original approval no longer applies/,
      /doesn’t file reports[\s\S]*page 2[\s\S]*Nothing is uploaded/,
      /Bitcoin deposit[\s\S]*transaction ID[\s\S]*blockchain/,
    ];
    for (const [index, fact] of answers.entries()) {
      const detail = `${main}.querySelectorAll('.journey details')[${index}]`;
      assert.equal(await page(`${detail}.open`), false);
      await page(`${detail}.querySelector('summary').click()`);
      assert.match(await page(`${detail}.innerText`), fact);
      await page("document.fonts.ready.then(() => true)");
      assert(await fits(), "expanded answer " + index + " fits " + width);
      await page(`${detail}.querySelector('summary').click()`);
    }
    await center(".standard");
    assert.equal(await page('document.querySelector("#standard #vision").tagName'), "H2");
    assert.equal(await page('document.querySelectorAll(".standard a").length'), 1);
    assert.match(await read("#vision"), /financial privacy is the default/);
    const invitation = await read(".standard");
    assert.match(invitation, /your choice.*keep the rest private/);
    assert.match(invitation, /others’ work.*open standard/);
    assert.doesNotMatch(invitation, /voluntary|unaudited|fictional data/);
    assert.match(await page('document.querySelector(".standard .btn").href'), /^mailto:office@bitcoin-austria\.at\?subject=/);
    await page("document.querySelector('.footer-maker img').decode()");
    await shot("closing-" + width);

    await send("Page.navigate", { url: site + "/" });
    await until(`document.readyState === 'complete' && !!document.querySelector('#source-of-funds #kassiber-proof')`, "homepage proof note");
    await page("document.fonts.ready.then(() => true)");
    await center("#kassiber-proof");
    assert.match(await read("#proof-title"), /What if the proof were enough\?/);
    assert.equal(await page('document.querySelector("#kassiber-proof canvas")'), null);
    assert.deepEqual(await page('[...document.querySelectorAll("#kassiber-proof a")].map(a => a.getAttribute("href"))'), ["/proof", "/proof#standard"]);
    assert(await page('document.querySelector("#kassiber-proof").scrollWidth <= document.documentElement.clientWidth'));
    if (process.env.VERIFY_SHOTS) await wait(450);
    await shot("home-proof-" + width);
    await click("#kassiber-proof .invite");
    await until('location.hash === "#standard" && !!document.querySelector("#standard .btn")', "collaboration invitation");
    await until(`(() => {
      const top = document.getElementById("standard").getBoundingClientRect().top;
      return top >= document.querySelector(".nav").getBoundingClientRect().bottom && top < innerHeight / 3;
    })()`, "standard in view");
    await shot("invitation-" + width);
    if (!reduced) {
      await page("window.scrollTo({top:0,behavior:'instant'})");
      await until(`${sky}.dataset.view === "wallet"`, "sales before opening sample");
      await click(".proof-sky button");
      await until(`${sky}.dataset.view === "proof"`, "sample totals");
      await click(".proof-sky a");
      const sampleResult = await answer();
      assert.equal(sampleResult.title, "Sample report proof verified");
      assert.match(sampleResult.text, /Download sample PDF/);
      assert.match(sampleResult.text, /Program approved by Kassiber[\s\S]*Calculation verified/);
      assert.match(sampleResult.text, /2025\s+14,000\.00\s+10,000\.00\s+4,000\.00/);
    }
  }
  await send("Emulation.setEmulatedMedia", { features: [] });
  console.log("Passed /proof/");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1250, deviceScaleFactor: 1, mobile: false });
  const example = resolve("src/lib/kassiber-verify/example.pdf");
  const bytes = readFileSync(example);
  const code = bytes.toString("latin1").match(/%KassiberPDF1 (KPDF1\.[^\n]+)/)[1];
  const at = bytes.indexOf("%KassiberProof1");
  const proof = Buffer.from(bytes.toString("latin1").match(/%KassiberProof1\n((?:%[A-Za-z0-9+/=]+\n)+)/)[1].replace(/[%\n]/g, ""), "base64");
  assert(proof.toString("latin1").startsWith("KASSIBER PROOF 1\n"));
  const edited = place => { const copy = Buffer.from(bytes); copy[place] ^= 1; return copy; };

  let mode = "online-";
  for (const start of [site + "/verify/", pathToFileURL(resolve("dist/verify/kassiber-verify.html")).href]) {
    await go(start);
    await wait(process.env.VERIFY_SHOTS ? 600 : 0);
    await shot(mode + "start");
    assert.deepEqual(await page("Array.from(document.querySelectorAll('.tool button')).filter(b => b.getClientRects().length).map(b => b.id)"), ["choose", "example"]);
    assert.equal(await page("document.getElementById('prompt').innerText"), "Drop your report here");
    const choose = await page("document.getElementById('choose').getBoundingClientRect().toJSON()");
    const sampleButton = await page("document.getElementById('example').getBoundingClientRect().toJSON()");
    assert(sampleButton.left > choose.right && sampleButton.top === choose.top);
    assert.equal(await page("document.querySelector('#scan, video') !== null"), false);
    const appFAQ = "document.getElementById('app-steps').closest('details')";
    assert.equal(await page(appFAQ + ".open"), false);
    await page(appFAQ + ".querySelector('summary').click()");
    assert.match(await page("document.getElementById('app-steps').innerText"), /Reports → Verify report.*File → Verify Report…/);
    await shot(mode + "app");
    await page(appFAQ + ".querySelector('summary').click()");
    assert.equal(await page(appFAQ + ".open"), false);
    if (mode === "online-") {
      assert.equal(await page("document.querySelector('.offline #download').download"), "kassiber-verify.html");
      assert.equal(await page("document.querySelectorAll('a[download=\"kassiber-verify.html\"]').length"), 1);
      const download = await page("document.getElementById('download').getBoundingClientRect().toJSON()");
      assert(download.top > choose.bottom);
    } else {
      assert.equal(await page("document.getElementById('download')"), null);
      assert.match(await page("document.getElementById('local-copy').innerText"), /Network connections are blocked/);
    }
    const before = requests.length;
    await pick(example);
    await shown("busy");
    await shot(mode + "busy");
    let seen = await answer();
    assert.equal(seen.good, "true");
    assert.match(seen.text, /Program approved by Kassiber/);
    assert.match(seen.text, /2025\s+14,000\.00\s+10,000\.00\s+4,000\.00/, "EUR sample linked from /proof");
    assert.equal(seen.title, "Zero-knowledge proof verified");
    assert.doesNotMatch(seen.text, /Download sample PDF/);
    assert.match(seen.text, /Compare these figures with the report/);
    assert.equal(await page("document.activeElement.id"), "verdict");
    assert.deepEqual(await page("Array.from(document.querySelectorAll('.tool button, .offline a')).filter(b => b.getClientRects().length).map(b => b.innerText)"), ["Check another report"]);
    await shot(mode + "proven");
    await page("document.getElementById('clear').click()");
    await shown("start");
    assert.equal(await page("document.activeElement.id"), "choose");
    assert(await page("document.querySelector('.offline').getClientRects().length > 0"));
    // Watch-only matches through a retired wallet on Signet.
    const history = resolve("scripts/fixtures/wallet-history.pdf");
    seen = await check(history);
    assert.equal(seen.good, "true", seen.text);
    assert.match(seen.title, /unapproved program/);
    assert.match(seen.text, /Program not approved/);
    assert.match(seen.text, /Test network/);
    assert.match(seen.text, /0\.1 BTC · Output 1/);
    assert.match(seen.text, /8244023dcb66bb8ee388db0571f459065fbc326366483c0a62a5af5d8a6a2aeb/);
    assert.match(seen.text, /Verified[\s\S]*deposit shown above[\s\S]*Corroborated[\s\S]*matched the public keys/);
    assert.match(seen.text, /Declared by the sender[\s\S]*Unknown[\s\S]*continuous/);
    assert.doesNotMatch(seen.text, /In own wallets|signing time|signing threshold|keys signed|wallet signatures/i);
    await shot(mode + "wallet-history");
    const changed = readFileSync(history);
    changed[2000] ^= 1;
    assert.equal((await check(save("changed-history.pdf", changed))).good, "false");
    // One changed byte in the page, in the proof or in the code is enough.
    for (const place of [2000, at + 40_000]) {
      seen = await check(save("edited.pdf", edited(place)));
      assert.equal(seen.good, "false", seen.title);
    }
    await shot(mode + "changed");
    // The proof of one report says nothing about another file, in whatever
    // place it was put.
    const fake = Buffer.from("%PDF-1.7\nstartxref\n0\n%%EOF");
    for (const other of [proof, Buffer.concat([proof, fake]), Buffer.concat([fake, Buffer.from("\n"), proof])]) {
      seen = await check(save("borrowed.pdf", other));
      assert.equal(seen.good, "false", seen.title);
    }
    // The last good answer is gone as soon as another file is refused.
    await check(example);
    await pick(save("table.csv", "a,b"));
    await shown("start");
    // A check that was stopped leaves nothing behind for the next file.
    await page(`new Promise(done => {
      addEventListener("hashchange", () => { document.getElementById("cancel").click(); done(); }, { once: true });
      location.hash = ${JSON.stringify("#" + code)};
    })`);
    await wait(300);
    assert.equal(await page("document.getElementById('tool').dataset.state"), "start");
    assert.equal((await check(example)).good, "true");
    seen = await check(save("other.pdf", fake));
    assert.equal(seen.title, "No Kassiber code in this PDF");
    // A scanned code belongs to one file.
    await page(`location.hash = ${JSON.stringify("#" + code)}`);
    await shown("file");
    assert.equal(await page("location.hash"), "");
    assert.match(await page("document.getElementById('hint').innerText"), /inside the PDF.*Nothing is uploaded/);
    await shot(mode + "code");
    seen = await check(example);
    assert.match(seen.text, /Matches the code you scanned/);
    await page(`location.hash = ${JSON.stringify("#" + code)}`);
    await shown("file");
    assert.equal((await check(join(folder, "other.pdf"))).title, "The file does not match");
    await page("location.hash = '#KFILE1.nonsense'");
    assert.equal((await answer()).title, "This is not a Kassiber code");
    await page("document.getElementById('clear').click()");
    await shown("start");
    for (const pdf of (process.env.VERIFY_REPORTS ?? "").split(":").filter(path => path.endsWith(".pdf"))) {
      const match = readFileSync(pdf).toString("latin1").match(/%KassiberPDF2 (KPDF2\.[^\n]+)/);
      if (!match) continue;
      await page("location.hash = " + JSON.stringify("#" + match[1]));
      await shown("file");
      seen = await check(resolve(pdf));
      assert.equal(seen.good, "true", seen.text);
      assert.match(seen.text, /Matches the code you scanned/);
      if (await page("document.getElementById('raw').textContent.includes('\"figures\"')"))
        assert.match(seen.text, /Printed rows not compared in this browser/);
      await page("document.getElementById('clear').click()");
    }
    // Chromium may ask for one of the site's icons late or after a change of the address.
    const icons = ["/favicon.ico", "/kassiber-icon.svg"];
    assert.deepEqual(requests.slice(before).filter(path => !icons.includes(path)), [], "a check must send nothing");
    assert(await page("document.getElementById('example').getClientRects().length > 0"));
    await page("document.getElementById('example').click()");
    const sample = await answer();
    assert.equal(sample.title, "Sample report proof verified");
    assert.match(sample.text, /4,000\.00/);
    assert.match(sample.text, /Download sample PDF/);
    const downloads = mkdtempSync(join(folder, mode));
    await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
    await page("document.getElementById('sample').click()");
    const pdf = join(downloads, "Kassiber-sample.pdf");
    for (let i = 0; i < 100 && !existsSync(pdf); i++) await wait(50);
    assert.deepEqual(readFileSync(pdf), bytes, "sample download matches the verified report");
    await page("document.getElementById('clear').click()");
    assert(await page("document.getElementById('sample').hidden"));
    console.log("Passed", start.replace(site, ""));
    mode = "offline-";
  }

  // A phone shows everything without scrolling sideways.
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await go(site + "/verify/#sample-report");
  const demo = await answer();
  assert.equal(demo.title, "Sample report proof verified");
  assert.match(demo.text, /Download sample PDF/);
  assert.match(demo.text, /No personal file was checked/);
  assert.match(demo.text, /4,000\.00/);
  assert.equal(await page("location.hash"), "");
  assert.equal(await page("document.documentElement.scrollWidth"), 390);
  assert(await page('document.getElementById("verdict").getBoundingClientRect().top >= document.querySelector(".nav").getBoundingClientRect().bottom'), "sample verdict below navigation");
  await shot("phone-example");
  assert.equal((await check(example)).title, "Zero-knowledge proof verified");
  assert(await page("document.getElementById('sample').hidden"));
  await go(site + "/verify/");
  assert.equal(await page("document.documentElement.scrollWidth"), 390);
  assert(await page("document.getElementById('download').getBoundingClientRect().top > document.getElementById('choose').getBoundingClientRect().bottom"));
  await shot("phone-start");
  assert.equal((await check(example)).good, "true");
  await shot("phone-proven");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1250, deviceScaleFactor: 1, mobile: false });

  await go(site + "/verify/");
  for (const path of (process.env.VERIFY_REPORTS ?? "").split(":").filter(Boolean).map(path => resolve(path))) {
    const image = path + ".verify-qr.png";
    let seen;
    if (path.endsWith(".pdf")) seen = await check(path);
    else {
      await pick(image);
      await shown("file");
      await shot("waiting");
      seen = await check(path);
      await pick(image);
      await shown("file");
      assert.equal((await check(example)).title, "The file does not match");
    }
    assert.equal(seen.good, "true", seen.text);
    await check(...(path.endsWith(".pdf") ? [path] : [image])).catch(() => {});
    await shot("report-" + basename(path));
    console.log("Passed", basename(path), "\n" + seen.text.split("Proof details")[0].trim());
  }
} finally {
  browser.kill();
  server.close();
  await wait(300);
  rmSync(folder, { recursive: true, force: true });
}
