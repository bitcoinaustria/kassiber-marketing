// The black hole from the app's proof screen, drawn the same way: figures
// fall in, nothing readable comes out, and once a proof holds the light breaks
// out and leaves the K. Every digit is hashed from a counter. Nothing here
// reads a file or a result.
//
// A port of crates/kassiber-desktop/src/shell/blackhole.rs in the Kassiber
// repository. How far light bends depends only on how close it passes, so one
// table serves every camera angle.

const { PI, sin, cos, hypot, atan2, sqrt, exp, floor, min, max } = Math;
const TAU = 2 * PI;

/** Cells the picture's own height covers. More columns only show more sky. */
const H = 100;
/** The hole's centre, in rows from the top. */
const CENTRE = 46;
export const ROWS = 104;

const D = 26, IMPACTS = 640, ANGLES = 360, MAX_IMPACT = 15;
const NEAR = 0.4, FAR = 0.093;
const RINGS = 97, RING = 256, PLANE = 300, LINES = 900;
const FALL = 9, PAIRS = 12, SOLID = 2;
const GONE = 0.8;
/** The ending no longer changes after this many seconds. */
export const SETTLED = 1.7;

const DIGITS = ["####.##.##.####", ".#.##..#..#.###", "###..#####..###", "###..####..####", "#.##.####..#..#",
  "####..###..####", "####..####.####", "###..#..#.#..#.", "####.#####.####", "####.####..####"];
/** The first letter of the wordmark: each row's runs as start and length. */
const K = [[2, 1, 6, 1], [1, 2, 6, 2], [0, 3, 6, 3], [0, 3, 6, 3], [0, 3, 6, 3], [0, 3, 5, 3], [0, 3, 4, 3], [0, 6],
  [0, 6], [0, 3, 4, 3], [0, 3, 5, 3], [0, 3, 6, 3], [0, 3, 6, 3], [0, 3, 6, 3], [0, 3, 6, 2], [0, 3, 6, 1]];
const INKS = [[0, 0, 0, 0], [0x3b, 0x13, 0x02, 255], [0xd9, 0x70, 0x0b, 255], [0xff, 0xc7, 0x7a, 255]];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

const hash = (a: number, b: number) => { const x = sin(a * 127.1 + b * 311.7) * 43758.547; return x - floor(x); };
const smooth = (a: number, b: number, x: number) => { x = min(max((x - a) / (b - a), 0), 1); return x * x * (3 - 2 * x); };
const wrap = (x: number, n: number) => x - floor(x / n) * n;

// What never changes: the light's paths and the disc's patterns.
const paths = new Float32Array(IMPACTS * ANGLES), glow = new Float32Array(IMPACTS), captured = new Uint8Array(IMPACTS);
const rings = new Float32Array(RINGS * RING), jitter = Float32Array.from({ length: 4096 }, (_, i) => hash(i, 7) * 0.9);
let prepared = false;

function prepare() {
  prepared = true;
  const steps = 6, h = 3 * PI / (ANGLES * steps);
  for (let i = 0; i < IMPACTS; i++) {
    const b = (i + 0.5) / IMPACTS * MAX_IMPACT;
    // u'' = -u + 1.5 u², the light path around a Schwarzschild hole of radius one.
    let u = 1 / D, slope = sqrt(max(1 / (b * b) - u * u + u * u * u, 0)), closest = u, end = -1;
    for (let a = 0; a < ANGLES; a++) {
      paths[i * ANGLES + a] = end < 0 ? u : end;
      for (let s = 0; s < steps && end < 0; s++) {
        slope += (1.5 * u * u - u) * h;
        u += slope * h;
        closest = max(closest, u);
        if (u > 0.98) end = 1;
        else if (u < 0.012 && slope < 0) end = 0;
      }
    }
    captured[i] = end === 1 ? 1 : 0;
    if (!captured[i]) glow[i] = 0.62 * exp(-(1 / closest - 1.5) * 2.6);
  }
  for (let r = 0; r < RINGS; r++) for (let n = 1; n < 9; n++) {
    const phase = hash(r * 0.37, n) * TAU, height = (hash(r, n + 20) - 0.3) / sqrt(n);
    for (let i = 0; i < RING; i++) rings[r * RING + i] += height * cos(i / RING * TAU * n + phase);
  }
}

