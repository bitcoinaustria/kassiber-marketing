import { ready, run, stop } from "./program";
import { facts, basis, type Claims, type Fact } from "./result";
import { readImage } from "./scan";
import * as stage from "./stage";

const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const tool = byId("tool"), drop = byId("drop"), directory = byId<HTMLInputElement>("directory");
const invitation = byId("hint").textContent;
const canPickFolder = "webkitdirectory" in directory;
if (canPickFolder) directory.webkitdirectory = true;

const appHelp = byId("app-help"), appSteps = byId("app-steps");
appHelp.onclick = () => {
  appSteps.hidden = !appSteps.hidden;
  appHelp.setAttribute("aria-expanded", String(!appSteps.hidden));
};

const PDF_LIMIT = 128 * 1024 * 1024;
interface Labels { pdf: boolean; folder: boolean; country: string; kind: string; version: string }

// A code or a proof that still waits for its file.
let code = "", labels: Labels | undefined, waiting: Claims | undefined;
let turn = 0;

const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);
const isPng = (file: File) => file.type === "image/png" || /\.png$/i.test(file.name);
const isImage = (file: File) => /^image\/(png|jpeg)$/.test(file.type) || /\.(png|jpe?g)$/i.test(file.name);

/** What the page shows: `start`, `busy`, `file` (choose the file) or `done`. */
function state(name: string) {
  tool.dataset.state = name;
  if (name !== "done") stage.run(name === "busy");
  const folder = !!labels?.folder;
  drop.hidden = name === "busy";
  byId("busy").hidden = name !== "busy";
  byId("result").hidden = name !== "done";
  byId("clear").hidden = name === "start" || name === "busy";
  byId("example").hidden = name !== "start";
  byId("choose").hidden = name === "file" && folder;
  byId("folder").hidden = !(name === "file" && folder && canPickFolder);
  byId("prompt").textContent = name === "file"
    ? labels?.pdf ? "Choose the original PDF"
    : (waiting ? "The proof holds. Now choose its " : "Code read. Now choose the ") + (folder ? "folder" : "file")
    : name === "done" ? "Verify another report" : "Check in this browser";
  delete byId("hint").dataset.wrong;
  byId("hint").textContent = name !== "file"
    ? invitation
    : labels?.pdf ? "The QR code opens this tool. The proof, if included, is inside the PDF. You can disconnect now. Nothing is uploaded."
    : folder && !canPickFolder ? "This browser cannot open folders. Use one on a computer."
    : "It stays on this device.";
}

/** Back to the start by a button that then disappears: keep the focus here. */
function again() {
  reset();
  byId("choose").focus({ preventScroll: true });
  scrollTo(0, 0);
}

function reset() {
  turn += 1;
  stop();
  code = "";
  labels = waiting = undefined;
  state("start");
}

function row({ ok, title, lines, table }: Fact) {
  const item = document.createElement("li");
  item.dataset.ok = String(ok);
  const head = document.createElement("strong");
  head.textContent = title;
  item.append(head);
  for (const line of lines) {
    const text = document.createElement("p");
    text.textContent = line;
    if (/^[0-9a-f]{64}$/.test(line)) text.className = "id";
    item.append(text);
  }
  if (table) {
    const grid = document.createElement("table");
    table.forEach((cells, index) => {
      const line = grid.insertRow();
      if (cells[0] === "Total") line.className = "total";
      for (const [column, cell] of cells.entries()) {
        const box = document.createElement(index && column ? "td" : "th");
        box.textContent = cell;
        line.append(box);
      }
    });
    item.append(grid);
  }
  return item;
}

function result(good: boolean, title: string, list: Fact[], note = "", details = "") {
  code = "";
  labels = waiting = undefined;
  byId("result").dataset.ok = String(good);
  byId("verdict").textContent = title;
  byId("facts").replaceChildren(...list.map(row));
  byId("note").textContent = note;
  byId("details").hidden = !details;
  byId("raw").textContent = details;
  state("done");
  byId("verdict").focus();
}

/** The light breaks out first, then the answer appears. */
async function proven(claims: Claims, source: "file" | "scanned" | "sample", current: () => boolean) {
  await stage.finish();
  if (!current()) return;
  const list = facts(claims);
  if (source === "scanned") list.push({ ok: true, title: "Matches the code you scanned", lines: [] });
  const { claim, signed_by } = claims;
  const sample = source === "sample";
  result(true, sample ? "Sample report proof verified" : "Zero-knowledge proof verified", list,
    sample ? "These figures come from Kassiber’s example sales in euros. No personal file was checked." : basis(claims),
    `Version ${claims.version}` + (signed_by ? `\nKey ${signed_by}` : "") + "\n" + JSON.stringify({ claim, result: claims.result }, null, 2));
}

