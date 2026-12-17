import { clamp, hash3, lerp } from "../math";
import type { Grid, Ink } from "./driftGrid";

const steps = 144;
const stride = steps * 2 + 1;
const detail = 120;
const limit = 14 * detail;
const shadow = Math.sqrt(27) / 2;
const palette: Ink[] = [
  "clear",
  "dust",
  "ember",
  "copper",
  "amber",
  "gold",
  "honey",
  "cream",
  "white",
];

// In Schwarzschild radii, u = 1/r satisfies u'' = 1.5u² - u.
// Rays in a spherical field depend only on impact parameter and swept angle.
function trace() {
  const data = new Float32Array(stride * limit);
  const step = Math.PI / steps;
  for (let i = 1; i < limit; i++) {
    let previous = 0;
    let u = (Math.sin(step) * detail) / i;
    for (let j = 1; j < stride && u > 0 && u < 1; j++) {
      data[i * stride + j] = u;
      const next = 2 * u - previous + step * step * (1.5 * u * u - u);
      previous = u;
      u = next;
    }
  }
  return data;
}

let rays: Float32Array | undefined;
function emission(data: Float32Array, offset: number, angle: number, time: number) {
  const index = Math.floor(offset);
  const u = lerp(data[index]!, data[index + 1]!, offset - index);
  if (u < 0.087 || u > 0.35) return 0;
  const r = 1 / u;
  const phase = angle - time * (3 * u) ** 1.5;
  const swirl = r * 7 + Math.sin(phase * 3 + r * 2) * 0.48 + Math.sin(phase * 7) * 0.17;
  const texture =
    0.77 +
    0.19 * Math.sin(swirl * 2.7) +
    0.13 * Math.sin(swirl * 5.2 + phase * 3) +
    0.11 * Math.sin(phase * 5 + swirl) +
    0.075 * Math.cos(phase * 13 + swirl * 4);
  return texture * Math.min(1, (r - 2.85) * 4) * (3.1 * u) ** 1.35 * clamp((11.48 - r) * 0.4, 0, 1);
}

export function blackHole(grid: Grid, s: number, boost: number) {
  rays ??= trace();
  const { cols, rows, cw, ch } = grid;
  const height = (rows * ch) / cw;
  const t = s * 0.19;
  const size =
    Math.min(cols / 18, height / 12.8) *
    (1 + 0.036 * Math.sin(t * 0.51) + 0.33 * Math.sin(boost * Math.PI));
  const tilt = 0.13 + 0.067 * Math.sin(t * 0.38);
  const cos = Math.cos(tilt),
    sin = Math.sin(tilt);
  const elevation = 0.135 + 0.081 * Math.sin(t * 0.43);
  const inc = Math.tan(elevation);
  const cx = cols * 0.5,
    cy = height * 0.5;
  for (let j = 0; j < rows; j++) {
    const dy = (((j + 0.5) * ch) / cw - cy) / size;
    for (let i = 0; i < cols; i++) {
      const dx = (i + 0.5 - cx) / size;
      const x = dx * cos - dy * sin;
      const y = dy * cos + dx * sin;
      const b = Math.sqrt(x * x + y * y);
      const n = hash3(i, j, 5);
      const d = Math.abs(b - shadow);
      const outside = b > shadow;
      let light = 0;
      if (b < 14) {
        const phi = Math.atan2(inc * b, y);
        const offset = Math.floor(b * detail) * stride + (phi * steps) / Math.PI;
        const angle = Math.atan2(x * inc, y);
        const front = emission(rays, offset, angle, t * 1.6);
        const back = outside ? emission(rays, offset + steps, angle + Math.PI, t * 1.6) : 0;
        const gain = 1 - (0.31 * x) / Math.max(1, b);
        light = (front + back * 0.81) * gain;
        light += 0.86 * Math.exp(-d * 23) + 0.14 * Math.exp(-d * 3.1);
        if (outside) {
          const haze = 0.16 * Math.exp(-Math.abs(y) * 1.12) + 0.12 * Math.exp(-d * 0.79);
          light += haze * (0.72 + n * 0.5);
        }
      }
      let ink: Ink = "clear";
      if (light > 0.012) {
        const level = Math.floor(8.9 * light ** 0.72 + n * 1.1);
        ink = palette[Math.min(level, palette.length - 1)]!;
      }
      if (ink === "clear" && outside && n > 0.975) {
        const pulse = hash3(j, i, 3) + 0.12 * Math.sin(t * 1.8 + i * 12 + j);
        ink = pulse > 0.995 ? "chrome" : pulse > 0.85 ? "steel" : pulse > 0.56 ? "rail" : "dust";
      }
      if (!outside && light < 0.21) ink = light < 0.067 ? "void" : light < 0.13 ? "cinder" : "rust";
      grid.pixels[j * cols + i] = ink;
    }
  }
}
