import { SHARED_TUNING, type Animal, type Creature, type Flock } from "../flock";
import { hash3, TAU, frac, clamp } from "../math";
import { ink, INK_GLASS, type RGB } from "../ink";
import type { Pen } from "../renderer";

interface Pulse {
  x: number;
  y: number;
  age: number;
}

interface Field extends Creature {
  pulses: Pulse[];
}

function field(
  key: string,
  swatch: RGB,
  duration: number,
  paint: (flock: Flock<Field>, pen: Pen, pulses: readonly Pulse[]) => void,
): Animal<Field> {
  return {
    key,
    swatch,
    defaults: { ...SHARED_TUNING, detail: 1.24 },
    area: 1e6,
    max: 1,
    speed: 0,
    scale: 1,
    trail: { dark: swatch, light: swatch },
    create: (c) => ({ ...c, pulses: [] }),
    tap(x, y, flock) {
      const pulses = flock.creatures[0]?.pulses;
      if (!pulses) return;
      if (pulses.length >= 5) pulses.shift();
      pulses.push({ x, y, age: 0 });
    },
    update({ pulses }, _, dt) {
      for (const pulse of pulses) pulse.age += dt;
      while (pulses.length && pulses[0]!.age >= duration) pulses.shift();
    },
    drawAll(flock, pen) {
      const field = flock.creatures[0];
      if (field) paint(flock, pen, field.pulses);
    },
  };
}

function stars(pen: Pen) {
  const color: RGB = pen.theme === "dark" ? [195, 207, 255] : [51, 52, 124];
  for (let i = 0; i < pen.cols * pen.rows * 0.045; i++) {
    const x = hash3(i, 2, 1) * pen.cols * pen.cw;
    const y = hash3(i, 3, 1) * pen.rows * pen.ch;
    const pulse = Math.sin(i * 42 + pen.t * 1.27);
    pen.dot(x, y, i % 11 ? "." : pulse > 0.8 ? "*" : "+", color, 1, 0.55 + pulse * 0.26);
  }
}

