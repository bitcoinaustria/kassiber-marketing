import { createField, type View } from "./sof-field";
import { createFilament } from "./sof-filament";
import { createEncounters } from "./sof-encounters";
import {
  camera,
  clamp,
  mix,
  nodes,
  project,
  ramp,
  route,
  stops,
  travelled,
} from "./sof-route";

// Give the wallet record a little extra time as the other outputs fade.
const timeline = [[0, 0], [.45, .51], [.52, .56], [.63, .61], [.78, .756], [1, .92]];
function phase(scroll: number) {
  const i = timeline.findIndex(([at]) => scroll <= at);
  if (i <= 0) return 0;
  const [a, from] = timeline[i - 1], [b, to] = timeline[i];
  return mix(from, to, (scroll - a) / (b - a));
}

export async function startGalaxy(root: HTMLElement, motion: MediaQueryList) {
  const stage = root.querySelector<HTMLElement>(".sof-stage")!;
  const canvas = root.querySelector<HTMLCanvasElement>(".dust")!;
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (!gl) {
    root.classList.remove("flight");
    return;
  }
  const disk = new Image();
  disk.src = "/sof-black-hole.webp";
  await disk.decode();
  const lowEnd =
    navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4;
  const compact = innerWidth < 701 || lowEnd;
  // These programs and static meshes are prepared just before the section.
  // Let an input/paint task run between batches, especially on slower CPUs.
  const yieldToPaint = () =>
    new Promise<void>((resolve) => setTimeout(resolve, 0));
  const field = createField(gl, compact);
  await yieldToPaint();
  const drawFilament = createFilament(gl, compact);
  await yieldToPaint();
  const drawEncounters = createEncounters(gl, disk);

  const title = root.querySelector<HTMLElement>(".sof-heading-wrap")!;
  const outputs = root.querySelector<SVGSVGElement>(".outputs")!;
  const arms = [...outputs.querySelectorAll(".output")].map(group => ({
    path: group.querySelector("path")!, tip: group.querySelector(".output-tip")!,
  }));
  const payoff = root.querySelector<HTMLElement>(".payoff")!;
  const disclosure = root.querySelector<HTMLElement>(".disclosure")!;
  const preview = root.querySelector<SVGSVGElement>(".route-preview")!;
  const previewPath = preview.querySelector("path")!;
  const samples = Array.from({ length: 49 }, (_, i) => route(i / 8));
  const markers = [...root.querySelectorAll<HTMLElement>(".waypoint")].map(el => ({
    el,
    label: el.querySelector<HTMLElement>(".stop-label")!,
    note: el.querySelector<HTMLElement>(".stop-note")!,
  }));
  const dates = [
    "Jul 2025 · €20,000", "Jun · Wallet record", "May · BTC received", "Apr · L-BTC received",
    "Mar 2025", "Feb · 0.25 BTC", "Feb 2025 · €10,000",
  ];
  let w = 1,
    h = 1,
    top = 0,
    runway = 1,
    pixelScale = 1,
    fieldScale = 1,
    detail = 1;
  let previous = -1,
    lastTime = 0,
    slowTime = 0,
    frame = 0,
    visible = false,
    lost = false;
  let fieldKey = NaN;

  // Project the numbered paths around the same lens as the accretion disk.
  function showOutputs(p: number, x: number, y: number, radius: number) {
    const appear = ramp(.524, .56, p);
    const alpha = appear * (1 - ramp(.634, .656, p));
    outputs.style.opacity = String(alpha);
    if (!alpha) return;
    const selected = ramp(.564, .588, p);
    outputs.style.setProperty("--selection", String(selected));
    const size = Math.min(w * .37, h * .21, radius * 2.8);
    const orbit = 2.6 + 1.05 * ramp(.52, .64, p);
    arms.forEach(({path, tip}, i) => {
      const a = orbit + (i - 2) * Math.PI * .4;
      const point = (r: number, t: number) =>
        [x + r * Math.cos(t), y + r * Math.sin(t) * .81];
      const start = point(radius * 1.3, a - 1.4);
      const mid = point(size * 1.05, a - .8);
      const end = point(size * (.72 + .28 * appear), a);
      path.setAttribute("d", `M${start} Q${mid} ${end}`);
      tip.setAttribute("transform", `translate(${end})`);
    });
  }

  function measure() {
    if (motion.matches || lost) return;
    const rect = root.getBoundingClientRect(),
      bounds = stage.getBoundingClientRect();
    top = rect.top + window.scrollY;
    runway = Math.max(1, rect.height - bounds.height);
    w = bounds.width;
    h = bounds.height;
    if (!w || !h) return;
    // Bound the full-screen lens pass and the procedural dust separately.
    // The labels and wallet outputs stay at native resolution.
    const area = w * h;
    pixelScale = Math.min(devicePixelRatio || 1, w <= 700 ? 1.25 : 1, Math.sqrt(1_250_000 / area));
    fieldScale = Math.min(compact ? .34 : .32, Math.sqrt(112_000 / area)) * Math.sqrt(detail);
    const cw = Math.round(w * pixelScale),
      ch = Math.round(h * pixelScale);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    fieldKey = NaN;
    previous = -1;
    lastTime = 0;
    wake();
  }
  function markStops(view: View, p: number, t: number, radius: number) {
    // The opening guide projects the same world coordinates as the flight.
    const guide = 1 - ramp(.045, .10, p);
    preview.style.opacity = String(.68 * guide);
    if (guide) {
      previewPath.setAttribute("d", samples.map((point, i) => {
        const { x, y } = project(point, view, w, h);
        return (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
      }).join(""));
    }

    const overview = p >= .842;
    const vertical = overview && w <= 700;
    markers.forEach(({el, label, note}, i) => {
      const current = !overview && p < .762 && Math.round(t) === i;
      const hint = !current && guide > 0;
      if (!(overview || current || hint)) {
        el.style.visibility = "hidden";
        return;
      }
      const q = project(nodes[i], view, w, h);
      if (q.z < .5 || q.x < 0 || q.x > w || q.y < 60 || q.y > h - 60) {
        el.style.visibility = "hidden";
        return;
      }
      const lens = current && i === 4;
      const endpoint = stops[i].kind === "endpoint";
      const side = vertical && !endpoint;
      el.classList.toggle("side", side);
      el.classList.toggle("left", side && i % 2 === 1);
      el.classList.toggle("overview", overview);
      el.classList.toggle("guide", hint);
      el.classList.toggle("lens", lens);
      const openingSale = current && i === 0;
      const below = vertical ? i === 0 : endpoint || i === 1 || i === 3;
      el.classList.toggle("below", openingSale || (overview && below));
      el.style.visibility = "visible";
      el.style.opacity = String(hint ? guide : overview ? ramp(.842, .852, p) : 1);
      el.style.transform = `translate3d(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px,0)`;
      if (hint) return;

      // Keep the pin exactly on the transaction, even if the text must move.
      const endpointInset = vertical ? 120 : 90;
      const inset = !overview ? 92 : endpoint ? endpointInset : 56;
      const shift = Math.max(inset, Math.min(w - inset, q.x)) - q.x;
      label.style.left = side ? "" : shift.toFixed(1) + "px";
      let lift = openingSale || overview ? 24 : 42;
      if (lens) lift = Math.min(w * .37, h * .21, radius * 2.8) * .81 + 23;
      else if (current && i === 1) lift = 64;
      else if (overview && endpoint && !vertical) lift = 36;
      el.style.setProperty("--lift", lift + "px");
      const date = overview && !endpoint ? "" : lens && p >= .565 ? "Your wallet · Output 3" : dates[i];
      if (note.textContent !== date) note.textContent = date;
    });
  }
  function draw(p: number, prev: number) {
    const t = travelled(p),
      view = camera(p, t, w, h);
    const near =
      ramp(0.445, 0.521, p) *
      (1 - 0.68 * ramp(0.609, 0.64, p)) *
      (1 - ramp(0.649, 0.691, p));
    const hold = ramp(0.516, 0.54, p) * (1 - ramp(0.54, 0.56, p));
    const outputContrast = ramp(0.52, 0.56, p) * (1 - ramp(0.633, 0.682, p));
    const hole = project(nodes[4], view, w, h);
    const radius = mix(
      Math.min(w * 0.124, (view.focal / Math.max(1, hole.z)) * 0.96),
      w <= 700 ? 3.5 : 5.0,
      ramp(0.639, 0.71, p),
    );
    const enter = ramp(0.325, 0.348, p) * (1 - ramp(0.352, 0.381, p));
    const leave = ramp(0.418, 0.439, p) * (1 - ramp(0.445, 0.477, p));
    const jump = enter - leave;
    const isolation = ramp(.817, .865, p);
    const dim = mix(mix(1.12, .68, ramp(.07, .18, p)), .14, isolation);
    const liquid = ramp(0.332, 0.365, p) * (1 - ramp(0.438, 0.475, p));
    // With a held camera, re-use the field. The optical distortion still
    // tracks the scroll position independently as the inputs fall in.
    const holding = (p >= 0.224 && p <= 0.291) || (p >= 0.534 && p <= 0.648);
    const key = p >= 0.898 ? 9 : holding ? 20 + t : p;
    const fieldChanged = key !== fieldKey;
    if (fieldChanged) {
      field.render(
        view,
        Math.max(1, Math.round(w * fieldScale)),
        Math.max(1, Math.round(h * fieldScale)),
        fieldScale,
        dim,
        liquid,
        jump,
      );
      fieldKey = key;
    }
    let pulse = -1;
    if (p >= 0.26 && p < 0.298) pulse = 1 - ramp(0.26, 0.298, p);
    if (p >= 0.634 && p < 0.688) pulse = 4 * (1 - ramp(0.634, 0.688, p));
    if (p >= .345 && p < .445) pulse = 2 * (1 - ramp(.345, .445, p));
    if (p >= .81 && p < .915) pulse = 6 * (1 - ramp(.81, .915, p));
    // While the five SVG outputs move, the lens and camera are stationary.
    // Keep the last composited WebGL frame, as we do for the final route.
    const walletHeld = p >= .56 && p <= .61 && prev >= .56 && prev <= .61;
    if (fieldChanged || (!walletHeld && (p < .916 || prev < .916))) {
      const orbit = 0.3 + 6.6 * ramp(0.174, 0.306, p);
      field.display(
        canvas.width,
        canvas.height,
        hole.x / w,
        1 - hole.y / h,
        (radius * 1.65) / h,
        near,
        1 - 0.52 * hold - 0.31 * outputContrast,
      );
      field.stars(view, pixelScale, dim * (1 - near), detail);
      drawFilament(
        view,
        canvas.width,
        canvas.height,
        pixelScale,
        t,
        p,
        pulse,
        orbit,
      );
      drawEncounters(
        view,
        canvas.width,
        canvas.height,
        pixelScale,
        p,
        radius,
        orbit,
        fieldScale,
      );
    }
    if (p < .66 || prev < .66) showOutputs(p, hole.x, hole.y, radius);
    if (p < .9 || prev < .9) markStops(view, p, t, radius);
    if (prev < 0.16 || p < 0.16) {
      const fade = ramp(0.047, 0.16, p);
      title.style.opacity = String(1 - fade);
      title.style.transform = `translateY(${-18 * fade}px)`;
    }
    if (p > .81 || prev > .81 || prev < 0) {
      payoff.style.opacity = String(ramp(.823, .861, p));
      disclosure.style.opacity = String(ramp(.858, .898, p));
    }
  }
  function render(now: number) {
    frame = 0;
    const p = phase(clamp((window.scrollY - top) / runway));
    // Sample the frame immediately after a draw. This excludes the time between
    // isolated wheel events from the adaptive quality decision.
    if (lastTime) {
      const dt = Math.min(80, now - lastTime);
      slowTime = Math.max(0, slowTime + (dt > 24 ? dt : -dt * 0.7));
      if (slowTime > 230 && detail > 0.48) {
        detail *= 0.68;
        fieldScale *= Math.sqrt(.68);
        slowTime = 0;
        fieldKey = NaN;
      }
    }
    if (p === previous) {
      lastTime = 0;
      return;
    }
    lastTime = now;
    draw(p, previous);
    previous = p;
    wake();
  }
  function wake() {
    if (!frame && visible && !document.hidden && !motion.matches && !lost)
      frame = requestAnimationFrame(render);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }
  function switchMode() {
    stop();
    root.classList.toggle("flight", !motion.matches && !lost);
    if (motion.matches || lost) {
      title.removeAttribute("style");
    } else measure();
  }
  canvas.addEventListener("webglcontextlost", () => {
    lost = true;
    switchMode();
  });
  motion.addEventListener("change", switchMode);
  window.addEventListener("scroll", wake, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else wake();
  });
  const resize = new ResizeObserver(measure);
  resize.observe(stage);
  resize.observe(document.body);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) measure();
    else stop();
  }).observe(stage);
  root.classList.add("ready");
  switchMode();
}
