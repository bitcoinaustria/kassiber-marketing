// Draw once per size. The document and the progress indicator live in the page.
export function paintTrail(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height) return;
    const pixel = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * pixel);
    canvas.height = Math.round(height * pixel);
    ctx.setTransform(pixel, 0, 0, pixel, width / 2, height / 2);
    ctx.globalCompositeOperation = "lighter";

    // Blue and amber strands meet behind the PDF and fade at the edges.
    const count = Math.round(width * 5);
    for (let i = 0; i < count; i++) {
      const x = (i * .618034 % 1) * 2 - 1;
      const wave = Math.sin(x * 5 + i % 4 * 1.6);
      const scatter = Math.sin(i * 83) ** 9;
      const y = (.14 * wave + .26 * scatter) * Math.sin(x * 2.5);
      const size = i % 11 ? 1.2 : 2;
      ctx.fillStyle = i % 8 ? (x < 0 ? "#81cbff" : "#ff942e") : "#ffefcd";
      ctx.globalAlpha = (1 - x * x) ** 2 * (.18 + .62 * Math.cos(i * 17) ** 6);
      ctx.fillRect(x * width / 2, y * height, size, size);
    }
  }).observe(canvas);
}