export const galaxy = field(
  "galaxy",
  [175, 140, 255],
  2.4,
  ({ width, height, time }, pen, pulses) => {
    stars(pen);
    const radius = Math.min(width * 0.47, height * 0.67);
    const light = pen.theme === "light";
    const core: RGB = light ? [132, 47, 159] : [255, 224, 185];
    const pink: RGB = light ? [197, 50, 119] : [255, 148, 214];
    const blue: RGB = light ? [32, 90, 197] : [99, 197, 255];
    const lilac: RGB = light ? [92, 48, 194] : [183, 142, 255];
    const count = Math.ceil((3.1 * radius ** 2) / (pen.cw * pen.ch));
    for (let i = count; i >= 0; i--) {
      const r = Math.sqrt(i / count);
      const dust = hash3(i, 0, 0);
      const spread = (dust - 0.5) * (i % 5 ? 1.04 : 3.8);
      const angle = ((i % 3) * TAU) / 3 + spread + 5.8 * r - time * (0.1 + 0.09 / (r + 0.25));
      const dx = Math.cos(angle) * r;
      const dy = Math.sin(angle) * r * 0.59 + (hash3(i, 2, 0) - 0.5) * 0.09;
      let x = width / 2 + (dx * 0.953 + dy * 0.302) * radius;
      let y = height / 2 + (dy * 0.953 - dx * 0.302) * radius;
      for (const p of pulses) {
        const sx = x - p.x;
        const sy = y - p.y;
        const d2 = (sx * sx + sy * sy) / (radius * radius);
        if (d2 > 0.76) continue;
        const gravity = (1 - d2 / 0.76) ** 3 * Math.sin((Math.PI * p.age) / 2.4);
        const turn = 4.3 * gravity;
        const zoom = 1 - 0.78 * gravity;
        x = p.x + (sx * Math.cos(turn) - sy * Math.sin(turn)) * zoom;
        y = p.y + (sx * Math.sin(turn) + sy * Math.cos(turn)) * zoom;
      }
      const noise = hash3(i, 1, 0);
      const glow = clamp(1.35 - r * 0.96 - Math.abs(spread) * 0.63 + 0.38 * noise, 0.07, 1);
      const color =
        r < 0.136 ? core : r + noise * 0.34 < 0.54 ? pink : r + noise * 0.43 > 1 ? blue : lilac;
      const glyph = ".,:+*%#@"[Math.floor(glow * (4 + 3.9 * noise))]!;
      if (glow > 0.75 && noise > 0.54)
        pen.spot(x, y, glyph, light ? [255, 255, 255] : [255, 242, 249], color, 0.23 + glow * 0.57);
      else pen.dot(x, y, glyph, color, 1, 1 - glow);
    }
    for (const p of pulses) {
      const t = p.age / 2.4;
      const power = Math.sin(t * Math.PI) ** 0.45;
      const size = radius * 0.36;
      for (let i = 0; i < 340; i++) {
        const depth = hash3(i, 2, 5);
        const orbit = frac(depth - t * 1.65);
        const distance = size * (0.22 + 0.83 * orbit ** 2);
        const a = i * 2.4 + t * 13 - orbit * 3;
        const x = p.x + distance * Math.cos(a);
        const y = p.y + distance * Math.sin(a) * 0.71;
        const color = i % 2 ? blue : pink;
        pen.dot(x, y, orbit < 0.36 ? "*" : "+", color, 1, 1 - power * (1 - orbit));
      }
      const hole = size * 0.24 * power;
      for (let j = -Math.ceil(hole / pen.ch); j <= hole / pen.ch; j++) {
        const y = j * pen.ch;
        const edge = Math.sqrt(Math.max(0, hole * hole - y * y));
        for (let x = -edge; x <= edge; x += pen.cw) {
          pen.spot(p.x + x, p.y + y, " ", [6, 7, 12], [6, 7, 12], 1);
        }
      }
      for (let i = 0; i < 96; i++) {
        const angle = (TAU * i) / 96;
        const d = hole * (1.2 + 0.14 * Math.sin(3 * angle + 9 * p.age));
        pen.spot(
          p.x + d * Math.cos(angle),
          p.y + d * Math.sin(angle),
          "*",
          [255, 250, 242],
          i % 3 ? core : lilac,
          power,
        );
      }
    }
  },
);

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export const aurora = field(
  "aurora",
  [68, 238, 193],
  3.2,
  ({ width, height, time }, pen, pulses) => {
    stars(pen);
    const light = pen.theme === "light";
    const sky: RGB = light ? [246, 243, 236] : [6, 7, 12];
    const white: RGB = light ? [45, 35, 102] : [226, 255, 255];
    const mint: RGB = light ? [0, 154, 103] : [62, 255, 159];
    const cyan: RGB = light ? [1, 126, 185] : [4, 222, 255];
    const violet: RGB = light ? [110, 58, 224] : [126, 76, 255];
    const pink: RGB = light ? [218, 45, 138] : [255, 64, 180];
    const horizon = 0.826 * height;
    for (let c = 0; c < pen.cols; c++) {
      const x = (c + 0.5) * pen.cw;
      const u = x / width;
      let burst = 0;
      let rise = 0;
      for (const p of pulses) {
        const offset = Math.abs(x - p.x) / width;
        const front = (offset - p.age * 0.39) / 0.12;
        const power = Math.exp(-front * front) * Math.max(0, 1 - p.age / 3.2);
        burst += power;
        rise += power * (0.52 - p.y / height + 0.18 * Math.sin(front * 4));
      }
      burst = Math.min(1, burst);
      let reflection: RGB = mint;
      for (let layer = 0; layer < 2; layer++) {
        const phase = 7.4 * u + layer * 2.9 + time * 0.39 + 0.54 * Math.sin(11 * u - time * 0.63);
        const fold = Math.sin(phase * 2.28 - time * 0.77);
        const ripple = Math.sin(phase * 4.2 + u * 6 + time * 0.48);
        const hem =
          height *
          (0.446 +
            0.161 * layer +
            0.117 * Math.sin(phase) +
            0.045 * fold +
            0.016 * ripple -
            clamp(rise, -0.28, 0.28));
        const ray = hash3(c, layer, 4);
        const length = height * (0.31 + 0.08 * fold + 0.083 * ray + burst * 0.19);
        const strength = (0.72 + 0.13 * ripple + 0.15 * ray) * (layer ? 1 : 0.81);
        const tint = 0.5 + 0.5 * Math.sin(phase * 1.3 + time * 0.55);
        const base = mix(
          layer ? mix(mint, cyan, tint) : mix(violet, pink, tint),
          layer ? pink : mint,
          burst,
        );
        reflection = base;
        for (let j = 0; j * pen.ch < length; j++) {
          const f = (j * pen.ch) / length;
          const y = hem - j * pen.ch;
          if (y < 0) break;
          const intensity = Math.min(1, (strength + 0.48 * burst) * (1 - f) ** 1.64);
          const hue = mix(base, layer ? violet : cyan, Math.min(1, f * 1.53));
          const glow = mix(hue, white, Math.max(0, 0.65 - 6 * f));
          const glyph =
            j === 0
              ? "*"
              : intensity > 0.6
                ? "#"
                : intensity > 0.3
                  ? "I"
                  : intensity > 0.14
                    ? "|"
                    : ":";
          if (intensity > 0.12)
            pen.spot(x, y, glyph, mix(sky, white, intensity), mix(sky, glow, intensity), 1);
          else pen.dot(x, y, glyph, hue, 1, 1 - intensity * 3);
        }
      }
      const ridge =
        0.04 +
        0.051 * Math.abs(Math.sin(u * 11 + 0.5)) +
        0.04 * Math.abs(Math.sin(u * 24)) +
        hash3(c, 4, 5) * 0.023;
      const peak = horizon - height * ridge;
      for (let y = horizon; y > peak; y -= pen.ch) {
        const snow = y - peak < pen.ch * 1.4;
        pen.spot(
          x,
          y,
          snow ? "/" : "#",
          snow ? [124, 165, 204] : [39, 54, 94],
          snow ? [48, 70, 113] : [16, 25, 48],
          1,
        );
      }
      for (let j = 1; horizon + j * pen.ch < height; j++) {
        const glitter = hash3(c, j, 9);
        const shimmer = 0.5 + 0.5 * Math.sin(time * 2.2 + u * 24 + j * 2.4);
        const amount = (0.26 + shimmer * 0.55) * (1 - (j * pen.ch) / (height - horizon));
        if (glitter > 0.22)
          pen.dot(x, horizon + j * pen.ch, glitter > 0.6 ? "=" : "-", reflection, 1, 1 - amount);
      }
    }
    for (const p of pulses) {
      for (let i = 0; i < 82; i++) {
        const t = p.age / 3.2;
        const x = p.x + (hash3(i, 2, 7) - 0.5) * width * 0.61 * t;
        const y = p.y - height * t * (0.2 + hash3(i, 7, 1) * 0.59);
        pen.dot(x, y, i % 3 ? "+" : "*", i % 2 ? mint : pink, 1, t);
      }
    }
  },
);

