import type { Vec, View } from "./sof-field";

// The trace runs backwards from the sale to the original purchase.
type Stop = {
  name: string;
  kind: "endpoint" | "privacy" | "swap" | "move";
  world: [number, number, number];
};

export const stops: Stop[] = [
  { name: "Sale", kind: "endpoint", world: [14, -0.5, 4.1] },
  {
    name: "PayJoin",
    kind: "privacy",
    world: [9.5, 2.0, 1.7],
  },
  {
    name: "Cold storage",
    kind: "swap",
    world: [4.8, 3.95, -0.5],
  },
  {
    name: "Liquid savings",
    kind: "swap",
    world: [-0.4, 5.0, -2.9],
  },
  {
    name: "CoinJoin",
    kind: "privacy",
    world: [-6.0, 4.85, -4.9],
  },
  {
    name: "Exchange payout",
    kind: "move",
    world: [-11.2, 3.1, -6.6],
  },
  {
    name: "EUR purchase",
    kind: "endpoint",
    world: [-16.1, 0.1, -8.0],
  },
];

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (t: number) => Math.max(0, Math.min(1, t));
export function ramp(a: number, b: number, t: number) {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
}
export const blend = (a: Vec, b: Vec, t: number): Vec => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
export const offset = (a: Vec, b: Vec): Vec => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function unit([x, y, z]: Vec): Vec {
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
}
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export const nodes = stops.map((stop) => stop.world);
export function route(t: number): Vec {
  const i = Math.min(5, Math.floor(t)),
    u = t - i;
  const [a, b, c, d] = [
    nodes[Math.max(0, i - 1)],
    nodes[i],
    nodes[i + 1],
    nodes[Math.min(6, i + 2)],
  ];
  const coordinate = (k: number) =>
    0.5 *
    (2 * b[k] +
      (-a[k] + c[k]) * u +
      (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u +
      (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * u * u * u);
  return [coordinate(0), coordinate(1), coordinate(2)];
}

// Only the close camera resolves the slingshot and the last winding of the
// infalling thread. The static illustration uses the underlying spline.
export function flightRoute(t: number): Vec {
  const pos = route(t);
  if (t > 0.54 && t < 1.46) {
    const turn = ((t - 0.54) * Math.PI) / 0.92;
    pos[1] -= 0.77 * Math.sin(2 * turn) * Math.sin(turn) ** 2;
    pos[2] += 0.42 * Math.sin(turn * 2) * Math.sin(turn);
  }
  if (t > 3.38 && t < 4) {
    const angle = ramp(3.38, 4, t) * 4.85;
    const dx = pos[0] - nodes[4][0],
      dy = pos[1] - nodes[4][1];
    pos[0] = nodes[4][0] + dx * Math.cos(angle) - dy * Math.sin(angle);
    pos[1] =
      nodes[4][1] +
      dx * (0.65 * Math.sin(angle) + 0.2 * (Math.cos(angle) - 1)) +
      dy * Math.cos(angle);
  }
  return pos;
}

export const arrive = [0, 0.224, 0.347, 0.435, 0.534, 0.694, 0.748];
export const depart = [0.153, 0.291, 0.37, 0.455, 0.648, 0.694, 1];
export function travelled(p: number) {
  for (let i = 0; i < 6; i++)
    if (p < arrive[i + 1]) return i + ramp(depart[i], arrive[i + 1], p);
  return 6;
}

export function camera(p: number, t: number, w: number, h: number): View {
  const portrait = w <= 700,
    dive = ramp(0.048, 0.182, p),
    review = ramp(0.756, 0.849, p);
  const flank = portrait ? ramp(2, 2.26, t) * (1 - ramp(2.63, 3, t)) : 0;
  const approach = ramp(0.449, 0.515, p) * (1 - ramp(0.648, 0.708, p));
  const focus = blend(
    route(t - 0.22 * flank),
    nodes[4],
    (portrait ? 0.41 : 0.13) * approach,
  );
  const opening: Vec = [-1.5, -1.65, -13];
  const startEye: Vec = [
    8 - 5 * ramp(0, 0.15, p),
    34,
    portrait ? 44 : 38,
  ];
  const crossing = ramp(0.301, 0.39, p) * (1 - ramp(0.441, 0.506, p));
  const bank = Math.sin(t * 1.57 - 0.4);
  // Lean in while the camera dwells at a stop and ease out between stops.
  // The CoinJoin keeps its own framing so the whole disk stays in view.
  const nearest = Math.round(t),
    dwell =
      (1 - ramp(0.08, 0.5, Math.abs(t - nearest))) *
      (nearest === 4 ? 0 : 1) *
      (1 - approach);
  const zoom = 1 - (portrait ? 0.3 : 0.36) * dwell;
  const followEye = offset(
    focus,
    [
      2.65 + bank * 2.25 + crossing * 2.1 - 2.6 * approach,
      4.5 + 0.76 * Math.cos(t * 1.3) - crossing * 1.65 + 1.05 * approach,
      10.1 - bank * 1.2 - crossing * 0.8 + flank * 1.45,
    ].map((v) => v * zoom) as Vec,
  );
  const look = blend(opening, focus, dive);
  // Turn the final arc upright on phones. Reserve room for the heading
  // and both endpoint labels around the projected span of 1.056 focal lengths.
  const focal = portrait
    ? Math.min(w * 1.35, (h - 318) / 1.056)
    : Math.min((w - 128) / 1.035, h * 1.18);
  const finalEye: Vec = [0.5, 15.625, 23.5];
  const finalFocus: Vec = [-0.7, 1.9, -3.8];
  const eye = blend(blend(startEye, followEye, dive), finalEye, review);
  const aim = blend(look, finalFocus, review);
  const forward = unit([aim[0] - eye[0], aim[1] - eye[1], aim[2] - eye[2]]);
  const side = unit(cross(forward, [0, 1, 0])),
    vertical = cross(side, forward);
  const roll = mix(
    mix(0.19, 0.098 * Math.sin(t * 2.15) - 0.046 - 0.19 * crossing, dive),
    portrait ? 1.3 : -0.07,
    review,
  );
  const right = offset(
    side.map((v) => v * Math.cos(roll)) as Vec,
    vertical.map((v) => v * Math.sin(roll)) as Vec,
  );
  const up = cross(right, forward);
  return {
    eye,
    right,
    up,
    forward,
    cx: mix(
      mix(portrait ? 0.48 : 0.56, portrait ? 0.5 : 0.53 - 0.045 * bank, dive),
      portrait ? .5 : .5 - .0925 * focal / w,
      review,
    ),
    cy: mix(
      mix(portrait ? 0.54 : 0.51, 0.48 - crossing * 0.055 - approach * .055, dive),
      portrait ? .5 + (57 - .114 * focal) / h : .56 - .063 * focal / h,
      review,
    ),
    focal: mix(
      mix(Math.min(h * .82, w * (portrait ? 1.3 : .86)), h * (portrait ? .72 : .9), dive),
      focal,
      review,
    ),
  };
}

export function project(point: Vec, view: View, w: number, h: number) {
  const d: Vec = [
    point[0] - view.eye[0],
    point[1] - view.eye[1],
    point[2] - view.eye[2],
  ];
  const z = dot(d, view.forward),
    scale = view.focal / z;
  return {
    x: w * view.cx + dot(d, view.right) * scale,
    y: h * view.cy - dot(d, view.up) * scale,
    z,
  };
}
