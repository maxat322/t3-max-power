import { SHARED_TUNING, type Animal, type Creature } from "../flock";
import { ink, INK_DARK, INK_GLASS, INK_LIT, INK_SHIMMER, type RGB } from "../ink";
import { inEllipse } from "./shapes";
import { TAU, rand } from "../math";
import type { Pen } from "../renderer";

interface Swimmer extends Creature {
  phase: number;
  pace: number;
}

function species(
  key: string,
  swatch: RGB,
  area: number,
  scale: number,
  speed: number,
  direction: number,
  beat: number,
  turn: number,
  draw: NonNullable<Animal<Swimmer>["draw"]>,
): Animal<Swimmer> {
  return {
    key,
    swatch,
    area,
    scale,
    speed,
    defaults: { ...SHARED_TUNING, direction, farthest: 0.6, detail: 1.65, sparkle: 0.035 },
    trail: { dark: swatch, light: swatch },
    create: (c) => ({ ...c, phase: rand(0, TAU), pace: rand(0.82, 1.18) }),
    update(c, flock, dt) {
      c.phase += beat * c.pace * dt;
      const course =
        flock.heading + turn * Math.sin(flock.time * c.pace * 1.65 + c.id) + c.bias * 0.14;
      const cruise = flock.cruise(c) * c.pace;
      flock.begin();
      flock.steer(c, course, cruise * (1 + 0.18 * Math.sin(c.phase)), 2.8);
      flock.separate(c);
      flock.move(c, dt, cruise * 1.6);
      flock.face(c, dt, 3.2);
      if (flock.passed(c)) flock.reenter(c);
    },
    draw,
  };
}

const black: RGB = [22, 23, 45];
const shine: RGB = [247, 253, 255];

function eye(c: Creature, pen: Pen, u: number, v: number) {
  const point = pen.toWorld(c, u, v, { x: 0, y: 0 });
  pen.spot(point.x, point.y, "o", shine, black, c.depth);
}

export const turtles = species(
  "turtles",
  [73, 214, 168],
  100000,
  1.27,
  53,
  42,
  3,
  0.38,
  (c, pen) => {
    const stroke = Math.sin(c.phase);
    pen.shape(c, 0.61, (u, v) => {
      const a = Math.abs(v);
      const r = (u + 0.04) ** 2 / 0.105 + (v * v) / 0.061;
      if (r < 1) {
        if (r > 0.82) return ink(pen.ink, 175, 221, 130, 0, ":+");
        const row = Math.round(v / 0.126);
        const x = Math.abs(u / 0.145 + row * 0.5 - Math.round(u / 0.145 + row * 0.5));
        const y = Math.abs(v / 0.126 - row);
        return x > 0.41 || y + x * 0.56 > 0.54
          ? ink(pen.ink, 23, 98, 91, INK_DARK)
          : ink(pen.ink, 44 + 48 * r, 186 - 49 * r, 131 - 35 * r, INK_SHIMMER);
      }
      if (
        inEllipse(u, a, 0.34, 0, 0.128, 0.1) ||
        inEllipse(u + (a - 0.19) * (0.36 + stroke * 0.87), a, 0.16, 0.3, 0.062, 0.193) ||
        inEllipse(u - a * 0.42, a, -0.39, 0.19, 0.094, 0.085)
      ) {
        return ink(pen.ink, 90, 211, 171, 0, "o+.");
      }
      return false;
    });
    for (const sign of [-1, 1]) eye(c, pen, 0.38, sign * 0.064);
  },
);

export const bees = species("bees", [255, 185, 53], 66000, 0.86, 100, 25, 28, 1.06, (c, pen) => {
  const flap = 0.27 + 0.12 * Math.sin(c.phase);
  pen.shape(c, 0.58, (u, v) => {
    if (inEllipse(u, v, 0.232, 0, 0.129, 0.136)) return ink(pen.ink, 64, 46, 31, INK_DARK);
    if (inEllipse(u, v, -0.07, 0, 0.283, 0.167)) {
      return Math.sin(u * 30 + 2 - 22 * v * v) > 0.24
        ? ink(pen.ink, 47, 36, 32, INK_DARK)
        : ink(pen.ink, 255, 182 - v * 130, 31, 0, "+#*");
    }
    const a = Math.abs(v);
    if (inEllipse(u + a * 0.4, a, 0.06, flap * 0.76, 0.133, flap * 0.64)) {
      return ink(pen.ink, 167, 218, 253, INK_GLASS, "/:.o");
    }
    return false;
  });
  for (const side of [-1, 1]) {
    pen.lineBody(c, 0.26, 0.05 * side, 0.424, side * 0.19, [220, 157, 71], "*");
    eye(c, pen, 0.26, 0.084 * side);
  }
  pen.shed(c.x, c.y, 0.24);
});

export const bats = species("bats", [163, 128, 253], 92000, 1.4, 117, 68, 11, 0.75, (c, pen) => {
  const flap = 0.75 + 0.25 * Math.sin(c.phase);
  pen.shape(c, 0.6, (u, v) => {
    const a = Math.abs(v);
    if (inEllipse(u, a, 0, 0, 0.176, 0.07) || (u > 0.1 && u < 0.232 - Math.abs(a - 0.064) * 2.7)) {
      return ink(pen.ink, 68, 47, 122, INK_DARK);
    }
    const x = a / flap;
    if (x > 0.54) return false;
    const front = 0.21 - 0.72 * Math.abs(x - 0.26);
    const back = -0.18 + 0.32 * x + 0.091 * Math.abs(Math.sin(x * 18));
    if (u > front || u < back) return false;
    return front - u < 0.035 || Math.abs(Math.sin((x - u * 0.35) * 18)) < 0.19
      ? ink(pen.ink, 182, 149, 255)
      : ink(pen.ink, 119, 84, 196, INK_SHIMMER);
  });
  for (const side of [-1, 1]) {
    const point = pen.toWorld(c, 0.113, side * 0.043, { x: 0, y: 0 });
    pen.spot(point.x, point.y, "*", shine, [255, 103, 63], c.depth);
  }
});

export const fireflies = species(
  "fireflies",
  [211, 243, 85],
  32000,
  0.58,
  34,
  89,
  3.2,
  1.36,
  (c, pen) => {
    const pulse = 0.5 + 0.5 * Math.sin(c.phase);
    pen.shape(c, 0.8, (u, v) => {
      const r = (u + 0.13) ** 2 + v * v;
      if (r < 0.012 + pulse * 0.011) return ink(pen.ink, 176 + 75 * pulse, 228, 35, INK_LIT, "*+");
      if (inEllipse(u, v, 0.103, 0, 0.156, 0.079)) return ink(pen.ink, 93, 112, 60, INK_DARK);
      if (inEllipse(u + Math.abs(v) * 0.6, Math.abs(v), 0.09, 0.174, 0.067, 0.121)) {
        return ink(pen.ink, 152, 205, 176, INK_GLASS);
      }
      return false;
    });
    for (let i = 0; i < 19; i++) {
      const angle = 2.4 * i + c.phase * 0.23;
      const r = (0.23 + i * 0.027) * c.span * (0.7 + 0.45 * pulse);
      pen.dot(
        c.x + Math.cos(angle) * r,
        c.y + Math.sin(angle) * r,
        i % 4 ? "." : "+",
        [189, 215, 54],
        c.depth,
        0.82 - 0.51 * pulse + i * 0.008,
      );
    }
    pen.shed(c.x, c.y, 0.63 * pulse);
  },
);