export const matrix = field("matrix", [52, 215, 120], 2.8, ({ width, height }, pen, pulses) => {
  const green: RGB = pen.theme === "dark" ? [65, 244, 139] : [7, 115, 57];
  const glyphs = "01<>+-=/%*$:;{}#";
  for (let c = 0; c < pen.cols; c++) {
    const len = Math.floor(5 + pen.rows * hash3(c, 8, 3) * 0.45);
    const loop = pen.rows + len + 5;
    const y = Math.floor(hash3(c, 1, 8) * loop + pen.t * (4 + hash3(c, 2, 9) * 14)) % loop;
    const x = (c + 0.5) * pen.cw;
    let reverse = 0;
    let phase = 0;
    for (const p of pulses) {
      const delay = p.age - Math.abs(p.x - x) / (width * 0.54);
      if (delay < 0 || delay > 1.15) continue;
      const strength = Math.sin((delay * Math.PI) / 1.15) * (1 - p.age / 2.8);
      if (strength > reverse) {
        reverse = strength;
        phase = delay;
      }
    }
    const offset = Math.round(reverse * (0.22 + hash3(c, 4, 9) * 0.52) * pen.rows);
    for (let i = 0; i < len; i++) {
      const char = glyphs[Math.floor(hash3(c, y - i, Math.floor(pen.t * 3)) * glyphs.length)]!;
      const row = ((y - offset + loop) % loop) - i;
      const color: RGB = reverse > 0.04 ? (phase < 0.56 ? [33, 196, 255] : [173, 83, 251]) : green;
      if (!i)
        pen.spot(x, row * pen.ch, char, [244, 255, 236], reverse > 0.04 ? color : [34, 157, 87], 1);
      else pen.dot(x, row * pen.ch, char, color, 1, (i / len) ** 0.78);
    }
  }
  for (const p of pulses) {
    const radius = p.age * Math.max(width, height) * 0.54;
    const power = 1 - p.age / 2.8;
    for (let i = 0; i < 280; i++) {
      const a = (i / 280) * TAU;
      const d = radius + Math.sin(8 * a + p.age * 8) * pen.cw * 1.8;
      const x = p.x + Math.cos(a) * d;
      const y = p.y + Math.sin(a) * d;
      const char = (i + Math.floor(p.age * 12)) % 2 ? "0" : "1";
      if (i % 3) pen.spot(x, y, char, [240, 255, 255], [35, 143, 239], power);
      else pen.dot(x, y, char, [75, 255, 232], power);
    }
  }
});

