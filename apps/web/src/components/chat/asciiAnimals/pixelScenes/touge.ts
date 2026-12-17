import { frac, hash3 } from "../math";
import { markII, type Project } from "./driftCar";
import type { Grid, Ink, Point } from "./driftGrid";

function mountains(grid: Grid, s: number, horizon: number, turn: number) {
  const { cols, cw, ch } = grid;
  const peak = cols * (0.62 - 0.087 * turn);
  const moon = cols * (0.315 - 0.044 * turn);
  const r = Math.min(cols * 0.055, (horizon * 0.19 * ch) / cw);
  for (let i = 0; i < cols; i++) {
    const u = i / cols + 0.064 * turn;
    const dx = Math.abs(i - peak) / cols;
    const cone = horizon * (0.25 + 1.91 * Math.max(0.027, dx) ** 0.88 + 0.008 * Math.sin(i * 0.48));
    const ridge =
      horizon *
      (0.695 + 0.045 * Math.sin(u * 19) + 0.066 * Math.cos(u * 32) + 0.015 * Math.sin(i * 0.7));
    const hill =
      horizon * (0.82 + 0.068 * Math.cos(u * 19 + s * 0.04) + 0.025 * Math.cos(i * 0.72));
    for (let j = 0; j < horizon; j++) {
      const n = hash3(i, j, 7);
      const h = j / horizon;
      let ink: Ink = h < 0.28 ? "sky" : h < 0.48 ? "dusk" : h < 0.63 ? "mist" : "amber";
      if (h < 0.38 && n > 0.982) ink = n > 0.998 ? "chrome" : "steel";
      const d = Math.hypot(i - moon, ((j - horizon * 0.437) * ch) / cw) / r;
      if (d < 1) ink = h < 0.42 ? "cream" : "gold";
      else if (d < 1.38 && n > d - 0.55) ink = "copper";
      if (j >= cone) {
        const snow = h < 0.424 + 0.05 * Math.sin(i * 0.87) + 0.04 * n;
        ink = snow ? (i < peak ? "cream" : "steel") : i < peak ? "ridge" : "glass";
        if (!snow && n > 0.76) ink = "dusk";
      }
      if (j > ridge) ink = n > 0.7 ? "glass" : "shade";
      if (j > hill) ink = n > 0.95 ? "gold" : n > 0.83 ? "ember" : "cedar";
      grid.put(i, j, ink);
    }
  }
}

function cedar(grid: Grid, x: number, y: number, h: number, seed: number) {
  const w = (h * 0.245 * grid.ch) / grid.cw;
  grid.line("black", [x, y], [x, y - h]);
  for (let i = 0; i < 6; i++) {
    const top = y - h + i * h * 0.116;
    const width = w * (0.38 + i * 0.14);
    grid.face("cedar", [
      [x, top],
      [x - width, top + h * 0.31],
      [x + width, top + h * 0.31],
    ]);
    grid.line(seed % 2 ? "pine" : "shade", [x, top], [x - width, top + h * 0.31]);
  }
}

// Distance along the pass, heading in radians and elevation. The same
// centreline drives the camera, car, roadside objects and the turn signs.
const route = [
  [0, 0, 0],
  [32, 0.74, 4],
  [74, 0.87, 13],
  [104, -0.46, 15],
  [130, -0.81, 10],
  [163, 1.48, 1],
  [190, 1.61, -2],
  [212, 0.77, 2],
  [235, 1.31, 7],
  [271, -1.34, 14],
  [306, -1.49, 11],
  [355, -0.4, -1],
  [378, -1.12, -6],
  [412, 0.96, -9],
  [434, 1.26, -6],
  [469, 0.1, 1],
  [514, -0.85, -3],
  [550, 0, 0],
] as const;
function profile(distance: number, field: 1 | 2) {
  const at = distance - 550 * Math.floor(distance / 550);
  let i = 0;
  while (route[i + 1]![0] < at) i++;
  const [a, b] = [route[i]!, route[i + 1]!];
  const t = (at - a[0]) / (b[0] - a[0]);
  return a[field] + (b[field] - a[field]) * t * t * (3 - 2 * t);
}
const grade = (s: number) => (profile(s + 6, 2) - profile(s - 6, 2)) / 12;
const bend = (s: number) => Math.tanh((profile(s + 9, 1) - profile(s - 7, 1)) * 1.65);

