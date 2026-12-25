import Checker from "./worker?worker&inline";
import wasm from "./kassiber-proof.wasm?url";

// The offline copy carries the module, compressed, in the page itself.
async function load(): Promise<WebAssembly.Module> {
  const offline = document.getElementById("offline-wasm")?.textContent;
  if (!offline) return WebAssembly.compileStreaming(fetch(new URL(wasm, location.origin)));
  const packed = Uint8Array.from(atob(offline), c => c.charCodeAt(0));
  const plain = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
  return WebAssembly.compile(await new Response(plain).arrayBuffer());
}

export const ready = load();
let worker: Worker | undefined;
let refuse: ((error: Error) => void) | undefined;

/** Ends a running check. Its promise never answers. */
export function stop() {
  worker?.terminate();
  worker = undefined;
}

/** Runs one command. Only one runs at a time; a new one ends the last. */
export async function run(command: string[], input: (Uint8Array | Blob)[]): Promise<string> {
  const module = await ready;
  if (refuse) stop();
  if (!worker) {
    worker = new Checker();
    worker.postMessage({ module });
  }
  const current = worker;
  return new Promise((resolve, reject) => {
    refuse = reject;
    const done = (finish: () => void) => { refuse = undefined; finish(); };
    current.onmessage = ({ data }) => done(() => data.reason === undefined ? resolve(data.answer) : reject(new Error(data.reason)));
    current.onerror = () => done(() => { stop(); reject(new Error("the proof system stopped")); });
    current.postMessage({ command, input });
  });
}