function inverseRadius(b: number, angle: number) {
  const at = angle / (3 * PI) * ANGLES, row = b | 0, col = at | 0;
  if (col + 1 >= ANGLES) return 0;
  const fb = b - row, fa = at - col, o = row * ANGLES + col;
  return (paths[o] * (1 - fa) + paths[o + 1] * fa) * (1 - fb) + (paths[o + ANGLES] * (1 - fa) + paths[o + ANGLES + 1] * fa) * fb;
}

function streak(r: number, angle: number) {
  const at = min(max((r - 2.4) * 11, 0), RINGS - 2), ring = at | 0, turn = (wrap(angle / TAU, 1) * RING | 0) % RING;
  const a = rings[ring * RING + turn];
  return a + (rings[(ring + 1) * RING + turn] - a) * (at - ring);
}

const plane = new Float32Array(PLANE * PLANE);

/** Multiplication in a finite field, seen from above: every x joined to k·x. */
function layLines(t: number) {
  const hole = 0.26, k = 4.5 - 2.5 * cos(t * 0.044), scale = PLANE * 0.47, mid = PLANE / 2, edge = PLANE - 1;
  plane.fill(0);
  for (let i = 0; i < LINES; i++) {
    const x = i / LINES, other = wrap(x * k, 1) * TAU;
    const ax = cos(x * TAU), ay = sin(x * TAU), bx = cos(other), by = sin(other);
    const steps = max(hypot(ax - bx, ay - by) * scale * 0.62 | 0, 6);
    for (let j = 0; j < steps; j++) {
      const f = (j + jitter[(i * 61 + j) & 4095]) / steps, px = ax + (bx - ax) * f, py = ay + (by - ay) * f;
      const push = sqrt(1 - hole * hole + hole * hole / (px * px + py * py + 1e-9)) * scale;
      const sx = px * push + mid, sy = py * push + mid;
      if (sx < 0 || sx >= edge || sy < 0 || sy >= edge) continue;
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy, o = iy * PLANE + ix;
      plane[o] += (1 - fx) * (1 - fy);
      plane[o + 1] += fx * (1 - fy);
      plane[o + PLANE] += (1 - fx) * fy;
      plane[o + PLANE + 1] += fx * fy;
    }
  }
}

function sample(x: number, y: number) {
  if (x < 0 || x >= PLANE - 1 || y < 0 || y >= PLANE - 1) return 0;
  const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, o = iy * PLANE + ix;
  return (plane[o] * (1 - fx) + plane[o + 1] * fx) * (1 - fy) + (plane[o + PLANE] * (1 - fx) + plane[o + PLANE + 1] * fx) * fy;
}