function pass(grid: Grid, s: number, turn: number) {
  const { rows, cols, cw, ch } = grid;
  const elevation = profile(s, 2);
  const yaw = profile(s, 1);
  const slope = grade(s);
  const eye = rows * (0.365 + 0.5 * slope);
  const focal = Math.min(((rows * ch) / cw) * 1.12, cols * 1.12);
  const pitch = slope * 0.91;
  const horizon = Math.round(Math.min(rows * 0.59, Math.max(rows * 0.3, eye + rows * 0.084)));
  mountains(grid, s * 0.18, horizon, Math.sin(yaw));
  for (let j = horizon; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const n = hash3(i, j, 7);
      grid.put(i, j, n > 0.983 && j < rows * 0.58 ? "gold" : n > 0.64 ? "cedar" : "shade");
    }
  }

  let lateral = 0,
    z = 8.2;
  const pieces = [];
  for (let i = -5; i <= 108; i++) {
    const d = i - frac(s);
    const theta = Math.max(-1.51, Math.min(1.51, profile(s + d - 0.5, 1) - yaw));
    if (i > 0) {
      const length = i === 1 ? d : 1;
      lateral += length * Math.sin(theta);
      z += length * Math.cos(theta);
    }
    const depth = i <= 0 ? 8.2 + d : z;
    const rise = profile(s + d, 2) - elevation;
    const half = (4.25 * focal) / depth;
    const center = cols * 0.5 + (focal * (lateral * 1.14 - 0.65 * turn)) / depth;
    const y = rows * (0.258 + (4.11 - rise + pitch * d) / depth);
    const bank = -bend(s + d) * 0.052;
    const pt = (u: number, h = 0): Point => [
      center + u * half,
      y + ((u * bank - h) * half * cw) / ch,
    ];
    pieces.push({ pt, half, d });
    if (i > 14 && Math.abs(center - cols / 2) > cols * 0.74 + half) break;
  }
  for (let i = pieces.length - 2; i >= 0; i--) {
    const { pt, half, d } = pieces[i]!;
    const far = pieces[i + 1]!.pt;
    const along = Math.round(s + d);
    const strip = (ink: Ink, a: number, b: number, h = 0) =>
      grid.face(ink, [pt(a, h), pt(b, h), far(b, h), far(a, h)]);
    const sideTurn = bend(along);
    const left = pt(-1.12),
      right = pt(1.12);
    const base = Math.max(horizon, Math.max(left[1], right[1]) + half * 0.32);
    const slopeWidth = ((base - Math.min(left[1], right[1])) * ch) / cw;
    grid.face("cedar", [left, right, [right[0] + slopeWidth, base], [left[0] - slopeWidth, base]]);
    strip("cedar", -1.36, 1.36);
    strip("asphalt", -1, 1);
    strip("gold", -0.016, 0.016);
    for (const side of [-1, 1]) {
      strip("rubber", side * 0.94, side * 0.995);
      strip("steel", side * 0.915, side * 0.942);
      if (Math.abs(sideTurn) > 0.55 && frac(along / 21) < 0.46 && frac(along / 3) < 0.33)
        strip("wine", side * 0.03, side * 0.91);
      if (frac(along / 7) < 0.145) strip("chrome", side * 0.89, side * 0.94);
      const verge = pt(side);
      const top = pt(side, 0.18);
      const seed = Math.floor(along / 4);
      if (Math.floor((along + 1) / 4) !== seed) {
        const t = 1 - (along - 4 * seed) / 4;
        const u = t * 4;
        const point = (x: number, h: number): Point => {
          const a = pt(x, h),
            b = far(x, h);
          return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        };
        const tree = point(side * 1.33, 0);
        const n = hash3(seed, side, 7);
        if (n > (side < 0 ? 0.29 : 0.69))
          cedar(grid, tree[0], tree[1], ((half * cw) / ch) * (0.46 + n * 0.91), seed);
        if (side > 0 && seed % 16 === 4) {
          const post = (x: number, y: number) => point(1.48 + x, y);
          for (const k of [-1, 1])
            grid.face("paint", [
              post(0.225 * k, 0),
              post(0.266 * k, 0),
              post(0.244 * k, 0.72),
              post(0.21 * k, 0.72),
            ]);
          grid.line("red", post(-0.3, 0.55), post(0.3, 0.55));
          grid.face("paint", [
            post(-0.36, 0.74),
            post(0.36, 0.74),
            post(0.33, 0.68),
            post(-0.33, 0.68),
          ]);
          grid.line("black", post(-0.39, 0.76), post(0.39, 0.76));
        }
        grid.line("rail", verge, top);
        if (side * sideTurn < -0.47 && seed % 2 === 0) {
          const sign = (x: number, h: number) => point(side * (1.025 + x), 0.415 + h);
          grid.line("steel", sign(0, -0.4), sign(0, 0));
          grid.face("gold", [
            sign(-0.095, -0.1),
            sign(0.095, -0.1),
            sign(0.095, 0.1),
            sign(-0.095, 0.1),
          ]);
          for (const k of [-1, 1]) grid.line("black", sign(0.05, k * 0.073), sign(-0.052, 0));
        }
      }
      grid.face("rail", [pt(side, 0.092), top, far(side, 0.18), far(side, 0.092)]);
      grid.line(frac(along / 6) < 0.2 ? "hot" : "steel", top, far(side, 0.18));
    }
  }
}

