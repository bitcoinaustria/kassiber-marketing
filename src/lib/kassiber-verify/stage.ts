import { draw, ROWS, SETTLED } from "./black-hole";

// The picture behind the check. It runs faster while a check runs, and its
// ending plays only when a proof held.
const FRAME = 1000 / 20;
const canvas = document.getElementById("hole") as HTMLCanvasElement;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

let clock = 21, speed = 1, wanted = 1;
let ended: number | undefined;
let last = 0, visible = true;

function cols() {
  const { width, height } = canvas.getBoundingClientRect();
  return Math.min(Math.max(Math.round(width / (height / ROWS || 1)), 80), 420);
}
const paint = () => draw(canvas, cols(), clock, ended);

function step(now: number) {
  requestAnimationFrame(step);
  const passed = now - last;
  if (passed < FRAME || !visible || reduced.matches) return;
  last = now;
  const seconds = Math.min(passed, 200) / 1000;
  if (ended !== undefined) {
    if (ended >= SETTLED) return;
    ended += seconds;
  }
  speed += (wanted - speed) * 0.12;
  clock += seconds * speed;
  paint();
}

/** The hole on its own, faster while `busy`. */
export function run(busy: boolean) {
  wanted = busy ? 2.8 : 1;
  if (ended === undefined && !reduced.matches) return;
  ended = undefined;
  paint();
}

/** A proof held. Resolves when the light has broken out. */
export async function finish() {
  ended = reduced.matches ? SETTLED : 0;
  paint();
  if (!reduced.matches) await new Promise(done => setTimeout(done, 1300));
}

new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(canvas);
new ResizeObserver(paint).observe(canvas);
requestAnimationFrame(step);
