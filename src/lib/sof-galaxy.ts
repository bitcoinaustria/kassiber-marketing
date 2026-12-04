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

const chapter = [0, 0.156, 0.759, 0.916, 1];
const landings = [0, 0.244, 0.879, 0.993];
export async function startGalaxy(root: HTMLElement) {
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
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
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
  const report = root.querySelector<HTMLElement>(".sof-report")!;
  const mapStops = [...root.querySelectorAll<HTMLElement>(".doc-stop")];
  const transfer = root.querySelector<SVGSVGElement>(".transfer")!;
  const transferPath = transfer.querySelector("path")!;
  const labels = [...root.querySelectorAll<HTMLElement>(".stop-label")];
  const notes = labels.map((label) =>
    label.querySelector<HTMLElement>(".stop-note")!,
  );
  const checks = [...root.querySelectorAll<SVGSVGElement>(".hop-check")];
  const tabs = [...root.querySelectorAll<HTMLButtonElement>(".sof-tab")];
  const panels = [...root.querySelectorAll<HTMLElement>(".sof-caption")];
  const rules = tabs.map((tab) =>
    tab.querySelector<HTMLElement>(".tab-rule i")!,
  );
  let w = 1,
    h = 1,
    top = 0,
    runway = 1,
    pixelScale = 1,
    fieldScale = compact ? 0.34 : 0.32,
    detail = 1;
  let active = -1,
    previous = -1,
    lastTime = 0,
    slowTime = 0,
    frame = 0,
    visible = false,
    lost = false;
  let fieldKey = NaN;

  function select(index: number) {
    if (index === active) return;
    active = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(index === i));
      tab.tabIndex = index === i ? 0 : -1;
      panels[i].hidden = index !== i;
      rules[i].style.transform = i < index ? "scaleX(1)" : "scaleX(0)";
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
    pixelScale = Math.min(devicePixelRatio || 1, w < 701 ? 1.5 : 1.15);
    const cw = Math.round(w * pixelScale),
      ch = Math.round(h * pixelScale);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    // After the pullback the camera is fixed. Measure the page entrance once.
    const sale = project(nodes[0], camera(1, 6, w, h), w, h);
    const mobile = w <= 700;
    // The report lists purchase first, so Sale is the last row.
    const receivingStop = mapStops[mapStops.length - 1].getBoundingClientRect();
    const x = receivingStop.left + receivingStop.width / 2 - bounds.left;
    const y = receivingStop.top + receivingStop.height / 2 - bounds.top;
    transferPath.setAttribute(
      "d",
      `M${sale.x} ${sale.y} C${Math.min(w - 6, sale.x + 45)} ${sale.y + 32}, ${mobile ? Math.min(w - 6, x + 62) : x - 54} ${y + 4}, ${x} ${y}`,
    );
    fieldKey = NaN;
    previous = -1;
    lastTime = 0;
    wake();
  }
  function markStops(view: View, p: number, t: number, radius: number) {
    const overview = p >= 0.842,
      compact = w <= 700;
    labels.forEach((label, i) => {
      const near = Math.abs(t - i);
      const endpoint = stops[i].kind === "endpoint";
      const inFlight = p < 0.762 && near < (i === 4 ? 0.73 : 0.51);
      const show = inFlight || (overview && (w > 1120 || endpoint));
      if (!show) {
        if (label.style.visibility === "visible")
          label.style.visibility = "hidden";
        return;
      }
      const q = project(nodes[i], view, w, h);
      if (q.z < 0.5 || q.x < 0 || q.x > w || q.y < h * 0.07 || q.y > h * 0.87) {
        label.style.visibility = "hidden";
        return;
      }
      const note = "";
      let lift = 30;
      if (overview) {
        lift = i % 2 === 0 ? 17 : -19;
      } else if (i === 4) {
        lift = radius * 1.72 + 42;
      } else if (i === 1) {
        lift = 68;
      }
      if (notes[i].textContent !== note) notes[i].textContent = note;
      const x = Math.max(
        compact ? 54 : 69,
        Math.min(w - (compact ? 53 : 76), q.x),
      );
      label.style.visibility = "visible";
      label.style.transform = `translate3d(${x.toFixed(1)}px,${(q.y - lift).toFixed(1)}px,0) translate(-50%,-100%)`;
      label.classList.toggle("overview", overview);
    });
    checks.forEach((check, index) => {
      const i = index === 0 ? 1 : 4;
      const at = i === 1 ? 0.251 : 0.611;
      const amount = ramp(at, at + 0.012, p);
      const q = project(
        i === 4 && !overview ? route(4.53) : nodes[i],
        view,
        w,
        h,
      );
      const seen =
        (overview || Math.abs(t - i) < 0.48) &&
        amount > 0 &&
        q.z > 0.5 &&
        q.x > 0 &&
        q.x < w &&
        q.y > 55 &&
        q.y < h * 0.89;
      check.style.visibility = seen ? "visible" : "hidden";
      if (seen) {
        check.style.transform = `translate3d(${(q.x + (overview ? 3 : 6)).toFixed(1)}px,${(q.y - (overview ? 12 : i === 4 ? 33 : 27)).toFixed(1)}px,0) scale(${overview ? 0.39 : i === 4 ? 1 : 0.8})`;
        check.style.strokeDashoffset = String(1 - amount);
      }
    });
  }
  function draw(p: number, prev: number) {
    const t = travelled(p),
      view = camera(p, t, w, h);
    const near =
      ramp(0.445, 0.521, p) *
      (1 - 0.68 * ramp(0.609, 0.64, p)) *
      (1 - ramp(0.649, 0.691, p));
    const hold = ramp(0.516, 0.54, p) * (1 - ramp(0.566, 0.593, p));
    const outputContrast = ramp(0.52, 0.56, p) * (1 - ramp(0.633, 0.682, p));
    const review = ramp(0.756, 0.849, p);
    const hole = project(nodes[4], view, w, h);
    const radius = mix(
      Math.min(w * 0.124, (view.focal / Math.max(1, hole.z)) * 0.96),
      w <= 700 ? 3.5 : 5.0,
      ramp(0.639, 0.71, p),
    );
    const enter = ramp(0.325, 0.348, p) * (1 - ramp(0.352, 0.381, p));
    const leave = ramp(0.418, 0.439, p) * (1 - ramp(0.445, 0.477, p));
    const jump = enter - leave;
    const dim = mix(mix(1.12, 0.66, ramp(0.07, 0.18, p)), 0.39, review);
    const liquid = ramp(0.332, 0.365, p) * (1 - ramp(0.438, 0.475, p));
    // With a held camera, re-use the field. The optical distortion still
    // tracks the scroll position independently as the inputs fall in.
    const holding = (p >= 0.224 && p <= 0.291) || (p >= 0.534 && p <= 0.648);
    const key = p >= 0.849 ? 9 : holding ? 20 + t : p;
    const fieldChanged = key !== fieldKey;
    if (fieldChanged) {
      field.render(
        view,
        Math.max(1, Math.round(w * fieldScale)),
        Math.max(1, Math.round(h * fieldScale)),
        fieldScale,
        dim,
        detail,
        liquid,
        jump,
      );
      fieldKey = key;
    }
    let pulse = -1;
    if (p >= 0.26 && p < 0.298) pulse = 1 - ramp(0.26, 0.298, p);
    if (p >= 0.634 && p < 0.688) pulse = 4 * (1 - ramp(0.634, 0.688, p));
    if (p >= 0.748 && p < 0.902) pulse = 6 * (1 - ramp(0.748, 0.902, p));
    if (fieldChanged || p < 0.904 || prev < 0.904) {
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
        hole,
        fieldScale,
      );
    }
    if (p < 0.852 || prev < 0.852) markStops(view, p, t, radius);
    if (prev < 0.16 || p < 0.16) {
      const fade = ramp(0.047, 0.16, p);
      title.style.opacity = String(1 - fade);
      title.style.transform = `translateY(${-18 * fade}px)`;
    }
    if (p > 0.812 || prev > 0.812 || prev < 0) {
      const reveal = ramp(0.812, 0.874, p),
        ink = ramp(0.865, 0.936, p),
        seal = ramp(0.925, 0.974, p);
      report.style.visibility = reveal ? "visible" : "hidden";
      report.style.opacity = String(reveal);
      if (reveal > 0) {
        report.style.setProperty("--trace", ink.toFixed(3));
        report.style.setProperty("--export", seal.toFixed(3));
        report.classList.toggle("exported", seal > 0.55);
      }
      transfer.style.opacity = String(
        ramp(0.846, 0.868, p) * (1 - ramp(0.902, 0.934, p)) * 0.84,
      );
      transfer.style.setProperty("--draw", String(1 - ramp(0.846, 0.896, p)));
    }
    const index =
      p < chapter[1] ? 0 : p < chapter[2] ? 1 : p < chapter[3] ? 2 : 3;
    select(index);
    const filled = clamp(
      (p - chapter[index]) / (chapter[index + 1] - chapter[index]),
    );
    rules[index].style.transform =
      `scaleX(${(0.09 + 0.91 * filled).toFixed(3)})`;
  }
  function render(now: number) {
    frame = 0;
    const p = clamp((window.scrollY - top) / runway);
    // Sample the frame immediately after a draw. This excludes the time between
    // isolated wheel events from the adaptive quality decision.
    if (lastTime) {
      const dt = Math.min(80, now - lastTime);
      slowTime = Math.max(0, slowTime + (dt > 24 ? dt : -dt * 0.7));
      if (slowTime > 230 && detail > 0.48) {
        detail *= 0.68;
        fieldScale = Math.max(0.24, fieldScale * 0.84);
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
  function navigate(i: number, instant: boolean) {
    window.scrollTo({
      top: top + runway * landings[i],
      behavior: instant ? "instant" : "smooth",
    });
    if (instant) wake();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", (e) => navigate(i, e.detail === 0));
    tab.addEventListener("keydown", (e) => {
      const index = (
        {
          ArrowRight: (i + 1) % 4,
          ArrowLeft: (i + 3) % 4,
          Home: 0,
          End: 3,
        } as Record<string, number>
      )[e.key];
      if (index === undefined) return;
      e.preventDefault();
      tabs[index].focus({ preventScroll: true });
      navigate(index, true);
    });
  });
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
      report.removeAttribute("style");
      report.classList.remove("exported");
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
