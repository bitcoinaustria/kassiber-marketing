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
  assert.match(header, /<nav [^>]*class="nav-pill".*?href="\/proof".*?<\/nav>/s, path);
  assert.match(header, /id="nav-menu".*?href="\/proof"/s, path);
  assert(!header.includes('href="/verify/"'), path);
  assert.match(html, /<footer\b.*?href="\/verify\/".*?<\/footer>/s, path);
  const code = html + [...html.matchAll(/\/_astro\/([^"' )]+\.js)/g)].map(([, name]) => readFileSync("dist/_astro/" + name, "utf8")).join("");
  assert.equal(/kassiber-proof\.[\w-]+\.wasm/.test(code), path === "verify/index.html", path);
}
assert(!/<(script|img|iframe|video|source)\b[^>]*\ssrc="(https?:)?\/\//.test(readFileSync("dist/verify/index.html", "utf8")), "third-party resource");

const folder = mkdtempSync(join(tmpdir(), "verify-"));
const save = (name, bytes) => { writeFileSync(join(folder, name), bytes); return join(folder, name); };
const types = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", wasm: "application/wasm", pdf: "application/pdf" };
const headers = Object.fromEntries(readFileSync("dist/_headers", "utf8").split("\n").slice(1).filter(Boolean)
  .map(line => line.trim().split(/: (.*)/s).slice(0, 2)));
assert.equal(headers["Permissions-Policy"], "camera=()");
assert.match(headers["Content-Security-Policy"], /^default-src 'none';/);
const requests = [];
const server = createServer((request, response) => {
  requests.push(request.url);
  const path = "dist" + request.url.replace(/\/$/, "/index.html");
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
  async function checkBlackHole(selector) {
    await page(`document.querySelector('${selector}').parentElement.scrollIntoView({block:'start', behavior:'instant'})`);
    await until(`(() => {
      const canvas = document.querySelector('${selector}');
      return canvas.height === 104 && canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height)
        .data.some((v, i) => i % 4 === 0 && v > 200);
    })()`, "black hole");
  }
  for (const width of [1280, 390]) {
    const reduced = width === 390;
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" }],
    });
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
    await send("Page.navigate", { url: "about:blank" });
    await send("Page.navigate", { url: site + "/proof/" });
    await until(`document.readyState === 'complete' && !!document.querySelector('main a[href="/verify/"]')`, "proof page");
    await page("document.fonts.ready.then(() => true)");
    assert(await page("document.documentElement.scrollWidth <= document.documentElement.clientWidth"));
    assert.equal(await page(`document.querySelector(".journey a[download]").pathname`), "/verify/kassiber-verify.html");
    if (process.env.VERIFY_SHOTS) await wait(1500);
    assert(await page(`!!document.querySelector('#inside .sky') && !document.querySelector('main [data-mode=horizon]')`));
    assert(await page(`Array.from(document.querySelectorAll(".page-proof .dither.is-fallback")).every(el =>
      getComputedStyle(el).backgroundImage.match(/radial-gradient/g)?.length === 2)`), "static sunrise");
    await shot("proof-hero-" + width);
    const examples = "document.getElementById('inside')";
    await page(`${examples}.scrollIntoView({block:'center', behavior:'instant'})`);
    const select = value => page(`${examples}.querySelector('[value="${value}"]').closest('label').click()`);
    const scene = `${examples}.querySelector('.sky')`;
    const inBounds = () => page(`(() => {
      const shown = [...${scene}.querySelectorAll('.point span, .outcome > *')].filter(el => el.getClientRects().length);
      const rects = shown.map(el => el.getBoundingClientRect());
      return rects.every((a, i) => a.left >= 0 && a.right <= document.documentElement.clientWidth &&
        rects.slice(i + 1).every(b => a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom));
    })()`);
    await until(`(() => {
      const canvas = ${scene}.querySelector('canvas');
      return canvas.width && canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data.some(v => v);
    })()`, "galaxy");
    assert.equal(await page(`${examples}.querySelector('[name=example]:checked').value`), "date");
    for (const [topic, source, privateText, result, detail, withheld] of [
      ["date", "Wallet export", /2018|2019|20 Feb|0\.12 BTC/, /1 Mar 2021/, /All wallets signed/, /individual receipt dates/],
      ["deposit", "Transaction log", /Cold storage|0\.42 BTC|d68a/, /0\.25 BTC/, /0 untraced inputs/, /earlier IDs/],
      ["gain", "Trade history", /12 Feb|2,400/, /€4,000/, /Cost basis €10,500/, /individual trades/],
    ]) {
      await select(topic);
      if (process.env.VERIFY_SHOTS && !reduced) await wait(550);
      const records = await page(`${scene}.innerText`);
      assert.match(records, privateText);
      assert.doesNotMatch(records, detail);
      assert(await inBounds(), "records fit " + topic);
      assert(await page(`${examples}.querySelector('.switch').innerText.includes("${source}")`));
      assert.doesNotMatch(await page(`${examples}.innerText`), withheld);
      if (topic === "gain") await shot("proof-records-" + width);
      await select("proof");
      if (process.env.VERIFY_SHOTS && !reduced) await wait(1100);
      const shared = await page(`${scene}.innerText`);
      assert.match(shared, result);
      assert.match(shared, detail);
      if (topic !== "gain") assert.match(shared, /ab45…725d/, "the proof still identifies the deposit");
      assert.doesNotMatch(shared, privateText);
      assert.match(await page(`${examples}.innerText`), withheld);
      assert(await inBounds(), "result fits " + topic);
      await shot("proof-" + topic + "-" + width);
      await select("records");
      assert.equal(await page(`${scene}.innerText`), records);
    }
    await select("date");
    await select("proof");
    await select("gain");
    assert.match(await page(`${scene}.innerText`), /€4,000/);
    assert.doesNotMatch(await page(`${scene}.innerText`), /12 Feb|2,400|2018/);
    await select("records");
    assert.doesNotMatch(await page("document.querySelector('main').textContent"), /£|GBP|shortened IDs|shortened transaction IDs/);
    assert.equal(await page("document.querySelector('header figure figcaption, #exchanges')"), null);

    const maze = "document.querySelector('#maze fieldset')";
    assert.equal(await page(`${maze}.closest('details').open`), false);
    await page(`${maze}.closest('details').querySelector('summary').click()`);
    assert.match(await page(`${maze}.innerText`), /zero-knowledge proof \(ZKP\)/);
    await page(`${maze}.scrollIntoView({block:'center', behavior:'instant'})`);
    await until(`${maze}.closest('.in-view') !== null`, "maze in view");
    if (process.env.VERIFY_SHOTS && !reduced) await wait(2100);
    await shot("proof-maze-" + width);
    for (const [step, text] of [/know a path/, /check my answer/, /Different exit/].entries()) {
      await page(`${maze}.querySelectorAll('label')[${step}].click()`);
      assert.match(await page(`${maze}.innerText`), text);
      assert.equal(await page(`${maze}.querySelector('.route').getClientRects().length > 0`), step === 0);
      assert.equal(await page(`${maze}.querySelector('.match').getClientRects().length > 0`), step === 1);
      assert.equal(await page(`${maze}.querySelector('.changed').getClientRects().length > 0`), step === 2);
      if (step !== 0) assert.equal(await page(`${maze}.querySelector('.answer text').textContent`), "A → B");
      if (step !== 0 && process.env.VERIFY_SHOTS) {
        await wait(550);
        await shot((step === 1 ? "proof-claim-" : "proof-exit-") + width);
      }
    }
    await page(`${maze}.closest('details').querySelector('summary').click()`);
    const journey = "document.querySelector('.journey')";
    await page(`${journey}.scrollIntoView({block:'center', behavior:'instant'})`);
    assert.equal(await page(`${journey}.querySelectorAll('li').length`), 3);
    await until(`(() => {
      const canvas = ${journey}.querySelector('canvas');
      return canvas.width > 0 && canvas.getContext("2d").getImageData(canvas.width/2, canvas.height/2, 1, 1).data[3] > 0;
    })()`, "proof flow");
    // The page clips horizontal overflow, so check the illustrated steps themselves.
    assert(await page(`Array.from(${journey}.querySelectorAll('li p')).every(p =>
      p.getBoundingClientRect().right <= document.documentElement.clientWidth)`));
    const details = `${journey}.querySelector('details')`;
    assert.equal(await page(`${details}.open`), false);
    if (process.env.VERIFY_SHOTS && !reduced) await wait(3600);
    await shot("proof-steps-" + width);
    await page(`${details}.querySelector('summary').click()`);
    assert.match(await page(`${details}.innerText`), /Jolt.*Akita to lock in/);
    assert(await page("document.documentElement.scrollWidth <= document.documentElement.clientWidth"));
    await page(`${details}.querySelector('summary').click()`);

    const privacy = `${journey}.querySelectorAll('details')[1]`;
    assert.equal(await page(`${privacy}.open`), false);
    await page(`${privacy}.querySelector('summary').click()`);
    assert.match(await page(`${privacy}.innerText`), /Electrum server/);
    await page(`${privacy}.querySelector('summary').click()`);

    const offline = `${journey}.querySelectorAll('details')[2]`;
    await page(`${offline}.querySelector('summary').click()`);
    assert.match(await page(`${offline}.innerText`), /The file contains the proof/);
    assert.match(await page(`${offline}.innerText`), /printed financial rows/);
    await page(`${offline}.querySelector('summary').click()`);

    await page("document.querySelector('.vision').scrollIntoView({block:'start', behavior:'instant'})");
    assert.match(await page("document.querySelector('.vision').innerText"), /You shouldn’t have to prove anything to use Bitcoin/);
    await page("document.querySelector('.footer-maker img').decode()");
    assert(await page("document.documentElement.scrollWidth <= document.documentElement.clientWidth"));
    await shot("proof-vision-" + width);
  }
  await send("Page.navigate", { url: site + "/" });
  await until("!!document.querySelector('.proof canvas.hole')", "homepage proof note");
  await checkBlackHole(".proof canvas.hole");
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
    assert.deepEqual(await page("Array.from(document.querySelectorAll('.tool button')).filter(b => b.getClientRects().length).map(b => b.id)"), ["choose"]);
    assert.equal(await page("document.querySelector('#scan, video') !== null"), false);
    assert(await page("document.getElementById('app-steps').hidden"));
    await page("document.getElementById('app-help').click()");
    assert.match(await page("document.querySelector('.verify header').innerText"), /Verify report offline/);
    await shot(mode + "app");
    await page("document.getElementById('app-help').click()");
    assert(await page("document.getElementById('app-steps').hidden"));
    if (mode === "online-") {
      assert.equal(await page("document.querySelector('.actions #download').download"), "kassiber-verify.html");
      assert.equal(await page("document.querySelectorAll('a[download=\"kassiber-verify.html\"]').length"), 1);
      const choose = await page("document.getElementById('choose').getBoundingClientRect().toJSON()");
      const download = await page("document.getElementById('download').getBoundingClientRect().toJSON()");
      assert(download.left > choose.right && download.top === choose.top);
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
    assert.equal(seen.title, "Zero-knowledge proof verified");
    assert.match(seen.text, /Compare these figures with the report/);
    assert.equal(await page("document.activeElement.id"), "verdict");
    await shot(mode + "proven");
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
    await page("document.getElementById('example').closest('details').querySelector('summary').click()");
    assert(await page("document.getElementById('example').getClientRects().length > 0"));
    await page("document.getElementById('example').click()");
    assert.match((await answer()).text, /15,297.11/);
    console.log("Passed", start.replace(site, ""));
    mode = "offline-";
  }

  // A phone shows everything without scrolling sideways.
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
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
