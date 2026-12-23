// Run from the site root after astro build. Exercise the built page module
// with synthetic files and camera frames. No browser, sockets or user data.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { basename, delimiter } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import init, { ExportCheck, qr_modules, verify_export, export_png_receipt } from "../src/lib/kassiber-verify/kassiber_verify.js";

const read = readFileSync;

// Every page links to the check. Only its own page may load the code.
const pages = readdirSync("dist", {recursive:true}).filter(path => path.endsWith(".html") && path !== "verify/kassiber-verify.html");
assert(pages.length > 5);
const chunks = readdirSync("dist/_astro");
for (const path of pages) {
  const html = read("dist/" + path, "utf8");
  assert.equal(html.split('href="/verify/"').length > 3, true, path + " lacks the nav, menu or footer link");
  const assets = [...html.matchAll(/\/_astro\/([^"' )]+\.js)/g)].map(match => match[1]);
  const code = html + assets.map(name => read("dist/_astro/" + name, "utf8")).join("");
  assert.equal(/kassiber_verify_bg/.test(code), path === "verify/index.html", path);
}
const page = read("dist/verify/index.html", "utf8");
assert(!/<(script|img|iframe|video|source)\b[^>]*\ssrc="(https?:)?\/\//.test(page), "third-party resource");
assert(read("dist/index.html", "utf8").match(/<details class="faq-item[^]*?<\/details>/g).some(item => item.includes('href="/verify/"')));
assert(read("dist/sitemap.xml", "utf8").includes("https://kassiber.app/verify/"));
assert(chunks.filter(name => name.endsWith(".wasm")).length === 1);
await init({module_or_path:read("src/lib/kassiber-verify/kassiber_verify_bg.wasm")});
const original = new File(["synthetic export"], "any.csv");
const changed = new File(["changed export"], "any.csv");
const check = ExportCheck.create(false, new Uint8Array(16), "de|annual|1.0.0-alpha.6|2c9dafe");
check.update(new Uint8Array(await original.arrayBuffer()));
check.end_file("");
const payload = check.finish();
const url = "https://kassiber.app/verify/";
globalThis.location = new URL(url + "#" + payload);
globalThis.history = {replaceState(_state, _title, href) { globalThis.location = new URL(href); }};
const requests = [];
globalThis.fetch = async (target) => {
  requests.push(target.href);
  assert.match(target.pathname, /^\/_astro\/kassiber_verify_bg\.[a-zA-Z0-9_-]+\.wasm$/);
  assert(!target.hash && !target.search);
  return new Response(read("dist" + target.pathname), {headers: {"Content-Type": "application/wasm"}});
};

function makeFrame(payload) {
const frame = qr_modules(payload);
const width = (Math.sqrt(frame.length) + 8) * 6;
const rgba = new Uint8ClampedArray(width * width * 4).fill(255);
for (let i = 0; i < frame.length; i++) {
  if (!frame[i]) continue;
  const modules = Math.sqrt(frame.length);
  const x = (4 + i % modules) * 6;
  const y = (4 + Math.floor(i / modules)) * 6;
  for (let j = y; j < y + 6; j++) rgba.fill(0, 4 * (j * width + x), 4 * (j * width + x + 6));
}
return {data:rgba, width, height:width, close() {}};
}
const codeImage = makeFrame(payload);
const {width} = codeImage;
let shown = codeImage;
globalThis.createImageBitmap = async () => shown;
const events = {};
const listen = (name, fn) => { events[name] = fn; };
const nodes = new Map();
function get(id) {
  if (!nodes.has(id)) nodes.set(id, {
    id, value: "", dataset: {}, disabled: true, webkitdirectory: false,
    setAttribute() {}, classList: {remove() {}},
    getContext() { return {fillRect() {}, drawImage() {}, getImageData: () => ({data:shown.data})}; },
  });
  return nodes.get(id);
}
globalThis.window = {addEventListener:listen, setTimeout, clearTimeout};
globalThis.document = {getElementById:get, addEventListener:listen, createElement:get};
let starts = 0, stops = 0;
Object.defineProperty(navigator, "mediaDevices", {value: {
  async getUserMedia(options) {
    starts++;
    assert.equal(options.audio, false);
    return {getTracks:() => [{stop() {stops++;}}]};
  },
}});
Object.assign(get("feed"), {play: async () => {}, videoWidth:width, videoHeight:width, readyState:2});
const modules = [...page.matchAll(/<script\b[^>]*\ssrc="\/_astro\/([\w.-]+\.js)"/g)]
  .map(match => match[1]).filter(name => read("dist/_astro/" + name, "utf8").includes("offline-wasm"));
assert.equal(modules.length, 1);
const [moduleName] = modules;
await import("../dist/_astro/" + moduleName);
assert.equal(location.href, url);
for (let i = 0; i < 100 && get("scan").disabled; i++) await wait(20);
assert.equal(starts, 0);
assert.equal(get("country").textContent, "DE");
assert.equal(get("release").textContent, "");
assert.equal(get("scope").textContent, "Ready to compare");
assert.equal(get("scope").dataset.state, "");
assert.equal(get("result").hidden, false);
const drop = async (...files) => {
  get("drop").ondrop({preventDefault() {}, dataTransfer: {files}});
  await wait(20);
};
await drop(original);
assert.equal(get("status").dataset.state, "ok");
assert.equal(get("scope").textContent, "Match");
await drop(changed);
assert.equal(get("status").dataset.state, "warning");
assert.equal(get("scope").textContent, "Does not match");
// A file that cannot be read is no mismatch.
await drop({name:"gone.csv", size:9, slice: () => ({arrayBuffer: async () => { throw Error("gone"); }})});
assert.equal(get("scope").textContent, "Ready to compare");
assert.match(get("status").textContent, /^Could not read/);
await drop(original, changed);
assert.equal(get("scope").textContent, "Ready to compare");
location.hash = "#invalid";
events.hashchange();
assert.equal(get("result").hidden, true);
assert.equal(get("country").textContent, "");
get("scan").onclick();
await wait(30);
assert.equal(starts, 1);
assert.equal(stops, 1);
assert.equal(get("country").textContent, "DE");
get("clear").onclick();
get("scan").onclick();
get("stop").onclick();
await wait(30);
assert.equal(stops, 2);
assert.equal(get("result").hidden, true);
assert(!page.includes('id="create"') && !page.includes("deeafb9"));
get("clear").onclick();
await drop(new File(["qr"], "check.png", {type:"image/png"}), original);
assert.equal(get("scope").textContent, "Match");

// Folders bind every relative path, not the name of the folder itself.
const member = (path, text) => Object.assign(new File([text], path.split("/").pop()), {webkitRelativePath:path});
const folder = ExportCheck.create(true, new Uint8Array(16), "|||");
for (const [path, text] of [["a.csv", "one"], ["sub/b.csv", "two"]]) {
  folder.update(new TextEncoder().encode(text));
  folder.end_file(path);
}
location.hash = "#" + folder.finish();
events.hashchange();
const pick = async (...files) => {
  get("directory").files = files;
  get("directory").onchange();
  await wait(20);
};
await pick(member("renamed/sub/b.csv", "two"), member("renamed/a.csv", "one"));
assert.equal(get("scope").textContent, "Match");
await pick(member("renamed/a.csv", "one"));
assert.equal(get("scope").textContent, "Does not match");

// Verify the same self-contained PDF on the live page and in the offline copy.
function trySample(html) {
  const sample = html.match(/href="(data:application\/pdf;base64,[a-zA-Z0-9+/=]+)"/)[1];
  get("sample").href = sample;
  get("example").onclick();
  assert.equal(get("scope").textContent, "Example export proof verified");
  assert.match(get("amounts").textContent, /Gain or loss 12\.345678900000/);
  assert.match(get("release").textContent, /No signed release/);
  assert.equal(get("sample").hidden, false);
  return Buffer.from(sample.split(",")[1], "base64");
}
get("clear").onclick();
const demo = trySample(page);
await drop(changed);
assert.equal(get("sample").hidden, true);
assert.equal(get("amounts").textContent, "");
assert.equal(get("status").dataset.state, "warning");
shown = {...shown, data:new Uint8ClampedArray(shown.data.length).fill(255)};
get("clear").onclick();
await drop(new File(["blank"], "blank.png", {type:"image/png"}));
assert.equal(get("result").hidden, true);
assert.equal(get("status").dataset.state, "warning");
assert.equal(location.href, url);
if (process.env.VERIFY_SAMPLE_PDF) {
  const bytes = read(process.env.VERIFY_SAMPLE_PDF);
  const pdf = () => new File([bytes], "test.pdf", {type:"application/pdf"});
  await drop(pdf());
  assert.equal(get("scope").textContent, "Match");
  assert.match(get("status").textContent, /its own code/);
  assert(!["GENERIC", "NONE"].includes(get("country").textContent));
  bytes[31] ^= 1;
  await drop(pdf());
  assert.equal(get("scope").textContent, "Does not match");
  bytes[31] ^= 1;
  location.hash = "#" + payload;
  events.hashchange();
  await drop(pdf());
  assert.equal(get("scope").textContent, "Does not match", "external code must win");
  get("clear").onclick();
  await drop(new File(["%PDF-"], "empty.pdf"));
  assert.equal(get("result").hidden, true);
  assert.match(get("status").textContent, /No supported code/);
}

assert.equal(requests.length, 1);
console.log("Passed site link, page isolation, QR link, drop, mismatch, folder, example and camera checks.");

// Start the downloaded HTML's exact inlined code with the network disabled.
const standalone = read("dist/verify/kassiber-verify.html", "utf8");
assert(standalone.includes("connect-src 'none'"));
assert(!standalone.includes("Download offline copy"));
assert(!/E 1kv|Box 174|KZ174|eyebrow/.test(standalone));
const embedded = standalone.match(/id="offline-wasm">([^<]+)<\/script>/)[1];
const local = standalone.match(/<script type="module">([\s\S]+?)<\/script>/)[1];
assert.equal(local, read("dist/_astro/" + moduleName, "utf8"));
assert(standalone.includes(".verify") && !standalone.includes("@font-face"));
nodes.clear();
get("offline-wasm").textContent = embedded;
globalThis.fetch = () => { requests.push("offline"); throw Error("offline"); };
await import("data:text/javascript;base64," + Buffer.from(local).toString("base64"));
for (let i = 0; i < 100 && get("scan").disabled; i++) await wait(20);
assert.equal(get("scan").disabled, false);
assert.deepEqual(trySample(standalone), demo);
if (process.env.VERIFY_SAMPLE_PDF) {
  get("clear").onclick();
  await drop(new File([read(process.env.VERIFY_SAMPLE_PDF)], "test.pdf"));
  assert.equal(get("scope").textContent, "Match");
  assert.match(get("status").textContent, /its own code/);
  assert(!["GENERIC", "NONE"].includes(get("country").textContent));
}
for (const pdf of process.env.VERIFY_PROOF_PDF ? [demo, read(process.env.VERIFY_PROOF_PDF)] : [demo]) {
  get("clear").onclick();
  const modern = pdf === demo;
  const scope = modern ? "Export proof verified" : "Calculation verified";
  await drop(new File([pdf], "proof.pdf"));
  assert.equal(get("scope").textContent, scope);
  assert.match(get("amounts").textContent, /Gain or loss/);
  assert.match(get("release").textContent, /No signed release/);
  const code = pdf.toString("latin1").match(/%KassiberPDF1 (KPDF1\.[^\n]+)/)[1];
  location.hash = "#" + code;
  events.hashchange();
  await drop(new File([pdf], "checked.pdf"));
  assert.equal(get("scope").textContent, scope);
  const sidecar = ExportCheck.create(false, new Uint8Array(16), "|ledger-proof||");
  sidecar.update(pdf);
  sidecar.end_file("");
  location.hash = "#" + sidecar.finish();
  events.hashchange();
  await drop(new File([pdf], "checked.pdf"));
  assert.equal(get("scope").textContent, scope);
  const at = modern ? 31 : pdf.indexOf("Gain or loss");
  assert(at > 0);
  pdf[at] ^= 1;
  await drop(new File([pdf], "changed.pdf"));
  assert.equal(get("status").dataset.state, "warning");
  assert.equal(get("amounts").textContent, "");
}
for (const name of (process.env.VERIFY_EXPORT_FILE ?? "").split(delimiter).filter(Boolean)) {
  const png = read(name + ".verify-qr.png");
  const artifact = new File([read(name)], basename(name));
  const image = () => new File([png], "proof.png", {type:"image/png"});
  const info = JSON.parse(verify_export(export_png_receipt(png)));
  const rows = info.report.calculation?.summary;
  shown = makeFrame(info.report.code);
  get("clear").onclick();
  await drop(image(), changed);
  assert.equal(get("scope").textContent, "Does not match");
  assert.equal(get("amounts").textContent, "");
  await drop(artifact);
  assert.equal(get("scope").textContent, "Export proof verified");
  assert.equal(get("figures-title").hidden, !rows);
  if (rows) {
    // The totals come from the proof. Never imply the page read the workbook.
    assert(rows.length > 0);
    const digits = get("amounts").textContent.replaceAll(".", "");
    for (const row of rows)
      for (const key of ["quantity", "proceeds", "cost_basis", "gain_loss"])
        assert(digits.includes(row[key].split("E")[0]), key);
    assert.match(get("limits").textContent, /does not read the figures/);
  } else {
    assert.equal(get("amounts").textContent, "");
    assert.doesNotMatch(get("limits").textContent, /totals/);
  }
  const parsed = ExportCheck.parse(info.report.code);
  assert.equal(get("type").textContent, parsed.labels().split("|")[1].replaceAll("-", " "));
  parsed.free();
  get("clear").onclick();
  shown = codeImage;
  await drop(image(), artifact);
  assert.equal(get("status").dataset.state, "warning");
  shown = makeFrame(info.report.code);
  png[45] ^= 1;
  await drop(image(), artifact);
  assert.equal(get("status").dataset.state, "warning");
  assert.equal(get("amounts").textContent, "");
  console.log(`Passed ${basename(name)} ${rows ? "with" : "without"} calculated totals.`);
}
assert.equal(requests.length, 1, "offline copy must make no requests");
console.log("Passed offline copy checks.");
