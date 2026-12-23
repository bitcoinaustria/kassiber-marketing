import init, { is_export_pdf, verify_export, verify_export_pdf, export_png_receipt, ExportCheck, compare_pdf, embedded_code, pdf_labels, is_ledger_pdf, verify_ledger, verify_ledger_pdf } from "./kassiber_verify.js";
import { readFrame, startCamera } from "./scan";

const byId = (id: string) => document.getElementById(id)!;
const directory = byId("directory") as HTMLInputElement;
const canPickFolder = "webkitdirectory" in directory;
if (canPickFolder) directory.webkitdirectory = true;
// A phone opens the QR link, but the export is often on a computer.
const elsewhere = "Export on another device? Open kassiber.app/verify there and scan the same QR.";
let proof = false;
let receipt = "";
let fileProof = "";
let folder = false;
let embedded = false;
let operation = 0;
let stopCamera: (() => void) | undefined;
let ready = false;

const READY = "Ready to compare";
function show(id: string, text: string, state = "") {
  const el = byId(id);
  el.textContent = text;
  el.dataset.state = state;
}
function field(name: string, text: string) {
  byId(name + "-row").hidden = !text;
  show(name, text);
}
function pickers() {
  const loaded = !!receipt || proof;
  const scanning = !loaded;
  byId("result").hidden = !loaded;
  byId("scan").hidden = !scanning;
  byId("example").hidden = !scanning;
  byId("clear").hidden = scanning;
  byId("folder").hidden = !canPickFolder || !folder;
  byId("choose").hidden = folder;
  show("choose", scanning ? "Choose file" : receipt.startsWith("KPDF1.") ? "Choose PDF" : "Choose file");
  show("prompt", proof ? "Check another file" : scanning ? "Drop a PDF, proof or QR image here" :
    folder ? "Choose the folder you received" : receipt.startsWith("KPDF1.") ? "Drop the PDF you received" : "Drop the file you received");
  show("hint", scanning || proof ? "Use the original report PDF or the QR image saved beside your export. You can also open a .kproof file." :
    folder ? canPickFolder ? "Include all files and subfolders. " + elsewhere : "This browser cannot pick folders. Open kassiber.app/verify in a desktop browser and scan the same QR." :
    "It stays on this device. " + elsewhere);
}

function reset() {
  operation++;
  stopCamera?.();
  stopCamera = undefined;
  byId("camera").hidden = true;
  byId("drop").hidden = false;
  proof = false;
  fileProof = "";
  byId("figures-title").hidden = false;
  byId("verified").hidden = true;
  byId("sample").hidden = true;
  show("amounts", "");
  show("program", "");
  receipt = "";
  folder = false;
  embedded = false;
  for (const id of ["country", "type", "build", "scope", "release", "limits", "status"]) show(id, "");
  pickers();
}

function fail(message: string) {
  reset();
  show("status", message, "warning");
}

function openCode(data: string) {
  reset();
  try {
    let country, kind, version, revision;
    if (data.startsWith("KPDF1.")) {
      [country, kind, version, revision] = pdf_labels(data).split("|");
    } else {
      const parsed = ExportCheck.parse(data);
      folder = parsed.folder();
      [country, kind, version, revision] = parsed.labels().split("|");
      parsed.free();
    }
    receipt = data;
    show("scope", READY);
    show("status", "QR code loaded. Choose the matching file or folder to compare.");
    show("limits", "The code does not identify who created the file.");
    if (country === "generic" || country === "none") country = "";
    byId("facts").hidden = !country && !kind && !version;
    field("country", country.toUpperCase());
    field("type", kind.replaceAll("-", " "));
    field("build", version ? "v" + version + (revision ? " · " + revision : "") : "");
    show("release", "");
    if (kind === "ledger-proof") show("status", "Select the original PDF to verify the calculation proof.");
    pickers();
    return true;
  } catch {
    fail("This QR code format is not supported by this page.");
    return false;
  }
}

