import { run } from "./program";

// The decoder returns data only. No URL from a scanned image is ever opened.
export async function readFrame(source: ImageBitmap | HTMLVideoElement): Promise<string> {
  const width = "videoWidth" in source ? source.videoWidth : source.width;
  const height = "videoHeight" in source ? source.videoHeight : source.height;
  const scale = Math.min(1, 1800 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  const w = canvas.width = Math.round(width * scale);
  const h = canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const gray = new Uint8Array(w * h);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    gray[i] = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) >> 8;
  }
  return run(["scan", String(w), String(h)], [gray]);
}

export function startCamera(feed: HTMLVideoElement, found: (code: string) => void, fail: (message: string) => void) {
  let stopped = false;
  let stream: MediaStream | undefined;
  let timer: number | undefined;
  const timeout = window.setTimeout(() => fail("Scan timed out. Try a closer photo."), 60_000);

  async function tick() {
    if (stopped) return;
    if (feed.readyState >= 2 && feed.videoWidth > 0) {
      let code: string | undefined;
      try { code = await readFrame(feed); } catch { /* Wait for another frame. */ }
      if (stopped) return;
      if (code) return found(code);
    }
    timer = window.setTimeout(() => void tick(), 300);
  }

  async function open() {
    const media = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
    });
    if (stopped) {
      for (const track of media.getTracks()) track.stop();
      return;
    }
    stream = media;
    feed.srcObject = stream;
    await feed.play();
    void tick();
  }

  void open().catch(() => {
    if (!stopped) fail("Camera access is unavailable. Choose a QR image file instead.");
  });
  return () => {
    stopped = true;
    window.clearTimeout(timeout);
    window.clearTimeout(timer);
    for (const track of stream?.getTracks() ?? []) track.stop();
    feed.srcObject = null;
  };
}
