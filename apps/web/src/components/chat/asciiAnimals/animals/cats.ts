import { SHARED_TUNING, type Animal, type Creature } from "../flock";
import { inEllipse } from "./shapes";
import { ink, type RGB } from "../ink";
import { clamp, frac, rand, TAU } from "../math";

interface Cat extends Creature {
  direction: number;
  stride: number;
  petAt: number;
}

const coats: { fur: RGB; stripe: RGB }[] = [
  { fur: [255, 166, 69], stripe: [192, 83, 27] },
  { fur: [158, 177, 221], stripe: [82, 99, 145] },
  { fur: [255, 225, 172], stripe: [157, 93, 64] },
  { fur: [108, 102, 150], stripe: [61, 53, 92] },
  { fur: [234, 153, 124], stripe: [165, 83, 70] },
];
const cream: RGB = [255, 245, 222];
const pink: RGB = [255, 119, 150];
const dark: RGB = [30, 23, 49];

export const cats: Animal<Cat> = {
  key: "cats",
  swatch: [255, 166, 69],
  defaults: { ...SHARED_TUNING, direction: 0, detail: 1.55, farthest: 0.79, fog: 0.6, sparkle: 0 },
  area: 145000,
  max: 9,
  speed: 53,
  scale: 1.38,
  trail: { dark: pink, light: pink },
  create: (c) => ({
    ...c,
    direction: c.id % 2 ? 1 : -1,
    stride: rand(0, TAU),
    petAt: -5,
  }),
  tap(x, y, flock) {
    if (!flock.creatures.length) return;
    const dist = (c: Cat) => Math.hypot(c.x - x, c.y - y);
    const nearest = flock.creatures.reduce((a, b) => (dist(a) < dist(b) ? a : b));
    nearest.petAt = flock.time;
  },
  prepare({ creatures, width, height, time, base, exiting }, dt) {
    if (exiting) return;
    const lanes = clamp(Math.floor(height / (base * 0.74)), 1, creatures.length);
    const loop = width + base * 1.12;
    for (const [i, c] of creatures.entries()) {
      const lane = i % lanes;
      const count = Math.ceil((creatures.length - lane) / lanes);
      const speed = 53 + 12 * Math.sin(lane * 4.3);
      c.direction = lane % 2 ? -1 : 1;
      const start = (Math.floor(i / lanes) + 0.5 + 0.22 * Math.sin(lane * 4.1)) / count;
      c.x = frac(start + (c.direction * speed * time) / loop) * loop - base * 0.56;
      c.y = ((lane + 0.53 + 0.063 * Math.sin(time * 0.55 + c.id)) * height) / lanes;
      c.stride += (TAU * speed * dt) / (c.span * 0.37);
    }
  },
  update() {},
  draw(c, pen) {
    const { fur, stripe } = coats[(c.id - 1) % coats.length]!;
    const age = pen.t - c.petAt;
    const jump = age < 0.6 ? 4 * (age / 0.6) * (1 - age / 0.6) : 0;
    const step = Math.sin(c.stride);
    const bob = Math.cos(2 * c.stride) * 0.012;
    const pose = {
      ...c,
      y: c.y - Math.max(0, Math.min(c.span * 0.29, c.y - 0.37 * c.span)) * jump,
    };
    const wag = Math.sin(2.4 * pen.t + c.id);
    const out = pen.ink;
    pen.shape(pose, 0.61, (u, v) => {
      const x = u * c.direction;
      const y = v - bob;
      if (x < -0.24 && y < 0.045) {
        const t = clamp((0.032 - y) / 0.38, 0, 1);
        const tail = -0.28 - 0.18 * Math.sin(t * 2.35) - 0.07 * wag * t * t;
        if ((x - tail) ** 2 + (y - 0.032 + t * 0.38) ** 2 < 0.00155) {
          return ink(out, ...(t > 0.85 ? cream : t % 0.34 < 0.14 ? stripe : fur));
        }
      }
      const cheek = x - 0.248;
      const ear = Math.abs(cheek);
      if (y < -0.146 && y > -0.32 && ear < 0.16 && ear > -y * 0.81 - 0.13) {
        return ink(out, ...(ear < 0.13 && ear > -y * 0.81 - 0.083 ? pink : fur));
      }
      if (inEllipse(cheek, y, 0, -0.063, 0.195, 0.16)) {
        if (y > -0.015 && Math.abs(cheek - 0.05) < 0.095) return ink(out, ...cream);
        if (y < -0.134 && Math.abs(cheek) < 0.061 && Math.cos(cheek * 104) > 0)
          return ink(out, ...stripe);
        return ink(out, ...fur);
      }
      if (inEllipse(x, y, -0.055, 0.033, 0.287, 0.137)) {
        if (y > 0.116 || x > 0.154) return ink(out, ...cream);
        if (y < 0.013 && x < 0.09 && Math.cos(42 * x + 6 * y) > 0.26) return ink(out, ...stripe);
        return ink(out, ...fur);
      }
      if (y < 0.043 || v > 0.267) return false;
      const side = x > -0.04 ? 1 : -1;
      for (const leg of [1, -1]) {
        const swing = side * leg;
        const foot = 0.258 - 0.051 * Math.max(0, Math.cos(c.stride) * swing) - jump * 0.05;
        const reach = side * (0.195 + jump * 0.068) + swing * (step * 0.069 + 0.028);
        const center = side * 0.158 - 0.044 + (reach - side * 0.158) * ((v - 0.08) / 0.18);
        if (v < foot && Math.abs(x - center) < 0.047) {
          return ink(out, ...(v > foot - 0.042 ? cream : leg === 1 ? fur : stripe));
        }
      }
      return false;
    });
    const blink = age < 0.9 || (pen.t + c.id * 0.76) % 3.8 < 0.14;
    const point = { x: 0, y: 0 };
    for (const eye of [0.21, 0.365]) {
      pen.toWorld(pose, eye * c.direction, bob - 0.062, point);
      pen.spot(
        point.x,
        point.y,
        blink ? "^" : "o",
        blink ? dark : cream,
        blink ? fur : dark,
        c.depth,
      );
    }
    pen.toWorld(pose, 0.296 * c.direction, bob + 0.007, point);
    pen.spot(point.x, point.y, "v", dark, pink, c.depth);
    for (const slope of [-1, 1])
      pen.lineBody(
        pose,
        c.direction * 0.385,
        bob + 0.012,
        c.direction * 0.51,
        bob + 0.014 + 0.042 * slope,
        pen.contrast,
      );
    if (age < 1.1) {
      const x = pose.x;
      const y = Math.max(pen.ch, pose.y - 0.4 * c.span - age * 18);
      for (const [j, row] of [" * * ", "*****", " *** ", "  *  "].entries()) {
        for (let i = 0; i < row.length; i++)
          if (row[i] === "*")
            pen.spot(x + (i - 2) * pen.cw, y + j * pen.ch, "+", cream, pink, 1 - age / 1.1);
      }
    }
  },
};