export const meteors = field(
  "meteors",
  [255, 146, 97],
  2.15,
  ({ width, height, time }, pen, pulses) => {
    stars(pen);
    const colors: RGB[] =
      pen.theme === "dark"
        ? [
            [255, 127, 79],
            [255, 205, 124],
            [128, 195, 255],
          ]
        : [
            [205, 66, 26],
            [179, 110, 0],
            [24, 106, 198],
          ];
    for (let i = 0; i < 16; i++) {
      const cycle = time * (0.19 + hash3(i, 3, 4) * 0.23) + i * 0.618;
      const t = frac(cycle);
      const startX = hash3(i, 2, Math.floor(cycle)) * (width + height * 1.2);
      const color = colors[i % 3]!;
      const size = 0.42 + hash3(i, 4, 3) * 0.58;
      const y = height * (t * 1.38 - 0.04);
      const x = startX - y * 1.2;
      const steps = Math.round(54 * size);
      for (let n = 1; n < steps; n++) {
        const f = n / steps;
        const offset = n * pen.cw * 0.76;
        pen.dot(x + offset * 1.2, y - offset, f > 0.62 ? "." : "/", color, 1, f);
        if (n % 2)
          pen.dot(
            x + offset * 1.2 + (hash3(i, n, 5) - 0.5) * offset * 0.41,
            y - offset,
            n % 5 ? "." : "+",
            color,
            1,
            0.3 + f * 0.69,
          );
      }
      pen.spot(x, y, "*", [255, 255, 242], color, size);
      for (const sign of [-1, 1]) {
        pen.dot(x + sign * pen.cw, y, "-", color, size);
        pen.dot(x, y + sign * pen.ch, "|", color, size);
      }
    }
    const scale = Math.min(width, height);
    for (const p of pulses) {
      const t = p.age - 0.39;
      if (t < 0) {
        const sign = p.x < width / 2 ? 1 : -1;
        const travel = -t / 0.39;
        const dx = sign * width * 0.6;
        const dy = -Math.max(p.y, height * 0.52);
        const headX = p.x + dx * travel;
        const headY = p.y + dy * travel;
        for (let i = 0; i < 100; i++) {
          const f = i / 100;
          const x = headX + dx * f * 0.57;
          const y = headY + dy * f * 0.57;
          pen.spot(x, y, "*", [255, 251, 231], colors[1]!, 1 - f);
          for (const side of [-1, 1])
            pen.dot(x + side * pen.cw * (1 + 4 * f), y, "+", colors[0]!, 1, f);
        }
        for (const sign of [-1, 1]) {
          pen.dot(p.x + sign * pen.cw, p.y, "+", colors[1]!, 1);
          pen.dot(p.x, p.y + sign * pen.ch, "+", colors[1]!, 1);
        }
      } else {
        const progress = t / 1.76;
        for (let i = 0; i < 62; i++) {
          const a = i * 2.4;
          const speed = scale * (0.14 + hash3(i, 5, 8) * 0.52);
          const color = colors[i % 3]!;
          for (let j = 0; j < 12; j++) {
            const age = t - j * 0.014;
            if (age < 0) break;
            const distance = speed * (1 - Math.exp(-1.65 * age));
            const x = p.x + Math.cos(a) * distance;
            const y = p.y + Math.sin(a) * distance + scale * 0.18 * age * age;
            if (j < 4 && progress < 0.6)
              pen.spot(
                x,
                y,
                j === 0 ? "*" : "+",
                [255, 249, 230],
                color,
                (1 - progress) * (1 - j * 0.24),
              );
            else pen.dot(x, y, j < 4 ? "+" : ".", color, 1, Math.min(1, progress + j * 0.05));
          }
        }
      }
    }
  },
);

export const sakura: Animal = {
  key: "sakura",
  swatch: [250, 133, 171],
  defaults: { ...SHARED_TUNING, direction: -65, detail: 1.55, farthest: 0.55 },
  area: 21500,
  scale: 0.77,
  speed: 69,
  trail: { dark: [246, 145, 171], light: [176, 67, 117] },
  create: (c) => c,
  update(c, flock, dt) {
    flock.begin();
    flock.steer(c, flock.course + Math.sin(flock.time * 2.1 + c.id) * 1.03, flock.cruise(c), 3);
    flock.move(c, dt, 104);
    c.heading += (c.bias * 2 + 0.77) * dt;
    if (flock.passed(c)) flock.reenter(c);
  },
  draw(c, pen) {
    const bloom = c.id % 4 === 1;
    const flip = 1 - (bloom ? 0.14 : 0.37) * (1 - Math.cos(c.id + pen.t * 2.1));
    pen.shape(c, 0.55, (u, v) => {
      const y = v / flip;
      const a = Math.atan2(y, u);
      const r = Math.sqrt(u * u + y * y);
      if (bloom && r < 0.108) return ink(pen.ink, 255, 182, 63);
      if (
        bloom
          ? r > 0.35 + 0.128 * Math.cos(5 * a)
          : (u / 0.35) ** 2 + (y / 0.18) ** 2 > 1 || u > 0.218 + Math.abs(y)
      )
        return false;
      return ink(pen.ink, 255, 99 + r * 227, 155 + r * 137, bloom ? 0 : INK_GLASS, ":+o*");
    });
  },
};