async function readImage(file: Blob, original?: File) {
  reset();
  const current = operation;
  if (file.size > 10 * 1024 * 1024 || !["image/png", "image/jpeg"].includes(file.type)) {
    return fail("Choose a PNG or JPEG up to 10 MB.");
  }
  show("status", "Reading QR code…");
  try {
    const attached = file.type === "image/png" ? export_png_receipt(new Uint8Array(await file.arrayBuffer())) : new Uint8Array();
    if (current !== operation) return;
    const image = await createImageBitmap(file);
    try {
      if (current !== operation) return;
      const code = readFrame(image);
      if (!openCode(code)) return;
      if (attached.length) {
        try {
          const checked = verify_export(attached);
          if (JSON.parse(checked).report.code !== code) throw Error();
          fileProof = checked;
          show("status", "Proof loaded. Choose the original export to check it.");
        } catch { return fail("The proof in this QR image is invalid or belongs to another code."); }
      }
      if (original) void processFiles([original], false);
    } finally { image.close(); }
  } catch {
    if (current === operation) fail("No readable comparison QR code was found. Use a clearer image or scan again.");
  }
}

// Never round a quantity or gain through a JavaScript Number.
function amount(raw: string) {
  const match = /^(-?)([0-9]+)E([+-]?[0-9]+)$/.exec(raw);
  if (!match) return raw;
  const [, sign, digits, exponent] = match;
  const e = Number(exponent);
  if (Math.abs(e) > 40) return raw;
  const at = digits.length + e;
  if (at <= 0) return sign + "0." + "0".repeat(-at) + digits;
  if (e >= 0) return sign + digits + "0".repeat(e);
  return sign + digits.slice(0, at) + "." + digits.slice(at);
}

function showProof(bytes: Uint8Array, pdf: boolean, verified?: string) {
  try {
    const info = JSON.parse(verified ?? (pdf ? (is_export_pdf(bytes) ? verify_export_pdf(bytes) : verify_ledger_pdf(bytes)) : verify_ledger(bytes)));
    const {release, image} = info;
    const artifact = info.report.format === "KEXPORT1" ? info.report : null;
    const report = artifact ? artifact.calculation : info.report;
    const rows = (report?.summary ?? []).map((r:Record<string,string>) =>
      [r.year, r.asset, r.transaction_type, r.long_term ? "long term" : "short term"].join(" · ") +
      "\nQuantity " + amount(r.quantity) + " · Proceeds " + amount(r.proceeds) +
      "\nCost basis " + amount(r.cost_basis) + " · Gain or loss " + amount(r.gain_loss) +
      (r.expenses ? " · Expenses " + amount(r.expenses) : "")).join("\n\n");
    reset();
    proof = true;
    byId("facts").hidden = !artifact;
    if (artifact) {
      const details = ExportCheck.parse(artifact.code);
      const [country, kind, version, revision] = details.labels().split("|");
      details.free();
      field("country", ["generic", "none"].includes(country) ? "" : country.toUpperCase());
      field("type", kind.replaceAll("-", " "));
      field("build", version ? "v" + version + (revision ? " · " + revision : "") : "");
    }
    byId("verified").hidden = false;
    byId("figures-title").hidden = !report;
    show("scope", artifact ? "Export proof verified" : "Calculation verified", "ok");
    show("status", pdf ? "The proof is valid and every page matches the calculated report." : "The proof is valid for the figures below.");
    show("release", release ? "Signed program · Kassiber " + release.version + " · " + release.commit.slice(0, 7) :
      "Development program · No signed release", release ? "" : "warning");
    show("limits", "The figures use the input ledger’s units. The sender, currency, policy choices and accuracy of the inputs remain unverified.");
    if (artifact) {
      show("status", "The proof program processed the matching export. " + artifact.files +
        (artifact.files === 1 ? " file" : " files") + " · " + artifact.bytes.toLocaleString("en") + " bytes before embedding the proof.");
      show("limits", (report ? "The program also calculated the totals below. This page does not read the figures in the report, so compare them yourself. " : "") +
        "The proof does not establish which app created the export, whether its contents are correct or who supplied the data.");
    }
    show("amounts", rows);
    show("program", "RISC Zero · " + info.report.format + "\nImage ID  " + image +
      (release ? "\nCommit  " + release.commit + "\nSigning key  " + release.key : "") +
      (report ? "\nEngine  " + report.engine + "\nMethod  " + report.method + "\nPool  " + report.pool_scope +
      "\nPolicy  " + JSON.stringify(report.policy, null, 2) : ""));
    pickers();
  } catch {
    fail("Proof verification failed. The file may have changed or require a newer verifier.");
  }
}

