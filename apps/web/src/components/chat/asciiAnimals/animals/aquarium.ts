import { SHARED_TUNING, type Animal, type Creature, type Flock } from "../flock";
import { ink, INK_DARK, INK_SHIMMER, type RGB } from "../ink";
import { TAU, clamp, frac, hash3, rand } from "../math";
import type { Pen } from "../renderer";

interface Fish extends Creature {
  phase: number;
  direction: number;
  kind: number;
  nextBite: number;
}

interface Flake {
  x: number;
  y: number;
  vx: number;
  fall: number;
  born: number;
  fish: Fish;
}

const feed = new WeakMap<Flock<Fish>, Flake[]>();

function dropFood(x: number, y: number, flock: Flock<Fish>) {
  const distance = (c: Fish) => (c.x - x) ** 2 + (c.y - y) ** 2;
  const school = [...flock.creatures].sort((a, b) => distance(a) - distance(b)).slice(0, 3);
  if (!school.length) return;
  const flakes = feed.get(flock) ?? [];
  for (let i = 0; i < 8; i++) {
    const side = i / 7 - 0.5;
    flakes.push({
      x: x + side * 40,
      y: y + rand(-14, 14),
      vx: side * rand(90, 160),
      fall: rand(9, 27),
      born: flock.time,
      fish: school[i % school.length]!,
    });
  }
  if (flakes.length > 40) flakes.splice(0, flakes.length - 40);
  feed.set(flock, flakes);
  flock.events.push({ x, y, radius: 4, amount: 0.9 });
}

function chaseFood(c: Fish, flock: Flock<Fish>, dt: number) {
  const flakes = feed.get(flock);
  if (!flakes?.length || flock.time < c.nextBite) return false;
  const i = flakes.findIndex((f) => f.fish === c);
  if (i < 0) return false;
  const f = flakes[i]!;
  const dx = f.x - c.x;
  const dy = f.y - c.y;
  const nose = 0.39 * c.span;
  if (Math.abs(dx) > 0.25 * nose) c.direction = Math.sign(dx);
  const angle = clamp(Math.atan2(dy, Math.abs(dx)), -1.02, 1.02) * c.direction;
  c.heading += (angle - c.heading) * dt * 7;
  const mx = dx - nose * c.direction * Math.cos(c.heading);
  const my = dy - nose * c.direction * Math.sin(c.heading);
  const d = Math.hypot(mx, my);
  c.phase += dt * 6;
  flock.begin();
  flock.steer(c, Math.atan2(my, mx), Math.min(205, d * 5.5), 10);
  flock.move(c, dt, 215);
  if (d < Math.max(10, c.span * 0.095) && flock.time - f.born > 0.28) {
    flakes.splice(i, 1);
    c.nextBite = flock.time + 0.18;
    flock.events.push({ x: f.x, y: f.y, radius: 2, amount: 1.6 });
  }
  return true;
}

const dark: RGB = [17, 26, 66];
const white: RGB = [255, 249, 218];
const gold: RGB = [255, 202, 39];
const reef: { body: RGB; fin: RGB; height: number }[] = [
  { body: [255, 106, 23], fin: [255, 164, 40], height: 0.19 },
  { body: [32, 126, 255], fin: gold, height: 0.225 },
  { body: [255, 56, 131], fin: [255, 121, 177], height: 0.14 },
  { body: gold, fin: [255, 142, 20], height: 0.265 },
  { body: [12, 228, 201], fin: [118, 93, 255], height: 0.17 },
];

function drawFish(c: Fish, pen: Pen) {
  const { body, fin, height } = reef[c.kind]!;
  const stroke = Math.sin(c.phase);
  const fan = 0.85 + 0.15 * Math.cos(c.phase);
  const out = pen.ink;
  pen.shape(c, 0.65, (u, v) => {
    const x = u * c.direction;
    const y = v - Math.min(0, x) ** 2 * stroke * 0.35;
    const a = Math.abs(y);
    const flank = a / height;
    const tail = -x - 0.23;
    if (
      tail > 0 &&
      tail < (c.kind === 2 ? 0.33 : 0.27) &&
      a < (0.045 + tail * (c.kind === 2 ? 0.85 : 0.58)) * fan
    ) {
      if (c.kind !== 2 && tail > 0.17 + a * 0.7) return false;
      if (c.kind === 2 && Math.sin(22 * y + stroke + tail * 9) > 0.3) return ink(out, 172, 65, 252);
      return ink(out, ...fin, INK_SHIMMER, "/:=");
    }
    const edge = ((x - 0.055) / 0.36) ** 2 + flank ** 2;
    if (edge > 1) {
      if (
        Math.abs(x + 0.23 * flank - 0.16) + flank * 0.21 < (c.kind === 3 ? 0.38 : 0.29) &&
        (y < 0 || c.kind === 3)
      ) {
        return ink(out, ...fin, INK_SHIMMER, "=/");
      }
      return false;
    }
    if (c.kind === 0) {
      const band = Math.abs(
        x - 0.03 * Math.cos(y * 17) - 0.18 * Math.round((x - 0.03 * Math.cos(y * 17)) / 0.18),
      );
      if (x < 0.26 && band < 0.057)
        return band < 0.033 ? ink(out, ...white) : ink(out, ...dark, INK_DARK);
    } else if (c.kind === 1) {
      if (x < 0.22 && (y < -0.07 || Math.abs(y + 0.08 - x * 0.38) < 0.034))
        return ink(out, ...dark, INK_DARK);
      if (x < -0.15 && a < -x - 0.14) return ink(out, ...gold);
    } else if (c.kind === 2 && Math.abs(y + 0.028) < 0.037) {
      return ink(out, 99, 242, 255);
    } else if (c.kind === 3 && Math.abs(x + y * 0.18) < 0.155 && Math.abs(x + y * 0.18) > 0.052) {
      return ink(out, ...dark, INK_DARK);
    } else if (c.kind === 4 && x < 0.19 && Math.cos(38 * x + 7 * a) > 0.35) {
      return ink(out, 44, 113, 236);
    }
    if (y > 0 && edge > 0.69) return ink(out, ...white, 0, ".:");
    return ink(out, ...body, INK_SHIMMER);
  });
  const eye = pen.toWorld(c, 0.286 * c.direction, -0.04, { x: 0, y: 0 });
  pen.spot(eye.x, eye.y, "o", white, dark, c.depth);
}

