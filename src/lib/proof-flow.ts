// The dense field stays on the left. Only a narrow stream reaches the result.
// These particles illustrate the calculation and never use report data.
export function animateTrail(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const { cos, sin, PI } = Math;
  const field = document.createElement("canvas");
  let visible = false, frame = 0, elapsed = 0, last = 0;
  let settled = false;

  const paint = (now: number) => {
    frame = 0;
    if (!visible || document.hidden || !canvas.width || !canvas.height) return;
    if (!still.matches) queue();
    if (last && now - last < (settled ? 48 : 32)) return;
    if (last) elapsed += Math.min(now - last, 100);
    last = now;
    const t = still.matches ? 1 : Math.min(1, elapsed / 4200);
    const { width, height } = canvas;
    const pixel = width / canvas.clientWidth;
    const radius = Math.min(height * .43, width * .15);
    // Keep the finished illustration still. Only a few grains continue to
    // drift, with no repeating pulse or change in the brightness of the nodes.
    if (settled) {
      ctx.globalCompositeOperation = "copy";
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(field, 0, 0);
    }
    ctx.globalCompositeOperation = "lighter";
    ctx.setTransform(1, 0, 0, 1, 0, height / 2);
    if (!settled) ctx.clearRect(0, -height / 2, width, height);
    const drift = settled ? (elapsed - 4200) / 1000 : 0;
    const step = settled ? 13 : 1;
    const opacity = settled ? .8 * Math.min(1, drift / 2) : 1;

    // Clusters of private records in a tilted spiral.
    for (let i = 0; i < 4300; i += step) {
      const r = Math.sqrt((i + .5) / 4300);
      const angle = r * 5 + i % 3 * 2 * PI / 3 + .24 * sin(i * 123) + .55 * sin(i * 73) ** 9 + t * .8 + drift * .065;
      const x = r * cos(angle);
      const y = r * sin(angle) * .52 - x * .29 + .09 * cos(i * 13);
      ctx.fillStyle = i % 7 ? "#86ccff" : "#ffe7b3";
      ctx.globalAlpha = opacity * (.12 + .64 * sin(i * 42) ** 8) * (1 - r ** 4);
      const size = pixel * (i % 16 ? 1 : 1.8);
      ctx.fillRect(width / 6 + radius * x * 1.22, radius * y, size, size);
    }

    // Several strands converge on the local check. A single thread emerges.
    for (let i = 0; i < 4600; i += step) {
      const p = (i * .618034 + t * .16 + drift * .023) % 1;
      const x = width * (1 + 4 * p) / 6;
      const spread = p < .5 ? (1 - 2 * p) ** .86 : .055 * sin(2 * PI * (p - .5));
      const y = spread * (.56 * sin(9 * p + i % 5 * 1.26 + 2 * t) + .24 * cos(i * 17) ** 9);
      const pulse = Math.max(0, 1 - Math.abs(p - (t * 1.4 - .2)) * 7);
      ctx.globalAlpha = opacity * Math.min(1, (.13 + .52 * sin(i * 5.3) ** 8 + pulse * .53) * (p > .5 ? .52 : 1));
      ctx.fillStyle = i % 7 === 0 ? "#fff0cb" : p + sin(i) * .08 < .38 ? "#78caff" : "#ff9136";
      ctx.fillRect(x, radius * y, pixel * 1.3, pixel);
    }

    // The amber seal echoes the galaxy's shared-proof view.
    for (let i = 0; i < 1800; i += step) {
      const a = i * 2.399963 + t * 1.4 + drift * .08;
      const r = radius * (.53 + .04 * sin(5 * a + t) + .16 * sin(i * 83) ** 7);
      ctx.globalAlpha = opacity * (.16 + .65 * sin(i * 13) ** 8) * (.4 + .6 * t);
      ctx.fillStyle = i % 6 ? "#ff8c35" : "#fff0cb";
      ctx.fillRect(width * 5 / 6 + r * cos(a), r * sin(a), pixel, pixel);
    }

    if (settled) return;
    ctx.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const x = width * (1 + 2 * i) / 6;
      const pulse = Math.max(0, 1 - 7 * Math.abs(i / 2 - (t * 1.4 - .2)));
      const size = radius * (.66 + pulse * .2);
      const glow = ctx.createRadialGradient(x, 0, 0, x, 0, size);
      const color = i ? "#ff963d" : "#86d0ff";
      glow.addColorStop(0, color);
      glow.addColorStop(.24, color + "44");
      glow.addColorStop(1, color + "00");
      ctx.fillStyle = glow;
      ctx.fillRect(x - size, -size, 2 * size, 2 * size);
      ctx.beginPath();
      ctx.arc(x, 0, pixel * (3 + 2 * pulse), 0, 2 * PI);
      ctx.fillStyle = "#fff1dc";
      ctx.fill();
    }
    if (t === 1 && !still.matches) {
      field.width = width;
      field.height = height;
      const background = field.getContext("2d");
      if (background) {
        background.drawImage(canvas, 0, 0);
        settled = true;
      }
    }
  };

  function queue() {
    if (visible && !document.hidden && !frame) frame = requestAnimationFrame(paint);
  }
  function resume() {
    last = 0;
    queue();
  }
  new ResizeObserver(([entry]) => {
    const dpr = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(entry.contentRect.width * dpr);
    canvas.height = Math.round(entry.contentRect.height * dpr);
    settled = false;
    resume();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    resume();
  }).observe(canvas);
  still.addEventListener("change", () => {
    elapsed = 4200;
    settled = false;
    resume();
  });
  document.addEventListener("visibilitychange", resume);
}
