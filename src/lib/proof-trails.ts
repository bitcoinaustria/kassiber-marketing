// The same four points the reader sees feed a single point on the horizon.
// Their positions come from the labels so the mobile composition can differ.
export function lightTrails(sky: HTMLElement) {
  const canvas = sky.querySelector<HTMLCanvasElement>(".illustration canvas")!;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const pins = Array.from(sky.querySelectorAll("li i"));
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false, frame = 0, last = 0, progress = 0, start = 0;
  let points: { x: number; y: number }[] = [];
  const { sin, cos, PI } = Math;
  // The four streams share a particle pattern. Only its position changes.
  const particles = Array.from({ length: 1650 }, (_, i) => ({
    offset: (i * .618034) % 1,
    noise: cos(i * 83.1) ** 9,
    alpha: .12 + .51 * sin(i * 7.3) ** 8,
  }));

  function queue() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(paint);
  }
  const paint = (now: number) => {
    frame = 0;
    if (!visible || document.hidden || !points.length) return;
    if (!start) start = now;
    const target = sky.dataset.view === "gain" ? 1 : 0;
    const elapsed = Math.min(64, now - last);
    if (!still.matches && elapsed < 32) return queue();
    last = now;
    progress = still.matches ? target : progress + Math.sign(target - progress) * Math.min(elapsed / 920, Math.abs(target - progress));
    const t = progress ** 2 * (3 - 2 * progress);
    const { width, height } = canvas;
    const pixel = width / canvas.clientWidth;
    const time = still.matches ? 0 : (now - start) / 1000;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";
    if (t === 1) return;
    for (const [k, pin] of points.entries()) {
      // Cubic flight with a shallow tangent where each stream meets the rim.
      const side = Math.sign(pin.x - width / 2);
      const inner = k === 1 || k === 2;
      const wave = width * (inner ? .055 : .13);
      const ex = width / 2, ey = height;
      for (const [i, particle] of particles.entries()) {
        const phase = (particle.offset + time * .073) % 1;
        const p = t + (1 - t) * phase;
        const q = 1 - p;
        const spread = sin(PI * p);
        const strand = sin(8 * p + (i % 7) * .87 + k + time * .55);
        const x = pin.x * q * q * (1 + 2 * p) + ex * p * p * (3 - 2 * p)
          + side * wave * 3 * p * q * (q * .4 - p * .35);
        const y = pin.y * q * q * (1 + 2 * p) + ey * p * p * (3 - 2 * p)
          + height * 3 * p * q * (q * .22 - p * .16)
          + spread * height * (.026 * strand + .059 * particle.noise);
        const spark = Math.max(0, 1 - 14 * Math.abs(phase - (time * .26 + k * .24) % 1));
        ctx.fillStyle = i % 8 ? "#ff8e27" : "#ffda8f";
        ctx.globalAlpha = (particle.alpha + spark * .35) * (1 - t) * Math.min(1, q * 8);
        ctx.fillRect(x, y, pixel * 1.7, pixel * 1.7);
      }
    }
    if (!still.matches) queue();
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(rect.width * scale);
    canvas.height = Math.round(rect.height * scale);
    points = pins.map(pin => {
      const box = pin.getBoundingClientRect();
      return { x: (box.left + box.width / 2 - rect.left) * scale, y: (box.top + box.height / 2 - rect.top) * scale };
    });
    queue();
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; queue(); }).observe(canvas);
  sky.querySelector("button")!.addEventListener("click", queue);
  still.addEventListener("change", queue);
  document.addEventListener("visibilitychange", queue);
}