function matched(scanned: boolean, about?: Labels) {
  stage.run(false);
  const said = about && [about.kind.replaceAll("-", " "), about.country.length === 2 ? about.country.toUpperCase() : "", about.version && `version ${about.version}`].filter(Boolean).join(" · ");
  result(true, scanned ? "The file matches the code" : "The file is intact", [
    { ok: true, title: "The code fits the file", lines: said ? [`The code says: ${said}`] : [] },
    { ok: false, title: "No Kassiber Proof", lines: ["Nobody can tell from this file who made it or whether its figures are right."] },
  ], scanned ? "" : "The code is inside the file. Someone who changes the file can replace the code too.");
}

function failed(reason: string) {
  stage.run(false);
  const [title, note] =
    /was changed/.test(reason) ? ["This file was changed", "It is not the file Kassiber made. Ask for the original."] :
    /does not match/.test(reason) ? ["The file does not match", "It is another file, or it was changed. In a folder every file counts."] :
    /newer than this/.test(reason) ? ["This page is too old for this proof", "Try a current version of Kassiber or download a newer offline verifier."] :
    /another file/.test(reason) ? ["This proof is not part of this file", "Choose the original PDF. A proof on its own says nothing about a report."] :
    /no code/.test(reason) ? ["No Kassiber code in this PDF", "Choose the original PDF, or the QR image saved beside it."] :
    /another code/.test(reason) ? ["Proof and QR code do not belong together", "Ask for the original image."] :
    /not valid|unknown|invalid|damaged/.test(reason) ? ["This is not a valid proof", "Ask for the original file."] :
    ["The check could not finish", "Try again, or use a current browser on a computer."];
  result(false, title, [], note);
}

/** Runs `work` and shows how it ends, unless something newer started. */
async function attempt(text: string, work: (current: () => boolean) => Promise<void>) {
  const mine = ++turn;
  byId("doing").textContent = text;
  state("busy");
  try { await work(() => mine === turn); }
  catch (error) { if (mine === turn) failed(error instanceof Error ? error.message : ""); }
}

/** Checks a PDF. A proof counts only inside the file it was made for. */
async function verify(file: Blob) {
  const claims = JSON.parse(await run(["verify"], [file]));
  if (claims.claim && claims.file !== true) throw new Error("another file");
  return claims;
}

/** Remembers a scanned code, unless something newer started meanwhile. */
async function load(text: string, current: () => boolean) {
  const about = JSON.parse(await run(["labels", text], []));
  if (!current()) return false;
  labels = about;
  code = text;
  return true;
}

/** Each file goes in after its path and its size. */
function framed(files: File[]): (Uint8Array | Blob)[] {
  return files.flatMap(file => {
    const path = labels?.folder ? file.webkitRelativePath.split("/").slice(1).join("/") : "";
    const name = new TextEncoder().encode(path);
    const head = new DataView(new ArrayBuffer(12 + name.length));
    head.setUint32(0, name.length, true);
    new Uint8Array(head.buffer).set(name, 4);
    head.setBigUint64(4 + name.length, BigInt(file.size), true);
    return [new Uint8Array(head.buffer), file];
  });
}

const checking = "Verifying on your device. This takes a few seconds.";
const wrong = (message: string) => {
  byId("hint").dataset.wrong = "";
  byId("hint").textContent = message;
};

/** Compares with the code read before, then checks the proof, if any. */
function compare(files: File[]) {
  if (!labels?.folder && files.length !== 1) return wrong("Choose the one file this code was made for.");
  const [before, about, proof] = [code, labels, waiting];
  return attempt(checking, async current => {
    await run(["compare", before], framed(files));
    if (proof) return current() ? proven(proof, "file", current) : undefined;
    const claims = isPdf(files[0]) && files[0].size <= PDF_LIMIT ? await verify(files[0]) : {};
    if (current()) return claims.claim ? proven(claims, "scanned", current) : matched(true, about);
  });
}

function openPdf(file: File) {
  if (file.size > PDF_LIMIT) return result(false, "This PDF is too large", [], "Use the QR image saved beside it. PDFs up to 128 MB work alone.");
  return attempt(checking, async current => {
    const claims = await verify(file);
    if (current()) return claims.claim ? proven(claims, "file", current) : matched(false);
  });
}

