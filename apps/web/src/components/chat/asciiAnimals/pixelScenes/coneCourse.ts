import { angleDiff, clamp, lerp, TAU } from "../math";
import type { Grid, Point } from "./driftGrid";
// Sample by distance so the tight turns don't stall at the ends of the screen.
function route(grid: Grid) {
  const { cols, rows, ch, cw } = grid;
  const height = (rows * ch) / cw;
  const unit = Math.min(cols / 17, height / 25);
  const pad = unit * 3.1;
  const path: Point[] = [];
  const bends = [
    [0.46, 0.52, 0.66, 0.05, 1, 0.03, 1, 0.39],
    [1, 0.39, 1, 0.85, 0.56, 1, 0.61, 0.55],
    [0.61, 0.55, 0.66, 0.1, 1, 0.21, 0.79, 0.69],
    [0.79, 0.69, 0.58, 1.17, 0.08, 1.05, 0.02, 0.7],
    [0.02, 0.7, -0.04, 0.35, 0.29, 0.07, 0.5, 0.42],
    [0.5, 0.42, 0.71, 0.77, 0.97, 1.08, 0.98, 0.68],
    [0.98, 0.68, 0.99, 0.28, 0.61, 0.02, 0.29, 0.02],
    [0.29, 0.02, -0.03, 0.02, -0.04, 0.55, 0.13, 0.78],
    [0.13, 0.78, 0.3, 1.01, 0.49, 0.59, 0.29, 0.37],
    [0.29, 0.37, 0.09, 0.15, 0.02, 0.82, 0.21, 0.85],
    [0.21, 0.85, 0.4, 0.88, 0.37, 0.73, 0.46, 0.52],
  ] as const;
  const step = Math.min(Math.hypot(cols, height) / 1200, unit * 0.041);
  let carry = 0,
    px = 0,
    py = 0;
  for (const [x0, y0, x1, y1, x2, y2, x3, y3] of bends) {
    for (let i = 0; i <= 120; i++) {
      const t = i / 120,
        v = 1 - t;
      const x =
        pad +
        (cols - pad * 2) *
          (v * v * v * x0 + 3 * t * v * v * x1 + 3 * t * t * v * x2 + t * t * t * x3);
      const y =
        pad +
        (height - pad * 2) *
          (v * v * v * y0 + 3 * t * v * v * y1 + 3 * t * t * v * y2 + t * t * t * y3);
      if (i) {
        const dist = Math.hypot(x - px, y - py);
        for (; carry < dist; carry += step)
          path.push([px + ((x - px) * carry) / dist, py + ((y - py) * carry) / dist]);
        carry -= dist;
      }
      px = x;
      py = y;
    }
  }
  return { path, unit, step, height, cols };
}

type Course = ReturnType<typeof route>;
type Pose = { x: number; y: number; heading: number; slip: number };

type Anchor = { p: Point; heading: number; index: number };