type Smoke = { puff: (p: Point, r: number, power: number) => void; render: () => void };
export function touge(grid: Grid, s: number, boost: number, clouds: Smoke, belowComposer: boolean) {
  const { rows, cols, cw, ch } = grid;
  const distance = s * 3.35 + 6;
  const turn = bend(distance);
  const slide = bend(distance - 3);
  pass(grid, distance, turn);
  const scale =
    Math.min(cols / 7.7, (rows * ch) / cw / (belowComposer ? 6.7 : 5.36)) *
    (1 + 0.065 * Math.sin(s * 0.41) + boost * 0.064);
  const cx = cols * 0.5 - cols * 0.052 * slide;
  const cy =
    rows * ((belowComposer ? 0.865 : 0.788) + grade(distance) * 0.025 + 0.003 * Math.sin(s * 3));
  const yaw = Math.abs(slide) * (0.746 + 0.32 * slide * slide);
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  const sign = slide < 0 ? -1 : 1;
  const project: Project = (x, y, z) => {
    const depth = -x * cos + y * sin;
    const k = (scale * 9.6) / (9.6 - depth);
    const dx = sign * (y * cos + x * sin) * k;
    return [cx + dx, cy + ((k * (0.109 * depth - z * 1.079) + slide * 0.019 * dx) * cw) / ch];
  };
  for (const side of [-1, 1]) {
    const [x, y] = project(-1.31, side * 0.95, 0.08);
    for (let i = 0; i < 43; i++) {
      const age = frac(i / 43 + s * 0.32);
      const spread = age * scale;
      clouds.puff(
        [
          x + spread * (side * 1.55 - 0.92 * slide + 0.58 * Math.sin(i * 12 + age * 2)),
          y + (spread * (0.51 + 0.65 * Math.cos(i * 31 + age * 3)) * cw) / ch,
        ],
        scale * (0.22 + age * 0.63),
        (0.092 + Math.abs(slide) * 0.48 + boost * 0.31) * (1 - age) ** 1.37,
      );
    }
    const [tx, ty] = project(-2.55, 0.64 * side, 0.78);
    for (let i = 0; i < 24; i++) {
      const age = frac(i / 24 + s * 0.91);
      const rx = tx + (hash3(i, 1, 2) - 0.5) * scale * 0.41;
      const ry = ty + ((1.05 + age * 0.86) * scale * cw) / ch;
      grid.line(
        i % 3 ? "wine" : "red",
        [rx, ry],
        [rx - 0.17 * slide * scale, ry + (0.12 * scale * cw) / ch],
      );
    }
  }
  clouds.render();
  // Ease into opposite lock as the rear steps out and hold it while the slide settles.
  const steering = -yaw * (0.65 - 0.8 * (turn - slide) * sign);
  markII(grid, project, s * 3.4, yaw, steering, sign, Math.abs(slide) > 0.7);
}