function openImage(file: File, rest: File[]) {
  return attempt("Reading the QR code.", async current => {
    const image = await createImageBitmap(file);
    let text: string;
    try { text = await readImage(image); } finally { image.close(); }
    if (!current() || !await load(text, current)) return;
    byId("doing").textContent = checking;
    // Only the original PNG can carry a proof.
    const claims: Claims | undefined = isPng(file) ? await run(["verify"], [file]).then(JSON.parse, error => {
      if (!/no proof/.test(error.message)) throw error;
    }) : undefined;
    if (claims && claims.claim.code !== text) throw new Error("another code");
    if (!current()) return;
    waiting = claims;
    state("file");
    if (rest.length) void compare(rest);
  });
}
function take(files: File[]) {
  if (!files.length || !["start", "file", "done"].includes(tool.dataset.state ?? "")) return;
  // The last answer goes before anything is said about the next file.
  if (tool.dataset.state === "done") reset();
  const images = files.filter(isImage), rest = files.filter(file => !isImage(file));
  if (images.length === 1 && !labels?.folder) return void openImage(images[0], rest);
  if (code) return void compare(files);
  if (images.length || files.length > 1) return wrong("Drop one report, or its QR image together with the file.");
  if (isPdf(files[0])) return void openPdf(files[0]);
  wrong("Choose the QR image saved beside this file first.");
}

function openCode(text: string) {
  reset();
  return attempt("Reading the code.", async current => {
    if (await load(text, current)) state("file");
  }).then(() => {
    if (tool.dataset.state === "done") result(false, "This is not a Kassiber code", [], "Choose the original PDF or the QR image saved beside your export.");
  });
}

// A browser never sends what follows the #. The page also removes it from
// the address bar, so it is not kept or shared by accident.
function takeFragment() {
  const hash = location.hash.slice(1);
  if (hash) try { history.replaceState(history.state, "", location.href.split("#")[0]); } catch { /* A local file may refuse. */ }
  return hash;
}
let pending = takeFragment();
window.addEventListener("hashchange", () => {
  const text = takeFragment();
  if (text) void openCode(text);
});
window.addEventListener("pagehide", reset);

window.addEventListener("dragover", event => event.preventDefault());
window.addEventListener("drop", event => event.preventDefault());
drop.ondragover = event => { event.preventDefault(); drop.classList.add("active"); };
drop.ondragleave = () => drop.classList.remove("active");
drop.ondrop = event => {
  event.preventDefault();
  drop.classList.remove("active");
  const items = Array.from(event.dataTransfer?.items ?? []);
  if (items.some(item => item.webkitGetAsEntry?.()?.isDirectory)) return wrong("Use the button to choose a folder.");
  take(Array.from(event.dataTransfer?.files ?? []));
};

// Loaded now, so the host cannot tell from it when a check has ended.
void document.fonts?.load("12px 'JetBrains Mono'");
ready.then(() => {
  byId("clear").onclick = byId("cancel").onclick = again;
  byId("choose").onclick = () => byId("file").click();
  byId("folder").onclick = () => directory.click();
  for (const input of [byId<HTMLInputElement>("file"), directory]) {
    input.onchange = () => {
      const files = Array.from(input.files ?? []);
      input.value = "";
      take(files);
    };
  }
  const checkSample = () => void attempt("Verifying the sample report on your device.", async current => {
    tool.scrollIntoView({ block: "start" });
    // Only the bundled example can run on arrival. Never take a URL from a link.
    const { href } = byId<HTMLAnchorElement>("sample");
    const bytes = href.startsWith("data:") ? Uint8Array.from(atob(href.split(",")[1]), c => c.charCodeAt(0))
      : await (await fetch(href)).arrayBuffer();
    if (!current()) return;
    const claims = await verify(new Blob([bytes], { type: "application/pdf" }));
    if (!current()) return;
    if (!claims.claim) throw new Error("Missing sample proof");
    await proven(claims, "sample", current);
  });
  byId("example").onclick = checkSample;
  for (const id of ["choose", "example"]) byId<HTMLButtonElement>(id).disabled = false;
  reset();
  if (pending === "sample-report") checkSample();
  else if (pending) void openCode(pending);
  pending = "";
}).catch(() => { wrong("The checker could not start. Try a current browser."); });