function direction(a: Point, b: Point) {
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

function anchor(path: Point[], index: number): Anchor {
  const sample = (delta: number) => path[(index + path.length + delta) % path.length]!;
  return { p: sample(0), heading: direction(sample(-6), sample(6)), index };
}

// Both ends of the bridge are tangent to the existing curves. Reject
// hooks and prefer a wide entry over the shortest way to the cone.
function bridge(course: Course, a: Anchor, b: Anchor, cone?: Point) {
  const { unit, cols, height } = course;
  const [x, y] = a.p,
    [u, v] = b.p;
  const d = Math.hypot(u - x, v - y);
  const h = direction(a.p, b.p);
  const start = Math.abs(angleDiff(a.heading, h)),
    end = Math.abs(angleDiff(h, b.heading));
  if (d < unit * 2 || start > 1.92 || end > 1.92) return;
  const lead = d * (0.34 + 0.07 * Math.max(start, end));
  const ax = lead * Math.cos(a.heading),
    ay = lead * Math.sin(a.heading);
  const bx = lead * Math.cos(b.heading),
    by = lead * Math.sin(b.heading);
  const sample = (t: number): Point => {
    const f = t * t * (3 - 2 * t),
      k = 3 * t * (1 - t);
    return [
      lerp(x, u, f) + k * ((1 - t) * ax - t * bx),
      lerp(y, v, f) + k * ((1 - t) * ay - t * by),
    ];
  };
  let score = (d / unit) * 0.29 + (start + end) * 1.5;
  let previous = a.p,
    heading = a.heading;
  for (let i = 1; i <= 16; i++) {
    const p = sample(i / 16);
    const edge = Math.min(p[0], p[1], cols - p[0], height - p[1]) / unit;
    if (edge < 2.4) return;
    const angle = direction(previous, p);
    const turn = Math.abs(angleDiff(heading, angle));
    const distance = Math.hypot(p[0] - previous[0], p[1] - previous[1]) / unit;
    score += (turn * turn * 5) / Math.max(0.05, distance);
    if (cone) score += Math.max(0, 4 - Math.hypot(p[0] - cone[0], p[1] - cone[1]) / unit) * 14;
    previous = p;
    heading = angle;
  }
  return { sample, score, a, b };
}

type Bridge = NonNullable<ReturnType<typeof bridge>>;

function append(points: Point[], curve: Bridge, step: number) {
  let last = curve.a.p;
  let carry = step;
  for (let i = 1; i <= 96; i++) {
    const p = curve.sample(i / 96);
    const d = Math.hypot(p[0] - last[0], p[1] - last[1]);
    for (; carry < d; carry += step)
      points.push([lerp(last[0], p[0], carry / d), lerp(last[1], p[1], carry / d)]);
    carry -= d;
    last = p;
  }
  if (carry > step * 0.5) points.pop();
  points.push(curve.b.p);
}

function exits(course: Course) {
  const anchors: Anchor[] = [];
  for (let i = 0; i < course.path.length; i += Math.ceil(course.path.length / 56))
    anchors.push(anchor(course.path, i));
  return anchors;
}

function returnPath(course: Course, from: Anchor, targets: Anchor[], cone?: Point) {
  let best: Bridge | undefined;
  for (const target of targets) {
    const candidate = bridge(course, from, target, cone);
    if (candidate && (!best || candidate.score < best.score)) best = candidate;
  }
  return best;
}

function detour(course: Course, index: number, cone: Point) {
  const { path, unit, step, cols, height } = course;
  const room = Math.min(cone[0], cone[1], cols - cone[0], height - cone[1]) / unit;
  const radius = (room < 6.45 ? 5.45 : Math.min(5.1, room - 2.61)) * unit;
  const count = 32;
  const angles = Array.from({ length: count }, (_, i) => (i * TAU) / count);
  const circle = (a: number): Point => [
    cone[0] + radius * Math.cos(a),
    cone[1] + radius * Math.sin(a),
  ];
  const fits = angles.map((a) => {
    const [x, y] = circle(a);
    return Math.min(x, y, cols - x, height - y) > 2.58 * unit;
  });
  // Keep the current line for at least three quarters of a second. Only
  // start easing out earlier if that line runs straight through the cone.
  const entries = [];
  let nearest = Infinity;
  for (let i = 1; i <= 756; i++) {
    const [x, y] = path[(index + i) % path.length]!;
    if (i > 132) nearest = Math.min(nearest, Math.hypot(x - cone[0], y - cone[1]) / unit);
    if (i >= 148 && (i - 148) % 32 === 0) {
      const risk = Math.max(0, 3.65 - nearest);
      entries.push({
        from: anchor(path, index + i),
        cost: i * 0.018 + risk * 58 + Math.max(0, 244 - i) * 0.34,
      });
    }
  }
  const targets = exits(course);
  let best:
    | { entry: Bridge; exit: Bridge; score: number; angle: number; sweep: number }
    | undefined;
  for (const sign of [-1, 1]) {
    const orbit = angles.map((a, i) => ({
      p: circle(a),
      heading: a + (sign * Math.PI) / 2,
      index: i,
    }));
    const departures = orbit.map((p, i) =>
      fits[i] ? returnPath(course, p, targets, cone) : undefined,
    );
    for (const start of orbit) {
      if (!fits[start.index]) continue;
      let entry: Bridge | undefined;
      let cost = Infinity;
      for (const { from, cost: wait } of entries) {
        const candidate = bridge(course, from, start, cone);
        if (!candidate) continue;
        const score = candidate.score + wait;
        if (score < cost) {
          entry = candidate;
          cost = score;
        }
      }
      if (!entry) continue;
      for (let n = 1; n <= count * 1.5; n++) {
        const j = (start.index + sign * n + count * 2) % count;
        if (!fits[j]) break;
        const exit = departures[j];
        if (!exit) continue;
        const score =
          cost +
          exit.score * 0.62 +
          Math.max(0, count + 3 - n) * 2.8 +
          Math.max(0, n - count - 3) * 0.26;
        if (!best || score < best.score)
          best = {
            entry,
            exit,
            score,
            angle: angles[start.index]!,
            sweep: (sign * n * TAU) / count,
          };
      }
    }
  }
  if (!best) return;
  const { entry, exit, angle, sweep } = best;
  const points: Point[] = [];
  for (let i = index + 1; i <= entry.a.index; i++) points.push(path[i % path.length]!);
  append(points, entry, step);
  const steps = Math.ceil((radius * Math.abs(sweep)) / step);
  for (let i = 1; i <= steps; i++) points.push(circle(angle + (sweep * i) / steps));
  const done = points.length;
  append(points, exit, step);
  return { points, done, resume: exit.b.index };
}

export function driver(grid: Grid, frame = 0) {
  const course = route(grid);
  const { unit, path, step, height, cols } = course;
  const cones: Point[] = [];
  let index = frame % path.length,
    head = 0;
  let plan: ReturnType<typeof detour>;
  let next = 0,
    retry = 0;
  const history: Pose[] = [];
  const at = (age: number) => history[(head + history.length - age) % history.length]!;
  function ahead(n: number): Point {
    if (plan && next + n <= plan.points.length) return plan.points[next + n - 1]!;
    const i = plan ? plan.resume + next + n - plan.points.length : index + n;
    return path[(i + path.length) % path.length]!;
  }
  const span = Math.round(unit / step);
  let yawRate = 0;
  function pose(p: Point, behind: Point, prior?: Pose): Pose {
    const tangent = direction(behind, ahead(Math.round(span * 0.68)));
    const near = direction(p, ahead(span));
    const far = direction(ahead(span), ahead(span * 4));
    const curvature = angleDiff(near, far);
    const target = 1.08 * Math.tanh(curvature * 4.2);
    let slip = target;
    if (prior) {
      const yaw = prior.heading + prior.slip;
      const desired = tangent + target + clamp(curvature * 0.13, -0.17, 0.17);
      const rate = clamp(angleDiff(yaw, desired) * 0.039, -0.013, 0.013);
      yawRate += clamp((rate - yawRate) * 0.13, -0.00042, 0.00042);
      slip = angleDiff(tangent, yaw + yawRate);
    }
    return { x: p[0], y: p[1], heading: tangent, slip };
  }
  for (let i = 0; i < 512; i++) {
    index = (frame + path.length - 511 + i) % path.length;
    history[(i + 1) % 512] = pose(path[index]!, ahead(-Math.round(span * 0.68)));
  }
  function advance() {
    if (!plan && cones[0] && head >= retry) {
      plan = detour(course, index, cones[0]);
      retry = head + 105;
    }
    const p = ahead(1);
    if (plan) {
      next++;
      if (next === plan.done) cones.shift();
      if (next === plan.points.length) {
        index = plan.resume;
        plan = undefined;
        next = 0;
      }
    } else index = (index + 1) % path.length;
    const past = at(Math.round(span * 0.68) - 1);
    const current = pose(p, [past.x, past.y], at(0));
    history[++head % history.length] = current;
  }
  function rejoin() {
    const { x, y, heading } = at(0);
    const exit = returnPath(course, { p: [x, y], heading, index }, exits(course));
    if (!exit) return;
    const points: Point[] = [];
    append(points, exit, step);
    plan = { points, done: 0, resume: exit.b.index };
    next = 0;
  }
  return {
    unit,
    cones,
    at,
    restore(previous: (age: number) => Pose, scaleX: number, scaleY: number) {
      for (let age = 0; age < history.length; age++) {
        const p = previous(age);
        Object.assign(at(age), p, { x: p.x * scaleX, y: p.y * scaleY });
      }
      rejoin();
    },
    run(until: number) {
      while (head + frame < until) advance();
    },
    add(x: number, y: number) {
      const px = clamp(x * cols, unit, cols - unit),
        py = clamp(y * height, unit, height - unit);
      const existing = cones.findIndex(([u, v]) => Math.hypot(px - u, py - v) < unit * 1.35);
      if (existing < 0) cones.push([px, py]);
      else {
        cones.splice(existing, 1);
        if (existing === 0 && plan && next < plan.done) {
          plan.done = 0;
          rejoin();
        }
      }
      retry = 0;
    },
  };
}
