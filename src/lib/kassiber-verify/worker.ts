import { run } from "./kassiber-proof.js";

// Checks run beside the page, so it stays responsive and can stop them.
let module: WebAssembly.Module;
self.onmessage = ({ data }) => {
  if (data.module) {
    module = data.module;
    return;
  }
  try { self.postMessage({ answer: run(module, data.command, data.input) }); }
  catch (error) { self.postMessage({ reason: error instanceof Error ? error.message : String(error) }); }
};
