/** Runs one command of the checker. Throws an Error with its reason. */
export function run(module: WebAssembly.Module, command: string[], input: (Uint8Array | Blob)[]): string;