/** Draws the moment `t`, `finale` seconds into the ending once a proof held. */
export function draw(canvas: HTMLCanvasElement, cols: number, t: number, finale?: number) {
  if (!prepared) prepare();
  if (canvas.width !== cols || canvas.height !== ROWS) {
    canvas.width = cols;
    canvas.height = ROWS;
  }
  const light = new Float32Array(cols * ROWS), shadow = new Uint8Array(cols * ROWS);

  // The camera keeps swinging, so the disc's far side rises and sinks.
  const tilt = 0.215 + 0.135 * sin(t * 0.42 - 0.6) + 0.03 * sin(t * 1.1), roll = -0.13 + 0.17 * sin(t * 0.29 + 0.5);
  const sinTilt = sin(tilt), cosTilt = cos(tilt), sinRoll = sin(roll), cosRoll = cos(roll);
  const span = 0.235 * (1 + 0.12 * sin(t * 0.34 + 2.2)) * (finale === undefined ? 1 : 1 - 0.35 * smooth(0, 0.8, finale));
  const pan = 0.05 * sin(t * 0.37);

  const project = (x: number, y: number, z: number) => {
    const behind = z * cosTilt - y * sinTilt, depth = D + behind;
    let a = x / depth, b = (y * cosTilt + z * sinTilt) / depth;
    if (behind > 0) {
      const p = hypot(a, b) + 1e-6, q = (p + sqrt(p * p + 8 * behind / (D * depth))) / 2;
      a *= q / p;
      b *= q / p;
    }
    return [((a * cosRoll + b * sinRoll) / span + pan) * H / 2 + cols / 2, CENTRE - (b * cosRoll - a * sinRoll) / span * H / 2];
  };
  const cell = (x: number, y: number) => {
    if (x < 0 || x >= cols || y < 0 || y >= ROWS) return -1;
    const k = floor(y) * cols + floor(x);
    return shadow[k] ? -1 : k;
  };

  if (finale === undefined || finale < GONE) {
    layLines(t);
    // The ring flashes as figures cross it, and a wave runs out through the disc.
    let flash = 0;
    const waves: number[][] = [];
    for (let i = 0; i < PAIRS; i++) {
      const since = wrap(t / FALL + i / PAIRS - 0.955, 1) * FALL;
      flash += exp(-since * 4.5);
      if (since < 2.6) waves.push([2.7 + since * 3.3, 0.55 * exp(-since * 1.25)]);
    }
    const spots = [[3.35, 0.4, 1.15], [4.7, 2.9, 1], [6.6, 5, 0.8]].map(([r, at, bright]) => [r, at + t * 7.2 / r ** 1.5, bright]);
    const orbit = -t * 0.16, spin = t * 0.3, mid = PLANE / 2;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < cols; x++) {
      const k = y * cols + x, a = (x + 0.5 - cols / 2) * 2 / H - pan, b = (CENTRE - y - 0.5) * 2 / H;
      const sx = (a * cosRoll - b * sinRoll) * span, sy = (a * sinRoll + b * cosRoll) * span;
      const q = hypot(sx, sy) + 1e-9, impact = D * q / sqrt(1 + q * q);
      const row = min(impact / MAX_IMPACT * IMPACTS, IMPACTS - 1.001), dx = sx / q, dy = sy / q;
      let v = impact < MAX_IMPACT ? glow[row | 0] * (1 + 0.55 * flash) : 0, through = 0.92, hit = false;
      // The ray's plane crosses the disc once, then again after every half turn.
      const first = atan2(sinTilt, -dy * cosTilt);
      for (let turn = 0; turn < 3; turn++) {
        const angle = first + turn * PI, u = inverseRadius(row, angle);
        if (u <= FAR || u >= NEAR || impact >= MAX_IMPACT) continue;
        const r = 1 / u, s = sin(angle), c = cos(angle);
        const along = atan2(s * dy * sinTilt - c * cosTilt, s * dx) + orbit;
        let e = smooth(2.55, 3.05, r) * smooth(10.6, 6.5, r) * (2.9 / r) ** 0.85 * 0.66
          * max(0.58 + 0.5 * streak(r, along + t * 7.2 / (r * sqrt(r))), 0.05);
        const g = r / 10.6 * PLANE * 0.47, lines = sample(mid + g * cos(along - spin), mid + g * sin(along - spin));
        if (lines > 0.7) e += smooth(2.5, 2.9, r) * sqrt(4.2 / r) * 1.2 * (1 - exp((0.7 - lines) * 0.46));
        for (const [sr, at, bright] of spots) {
          const d = (r - sr) / 0.42;
          if (d * d < 6) e += bright * exp(-d * d - wrap(along + at, TAU) * 1.25);
        }
        for (const [wr, bright] of waves) {
          const d = (r - wr) / 0.34;
          if (d * d < 6) e += bright * exp(-d * d);
        }
        // The side turning towards the camera is brighter.
        const shift = 1 + sqrt(0.5 * u * u * u) * impact * dx * cosTilt * 0.62;
        v += e / (shift * shift) * through;
        through *= 0.35;
        hit = true;
      }
      shadow[k] = captured[row | 0] && !hit ? 1 : 0;
      light[k] = 1.12 * (1 - exp(-v));
    }
    for (let i = 0; i < 260; i++) {
      const turn = hash(i, 1) * TAU - t * 0.096, lift = (hash(i, 2) - 0.5) * 1.5, z = sin(turn) * cos(lift);
      if (z < 0.2) continue;
      const [x, y] = project(cos(turn) * cos(lift) * 300, sin(lift) * 300, z * 300), k = cell(x, y);
      if (k >= 0) light[k] = max(light[k], 0.3 + 0.5 * hash(i, 3));
    }
  }

  if (finale === undefined) for (let i = 0; i < PAIRS * 2; i++) {
    const turn = t / FALL + (i >> 1) / PAIRS, r = 12.8 * (1 - wrap(turn, 1)) ** 0.62 + 1;
    if (r < 2.7) continue;
    const angle = (i % 2 ? PI : 0) + 0.55 + 3.4 * Math.log(14.1 / r) + t * 0.1;
    const digit = DIGITS[(hash(i + 3, floor(turn)) * 10 | 0) % 10];
    // Close to the hole a figure comes apart into the dots it was made of.
    const melt = smooth(5.4, 2.9, r);
    for (let j = 0; j < 15; j++) {
      if (digit[j] !== "#") continue;
      const at = angle + melt * hash(j, i) * 1.1, far = r + melt * (hash(i, j) - 0.5) * 0.7;
      const [x, y] = project(far * cos(at), 0, -far * sin(at));
      const k = cell(floor(x) + Math.round((j % 3 - 1) * (1 - melt)), floor(y) + Math.round(((j / 3 | 0) - 2) * (1 - melt)));
      if (k >= 0) light[k] = melt > 0.9 ? 1 : SOLID;
    }
  } else {
    // A proof holds: the light breaks out from behind the hole, the K stays.
    const open = smooth(0, 0.75, finale), fade = 1 - smooth(0.85, SETTLED, finale);
    const keep = 1 - smooth(0.45, GONE, finale), rest = 0.5 * smooth(0.8, SETTLED, finale);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < cols; x++) {
      const k = y * cols + x, a = (x + 0.5 - cols / 2) * 2 / H, b = (CENTRE - y - 0.5) * 2 / H, p = hypot(a, b), turn = atan2(b, a);
      const core = 1.5 * exp(-((p / (0.12 + 1.9 * open)) ** 2) * 1.3), rays = max(sin(turn * 9 + sin(turn * 3) * 1.7 + finale * 0.8), 0);
      const round = 1 - smooth(0.5, 0.96, hypot(a * 0.45, b));
      const v = (open * fade * (core + rays ** 6 * 0.8 * exp(-p * 0.9)) + rest * exp(-p * p * 3.2)) * round;
      light[k] = min(light[k] * keep + v, 1.4);
      if (v > 0.03 || keep < 0.5) shadow[k] = 0;
    }
    const size = 3, left = (cols - 9 * size) / 2 | 0, top = CENTRE - K.length * size / 2, part = (finale - 0.75) / 0.5;
    K.forEach((runs, y) => {
      for (let i = 0; i < runs.length; i += 2) for (let x = runs[i]; x < runs[i] + runs[i + 1]; x++) {
        if (hash(x, y + 5) >= part) continue;
        for (let row = 0; row < size; row++) {
          const at = (top + y * size + row) * cols + left + x * size;
          light.fill(SOLID, at, at + size);
        }
      }
    });
  }

  // Four inks through a 4×4 Bayer screen. The edges run out in the same screen.
  const context = canvas.getContext("2d")!, image = context.createImageData(cols, ROWS);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < cols; x++) {
    const k = y * cols + x, near = min(1, (x + 1) / 26, (cols - x) / 26, (y + 1) / 12, (ROWS - y) / 26);
    let ink = [250, 250, 250, 255];
    if (light[k] < SOLID) {
      const l = min(max(light[k], 0), 1) * 3 * near;
      ink = shadow[k] && light[k] < 0.02 ? [0, 0, 0, 255] : INKS[min((l | 0) + (BAYER[(y & 3) * 4 + (x & 3)] <= l % 1 ? 1 : 0), 3)];
    } else if (near < 0.5) continue;
    image.data.set(ink, k * 4);
  }
  context.putImageData(image, 0, 0);
}