function water({ width, height, time }: Flock<Fish>, pen: Pen) {
  const blue: RGB = pen.theme === "dark" ? [79, 205, 255] : [16, 105, 166];
  for (let i = 0; i < width / 16; i++) {
    const rise = frac(hash3(i, 3, 7) + time * (0.046 + hash3(i, 5, 1) * 0.073));
    const x =
      (hash3(i % 7, 1, 7) * width + 14 * Math.sin(i + rise * 19) + hash3(i, 8, 7) * 32) % width;
    pen.dot(x, height * (1 - rise), i % 3 === 0 ? "o" : ".", blue, 1, 0.22 + 0.52 * rise);
  }
  for (let i = 0; i < width / 18; i++) {
    const base = hash3(i, 5, 7) * width;
    const length = height * (0.045 + hash3(i, 9, 3) * 0.18);
    const green: RGB = i % 2 ? [21, 174, 138] : [27, 128, 132];
    for (let j = 0; j < length; j += pen.ch) {
      const bend = Math.sin(i + time * 1.4 + j * 0.064);
      const x = base + j * 0.2 * bend;
      const y = height - j - pen.ch / 2;
      pen.dot(x, y, bend > 0 ? "/" : "\\", green, 1, 0.28);
      pen.dot(
        x + ((j / pen.ch) % 2 ? 1 : -1) * pen.cw,
        y,
        (j / pen.ch) % 2 ? ">" : "<",
        green,
        1,
        0.48,
      );
    }
  }
}

export const aquarium: Animal<Fish> = {
  key: "aquarium",
  swatch: [255, 134, 31],
  defaults: {
    ...SHARED_TUNING,
    direction: 0,
    farthest: 0.65,
    detail: 1.55,
    fog: 0.46,
    shimmer: 0.14,
    sparkle: 0.024,
  },
  area: 54000,
  max: 30,
  speed: 58,
  scale: 1.17,
  trail: { dark: [81, 217, 248], light: [30, 122, 168] },
  create: (c) => ({
    ...c,
    phase: rand(0, TAU),
    direction: c.id % 2 ? 1 : -1,
    kind: (c.id - 1) % reef.length,
    nextBite: 0,
  }),
  tap: dropFood,
  prepare(flock, dt) {
    const flakes = feed.get(flock);
    if (!flakes) return;
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i]!;
      if (flock.time - f.born > 12 || f.fish.gone) {
        flakes.splice(i, 1);
        continue;
      }
      f.vx *= Math.exp(-1.6 * dt);
      f.x = clamp(f.x + dt * (f.vx + 6 * Math.sin(f.fall + flock.time * 2)), 6, flock.width - 6);
      f.y = clamp(f.y + dt * f.fall, 6, flock.height - 8);
    }
  },
  enter(c, flock) {
    if (flock.target === 1) return;
    c.x = flock.width * (0.08 + 0.84 * frac(c.id * 0.754878));
    c.y = flock.height * (0.12 + 0.72 * frac(c.id * 0.56984));
    c.vx = c.direction * flock.cruise(c);
  },
  update(c, flock, dt) {
    const speed = flock.cruise(c) * (1 + c.bias * 0.28);
    c.phase += dt * (5.5 + c.bias);
    if (chaseFood(c, flock, dt)) return;
    const drift = Math.sin(c.id + flock.time * 0.91);
    const acc = flock.begin();
    flock.steer(c, c.direction > 0 ? 0 : Math.PI, speed, 2.4);
    acc.y +=
      drift * 52 +
      Math.max(0, flock.height * 0.14 - c.y) * 2 -
      Math.max(0, c.y - flock.height * 0.79) * 2;
    flock.separate(c, 165, 0.37);
    flock.move(c, dt, speed * 1.6);
    c.heading += (c.direction * (0.16 * drift + Math.sin(c.phase) * 0.036) - c.heading) * dt * 6;
    if (
      c.x < -c.span ||
      c.x > flock.width + c.span ||
      c.y < -c.span ||
      c.y > flock.height + c.span
    ) {
      c.x = c.direction === 1 ? -0.65 * c.span : flock.width + 0.65 * c.span;
      c.y = rand(0.13, 0.8) * flock.height;
      c.vx = c.direction * speed;
      c.vy = 0;
    }
  },
  drawAll(flock, pen) {
    if (flock.target > 1) water(flock, pen);
    for (const fish of flock.creatures) drawFish(fish, pen);
    const flakes = feed.get(flock);
    if (!flakes) return;
    for (const f of flakes) {
      pen.spot(f.x, f.y, "*", white, [217, 83, 24], 1);
      pen.spot(f.x + pen.cw, f.y, "o", dark, gold, 1);
      pen.dot(f.x, f.y - pen.ch, "+", gold, 1);
    }
  },
};