const PDF_LIMIT = 128 * 1024 * 1024;
async function readFirst(file: File) {
  if (/\.kproof$/i.test(file.name)) {
    reset();
    const current = operation;
    if (file.size > 1048576) return fail("Calculation proofs can be up to 1 MB.");
    show("status", "Verifying calculation on your device…");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (current === operation) showProof(bytes, false);
    } catch { if (current === operation) fail("Could not read the proof."); }
    return;
  }
  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) return readImage(file);
  reset();
  const current = operation;
  if (file.size > PDF_LIMIT) return fail("For PDFs over 128 MB, start with the separate QR image.");
  show("status", "Looking for a QR code in the PDF…");
  let bytes: Uint8Array;
  try { bytes = new Uint8Array(await file.arrayBuffer()); }
  catch {
    if (current === operation) fail("This PDF could not be read. Try selecting it again.");
    return;
  }
  if (current !== operation) return;
  try {
    if (is_ledger_pdf(bytes.subarray(0, 128)) || is_export_pdf(bytes)) return showProof(bytes, true);
    if (!openCode(embedded_code(bytes))) return;
    embedded = true;
    show("prompt", "Compare another PDF or QR image");
    show("hint", "You can also drop a separate code and its file together.");
    show("choose", "Choose file");
    await processFiles([file], false, bytes);
  } catch {
    fail("No supported code was found inside this PDF. Add an independent QR code to compare.");
  }
}

async function processFiles(files: File[], isDirectory: boolean, pdf?: Uint8Array) {
  const current = ++operation;
  if (receipt) {
    show("scope", READY);
    show("limits", "A match does not confirm who created the file or whether the figures are correct. Anyone can replace both a file and its code.");
  }
  if (!files.length || (!isDirectory && files.length !== 1) || isDirectory !== folder) {
    return show("status", folder ? "Choose the whole folder this code was made for." : "Choose the one file this code was made for.", "warning");
  }
  show("status", "Comparing on your device…");
  let compared = false;
  try {
    if (receipt.startsWith("KPDF1.")) {
      if (files[0].size > PDF_LIMIT) return show("status", "For PDFs over 128 MB, start with the separate QR image.", "warning");
      const bytes = pdf ?? new Uint8Array(await files[0].arrayBuffer());
      if (current !== operation) return;
      compared = true;
      compare_pdf(receipt, bytes);
      if (is_export_pdf(bytes) || is_ledger_pdf(bytes.subarray(0, 128)) || pdf_labels(receipt).split("|")[1] === "ledger-proof")
        return showProof(bytes, true);
    } else {
      const check = ExportCheck.parse(receipt);
      // A separate PNG may refer to a calculation PDF too. Verify exactly
      // the bytes compared with that PNG without reopening the file.
      const candidate = !folder && !fileProof && files[0].size <= 20 * 1024 * 1024;
      const parts: Uint8Array[] = [];
      let consumed = false;
      try {
        for (const file of files) {
          const path = file.webkitRelativePath || "";
          if (isDirectory && !path.includes("/")) throw Error();
          for (let offset = 0; offset < file.size; offset += 1048576) {
            const bytes = new Uint8Array(await file.slice(offset, offset + 1048576).arrayBuffer());
            if (current !== operation) return;
            if (candidate) parts.push(bytes);
            check.update(bytes);
          }
          check.end_file(isDirectory ? path.slice(path.indexOf("/") + 1) : "");
        }
        consumed = compared = true;
        check.finish();
        if (fileProof) return showProof(new Uint8Array(), false, fileProof);
        if (candidate && parts.length && parts[0][0] === 37) {
          const document = new Uint8Array(files[0].size);
          for (let i = 0; i < parts.length; i++) document.set(parts[i], i * 1048576);
          if (is_export_pdf(document) || is_ledger_pdf(document.subarray(0,128))) return showProof(document, true);
        }
      } finally { if (!consumed) check.free(); }
    }
    if (receipt) show("scope", "Match", "ok");
    show("status", embedded ? "This PDF matches its own code. For an independent check, use a code you received separately." : "The selected file or folder matches the comparison QR code.", "ok");
  } catch {
    if (current !== operation) return;
    if (!compared) return show("status", "Could not read the export. Nothing compared.", "warning");
    if (receipt) show("scope", "Does not match", "warning");
    show("status", "The contents differ from what this code was created for. " + (folder ?
      "Added files such as .DS_Store count too." : "Check that you chose the unchanged original."), "warning");
  }
}

