/* tslint:disable */
/* eslint-disable */

/**
 * The header has a mode byte, a public 16-byte nonce and optional public
 * labels. No automatic extraction of names, book IDs or financial data.
 */
export class ExportCheck {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Supply fresh OS randomness for each new QR. Labels are public,
     * self-reported country|kind|version|commit. Use "|||" for none.
     */
    static create(folder: boolean, nonce: Uint8Array | number[], labels: string): ExportCheck;
    end_file(path: string): void;
    /**
     * Return the canonical offline payload. A mismatched parsed code fails.
     */
    finish(): string;
    folder(): boolean;
    labels(): string;
    /**
     * Parse only. No match until finish succeeds against independent bytes.
     */
    static parse(text: string): ExportCheck;
    /**
     * Stream one file at a time, then call end_file even for an empty file.
     */
    update(chunk: Uint8Array | number[]): void;
}

export function compare_pdf(code: string, bytes: Uint8Array | number[]): void;

/**
 * Decode a single QR on a bounded grayscale image.
 */
export function decode_qr(width: number, height: number, pixels: Uint8Array | number[]): string;

/**
 * Extract only. A code found in the document is not an independent reference.
 */
export function embedded_code(bytes: Uint8Array | number[]): string;

/**
 * A private ancillary PNG chunk follows IHDR. The QR pixels may be
 * recompressed by third parties. Always compare the decoded QR separately.
 */
export function export_png_receipt(bytes: Uint8Array | number[]): Uint8Array;

export function is_export_pdf(bytes: Uint8Array | number[]): boolean;

export function is_ledger_pdf(bytes: Uint8Array | number[]): boolean;

export function pdf_labels(code: string): string;

/**
 * A square bitmap of dark modules. The caller adds the four-module margin.
 */
export function qr_modules(text: string): Uint8Array;

/**
 * Check the receipt first, then compare its code against the actual files.
 * The receipt alone never determines whether a separate file matches.
 */
export function verify_export(bytes: Uint8Array | number[]): string;

export function verify_export_pdf(bytes: Uint8Array | number[]): string;

/**
 * Verify only a succinct, unconditional, successful execution. No arbitrary
 * Receipt enum (fake, composite, assumptions) is decoded from the wire.
 */
export function verify_ledger(bytes: Uint8Array | number[]): string;

export function verify_ledger_pdf(bytes: Uint8Array | number[]): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_exportcheck_free: (a: number, b: number) => void;
    readonly compare_pdf: (a: number, b: number, c: number, d: number) => [number, number];
    readonly decode_qr: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly embedded_code: (a: number, b: number) => [number, number, number, number];
    readonly export_png_receipt: (a: number, b: number) => [number, number, number, number];
    readonly exportcheck_create: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly exportcheck_end_file: (a: number, b: number, c: number) => [number, number];
    readonly exportcheck_finish: (a: number) => [number, number, number, number];
    readonly exportcheck_folder: (a: number) => number;
    readonly exportcheck_labels: (a: number) => [number, number];
    readonly exportcheck_parse: (a: number, b: number) => [number, number, number];
    readonly exportcheck_update: (a: number, b: number, c: number) => void;
    readonly is_export_pdf: (a: number, b: number) => number;
    readonly is_ledger_pdf: (a: number, b: number) => number;
    readonly pdf_labels: (a: number, b: number) => [number, number, number, number];
    readonly qr_modules: (a: number, b: number) => [number, number, number, number];
    readonly verify_export: (a: number, b: number) => [number, number, number, number];
    readonly verify_export_pdf: (a: number, b: number) => [number, number, number, number];
    readonly verify_ledger: (a: number, b: number) => [number, number, number, number];
    readonly verify_ledger_pdf: (a: number, b: number) => [number, number, number, number];
    readonly sys_verify_integrity: (a: number, b: number) => void;
    readonly sys_verify_integrity2: (a: number, b: number) => void;
    readonly sys_cycle_count: () => bigint;
    readonly sys_input: (a: number) => number;
    readonly sys_log: (a: number, b: number) => void;
    readonly sys_rand: (a: number, b: number) => void;
    readonly syscall_2_nr: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly sys_halt: (a: number, b: number) => void;
    readonly sys_pause: (a: number, b: number) => void;
    readonly sys_panic: (a: number, b: number) => void;
    readonly sys_prove_keccak: (a: number, b: number) => void;
    readonly sys_read: (a: number, b: number, c: number) => number;
    readonly sys_read_words: (a: number, b: number, c: number) => number;
    readonly sys_sha_buffer: (a: number, b: number, c: number, d: number) => void;
    readonly sys_sha_compress: (a: number, b: number, c: number, d: number) => void;
    readonly sys_alloc_aligned: (a: number, b: number) => number;
    readonly sys_alloc_words: (a: number) => number;
    readonly sys_argc: () => number;
    readonly sys_argv: (a: number, b: number, c: number) => number;
    readonly sys_bigint: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly sys_bigint2_1: (a: number, b: number) => void;
    readonly sys_bigint2_2: (a: number, b: number, c: number) => void;
    readonly sys_bigint2_3: (a: number, b: number, c: number, d: number) => void;
    readonly sys_bigint2_4: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly sys_bigint2_5: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly sys_bigint2_6: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly sys_exit: (a: number) => void;
    readonly sys_fork: () => number;
    readonly sys_getenv: (a: number, b: number, c: number, d: number) => number;
    readonly sys_keccak: (a: number, b: number) => number;
    readonly sys_pipe: (a: number) => number;
    readonly sys_poseidon2: (a: number, b: number, c: number, d: number) => void;
    readonly sys_write: (a: number, b: number, c: number) => void;
    readonly syscall_0: (a: number, b: number, c: number, d: number) => void;
    readonly syscall_0_nr: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly syscall_1: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly syscall_1_nr: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly syscall_2: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly syscall_3: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly syscall_3_nr: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly syscall_4: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => void;
    readonly syscall_4_nr: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly syscall_5: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => void;
    readonly syscall_5_nr: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
