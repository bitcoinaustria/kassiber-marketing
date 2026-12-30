// The same particles gather around the public result. Render only during a
// switch or resize. The records and result remain readable without a canvas.
export function animateProof(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const section = canvas.closest("section")!;
  const proof = section.querySelector<HTMLInputElement>('[value="proof"]')!;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const count = 3200;
  let mix = Number(proof.checked), frame = 0, last = 0;

  const paint = (now: number) => {
    frame = 0;
    const target = Number(proof.checked);
    const step = Math.min(64, now - last) / 950;
    last = now;
    mix = still.matches ? target : mix + Math.sign(target - mix) * Math.min(step, Math.abs(target - mix));
    const t = mix * mix * (3 - 2 * mix);
    const { width, height } = canvas;
    const radius = Math.min(width * .405, height * .425);
    if (!width || !height) return;
    const pixel = width / canvas.clientWidth;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399963 + Math.sin(i * 179.53) * .39;
      const noise = Math.sin(i * 42.85);
      const spread = Math.sqrt((i + .5) / count) * (1 - t);
      const arc = angle + .4 * Math.sin(i / 90) + t * (.9 + .3 * noise);
      const ring = radius * t * (.91 + .06 * Math.sin(arc * 3 + angle * 2) + .18 * noise ** 7);
      const x = width * (.5 + Math.cos(angle) * spread * .58) + Math.cos(arc) * ring;
      const y = height * (.5 + Math.sin(angle) * spread * .51) + Math.sin(arc) * ring;
      const size = pixel * (i % 15 === 0 ? 1.7 : 1);
      ctx.fillStyle = i % 8 === 0 ? "#ffe9b9" : (x < width / 2 && y > height / 2 && i % 3 === 0 ? "#93ccff" : "#ff922f");
      ctx.globalAlpha = (.1 + .65 * Math.sin(i * 1.77) ** 8) * (.65 + .85 * t);
      ctx.fillRect(x, y, size, size);
    }
    if (mix !== target) queue();
  };

  function queue() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  section.addEventListener("change", queue);
  still.addEventListener("change", queue);
  new ResizeObserver(([entry]) => {
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(entry.contentRect.width * ratio);
    canvas.height = Math.round(entry.contentRect.height * ratio);
    queue();
  }).observe(canvas);
}
