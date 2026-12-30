// The graphic illustrates the disclosure boundary. It has no access to a book.
export function proofSky(sky: HTMLElement) {
  const stage = sky.querySelector<HTMLElement>(".stage")!;
  const galaxy = sky.querySelector<HTMLElement>(".galaxy")!;
  const canvas = sky.querySelector("canvas")!;
  const button = sky.querySelector("button")!;
  const label = button.querySelector("span")!;
  const pins = Array.from(sky.querySelectorAll("li i"));
  const motion = matchMedia("(min-height: 700px) and (prefers-reduced-motion: no-preference)");
  const ctx = canvas.getContext("2d");
  const { cos, sin, PI } = Math;
  const dust = Array.from({length: 5800}, (_, i) => {
    const a = i * 2.399963;
    const r = Math.sqrt((i + .5) / 5800);
    const arm = (i % 3) * 2 * PI / 3 + r * 5 + .32 * sin(i * 42);
    return {
      a, r, x: r * cos(arm), y: r * sin(arm) + .17 * cos(i * 11) ** 9,
      noise: sin(i * 123.45) ** 9, alpha: .14 + .68 * cos(i * 9.1) ** 8,
    };
  });

  let points: { x:number; y:number }[] = [];
  let distance = 0, visible = false, frame = 0, last = 0, share = 0;
  let scale = 1;
  function queue() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function resize() {
    last = 0;
    sky.classList.toggle("scroll", !!ctx && motion.matches && stage.offsetHeight <= innerHeight);
    distance = sky.offsetHeight - stage.offsetHeight;
    const rect = canvas.getBoundingClientRect();
    scale = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(rect.width * scale);
    canvas.height = Math.round(rect.height * scale);
    points = pins.map(pin => {
      const box = pin.getBoundingClientRect();
      return { x: box.left + box.width / 2 - rect.left, y: box.top + box.height / 2 - rect.top };
    });
    queue();
  }
  function draw(now: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    if (motion.matches && ctx) queue();
    if (motion.matches && now - last < 32) return;
    last = now;
    if (distance) {
      // Keep the readable states at each end of the scroll, including on fast scroll.
      const progress = -sky.getBoundingClientRect().top / distance;
      share = Math.min(1, Math.max(0, (progress - .07) / .77));
    }
    const proof = share >= .5;
    const view = proof ? "proof" : "wallet";
    if (sky.dataset.view !== view) {
      sky.dataset.view = view;
      label.textContent = proof ? "Compare with a wallet export" : "See what the exchange gets";
    }
    const t = share * share * (3 - 2 * share);
    galaxy.style.opacity = String(1 - t * .91);
    if (!ctx || !points.length) return;
    const time = motion.matches ? now / 1000 : 0;
    const w = canvas.width / scale, h = canvas.height / scale;
    const rx = Math.min(w * .334, h * .79), ry = Math.min(h * .275, rx * .65);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    // A tilted spiral settles into a thin belt around the facts that remain.
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      const a = d.a + time * .05 + t * (1.2 + d.r);
      const band = 1 + .06 * sin(3 * a + time * .27) + .13 * d.noise + .16 * (d.r - .66);
      const x = w * .5 + d.x * w * .46 * (1 - t) + rx * cos(a) * band * t;
      const y = h * .5 + (d.y - d.x * .45) * h * .255 * (1 - t)
        + (sin(a) - .16 * cos(a)) * ry * band * t;
      const size = (i % 13 ? 1 : 1.8) * (1 + t * Math.min(.72, w / 2300));
      ctx.fillStyle = i % 8 ? (x < w * .48 && !proof ? "#73c7ff" : "#ff872c") : "#fff3c6";
      ctx.globalAlpha = d.alpha * (.68 + .18 * sin(d.a + time) + .25 * t);
      ctx.fillRect(x, y, size, size);
    }
    if (t === 1) return;
    // Each input follows its own curve into the one named deposit.
    const end = points[3];
    for (let k = 0; k < 3; k++) {
      const pin = points[k];
      const narrow = stage.clientWidth <= 760;
      const bend = h * (narrow ? [.055, -.038, 0] : [.06, -.075, .085])[k];
      for (let i = 0; i < 980; i++) {
        const p = (i / 980 + time * .085) % 1;
        const arc = sin(PI * p);
        const x = pin.x + (end.x - pin.x) * p + (k === 2 && narrow ? arc * w * .045 : 0);
        const y = pin.y + (end.y - pin.y) * p + arc * (bend + 9 * dust[i].noise);
        const head = Math.max(0, 1 - 22 * Math.abs(p - (time * .26 + k * .37) % 1));
        ctx.fillStyle = p < .54 ? "#88cbff" : "#ffb25b";
        ctx.globalAlpha = (1 - t) * (dust[i].alpha + head * .56);
        ctx.fillRect(x, y, 1.55, 1.55);
      }
    }
  }
  button.hidden = false;
  button.addEventListener("click", () => {
    const next = Number(sky.dataset.view === "wallet");
    if (distance) {
      window.scrollTo({top: scrollY + sky.getBoundingClientRect().top + distance * next, behavior:"smooth"});
    } else {
      share = next;
      queue();
    }
  });
  new ResizeObserver(resize).observe(stage);
  motion.addEventListener("change", resize);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; queue(); }).observe(stage);
  document.addEventListener("visibilitychange", queue);
}