// Take the fragment before waiting on Wasm. A browser never includes it in
// the request. Never send or store the fragment, even if malformed.
function takeFragment() {
  const hash = location.hash;
  if (!hash) return "";
  try { history.replaceState(history.state, "", location.href.split("#")[0]); }
  catch { /* Some local file viewers restrict History. */ }
  return hash.length <= 513 ? hash.slice(1) : "invalid";
}
let pending = takeFragment();
window.addEventListener("hashchange", () => {
  pending = takeFragment();
  if (ready) {
    if (pending) openCode(pending); else reset();
    pending = "";
  }
});
window.addEventListener("pagehide", () => { pending = ""; reset(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && stopCamera) reset();
});

const drop = byId("drop");
window.addEventListener("dragover", event => event.preventDefault());
window.addEventListener("drop", event => event.preventDefault());
drop.ondragover = event => {
  event.preventDefault();
  drop.classList.add("active");
};
drop.ondragleave = () => drop.classList.remove("active");
drop.ondrop = event => {
  event.preventDefault();
  drop.classList.remove("active");
  if (!ready || stopCamera) return;
  if (proof) reset();
  if (Array.from(event.dataTransfer?.items ?? []).some(item => item.webkitGetAsEntry?.()?.isDirectory)) {
    operation++;
    if (receipt) show("scope", READY);
    return show("status", "Use Choose folder for a directory, or select a ZIP file.", "warning");
  }
  const files = Array.from(event.dataTransfer?.files ?? []);
  if (embedded && files.length === 1) return void readFirst(files[0]);
  if (receipt && !embedded) return void processFiles(files, false);
  if (files.length === 1) return void readFirst(files[0]);
  const images = files.filter(f => ["image/png", "image/jpeg"].includes(f.type));
  if (images.length !== 1 || files.length > 2) return fail("Drop one QR image, optionally together with its original file.");
  void readImage(images[0], files.find(f => f !== images[0]));
};

// The offline download embeds the same module. It needs no server or fetch.
const offline = document.getElementById("offline-wasm")?.textContent;
const moduleSource = offline ? { module_or_path: Uint8Array.from(atob(offline), c => c.charCodeAt(0)) } : undefined;
init(moduleSource).then(() => {
  for (const id of ["scan", "choose", "example"]) (byId(id) as HTMLButtonElement).disabled = false;
  byId("clear").onclick = byId("stop").onclick = () => reset();
  byId("scan").onclick = () => {
    reset();
    byId("camera").hidden = false;
    byId("drop").hidden = true;
    show("status", "Point your camera at the comparison QR code. Camera images stay on your device.");
    stopCamera = startCamera(byId("feed") as HTMLVideoElement, openCode, fail);
  };
  byId("choose").onclick = () => byId(receipt && !embedded ? "original" : "image").click();
  byId("folder").onclick = () => directory.click();
  for (const id of ["image", "original", "directory"]) {
    const input = byId(id) as HTMLInputElement;
    input.onchange = () => {
      const files = Array.from(input.files ?? []);
      input.value = "";
      if (!files.length) return;
      if (id === "image") void readFirst(files[0]);
      else void processFiles(files, id === "directory");
    };
  }
  byId("example").onclick = () => {
    const sample = byId("sample") as HTMLAnchorElement;
    reset();
    try {
      const bytes = Uint8Array.from(atob(sample.href.split(",")[1]), c => c.charCodeAt(0));
      showProof(bytes, true);
      if (proof) {
        sample.hidden = false;
        show("scope", "Example export proof verified", "ok");
        show("status", "This full report uses fictional transactions. Compare the calculated totals below with the figures in the PDF.");
      }
    } catch { fail("Could not load the example PDF."); }
  };
  ready = true;
  if (pending) openCode(pending); else reset();
  pending = "";
}).catch(() => fail("The local check could not start. Try a current browser."));
