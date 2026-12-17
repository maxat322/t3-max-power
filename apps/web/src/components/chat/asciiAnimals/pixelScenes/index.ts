import { driver } from "./coneCourse";
import { touge } from "./touge";
import { blackHole } from "./blackHole";
import { hash3 } from "../math";
import { coupe } from "./driftCar";
import { Grid, fog, type Ink, type Point } from "./driftGrid";
import type { RGB } from "../ink";
import type { Theme } from "../renderer";

function smoke(grid: Grid) {
  const { cols, rows } = grid;
  const density = new Float32Array(cols * rows);
  return {
    puff([x, y]: Point, r: number, power: number) {
      const h = (r * grid.cw) / grid.ch;
      for (let j = Math.max(0, Math.floor(y - h)); j <= Math.min(rows - 1, y + h); j++) {
        const dy = ((j - y) / h) ** 2;
        for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(cols - 1, x + r); i++) {
          const d = 1 - dy - ((i - x) / r) ** 2;
          const k = j * cols + i;
          if (d > 0) density[k] = density[k]! + power * d * d;
        }
      }
    },
    render() {
      for (let i = 0; i < density.length; i++) {
        const d = density[i]!;
        if (!d) continue;
        density[i] = 0;
        const v = d * 3 + hash3(i, 1, 7) * 1.5 - 1.08;
        if (v >= 0) grid.pixels[i] = fog[Math.min(4, Math.floor(v))]!;
      }
    },
  };
}

export function tyreMarks() {
  let pixels: Ink[] = [];
  let width = 0;
  let previous = 0;
  return {
    resize(grid: Grid, head: number) {
      const resized = new Array<Ink>(grid.pixels.length).fill("clear");
      for (let i = 0; i < pixels.length; i++) {
        if (pixels[i] !== "skid") continue;
        const x = Math.floor((((i % width) + 0.5) * grid.cols) / width);
        const y = Math.floor(((Math.floor(i / width) + 0.5) * grid.rows * width) / pixels.length);
        resized[y * grid.cols + x] = "skid";
      }
      width = grid.cols;
      pixels = resized;
      previous = head;
    },
    paint(grid: Grid, head: number, at: (age: number) => { wheels: readonly Point[] }) {
      for (let i = 0; i < pixels.length; i++) grid.pixels[i] = pixels[i]!;
      if (head === previous) return;
      let p = at(head - previous);
      for (let n = previous + 1; n <= head; n++) {
        const car = at(head - n);
        for (const i of [0, 1]) grid.line("skid", p.wheels[i]!, car.wheels[i]!);
        p = car;
      }
      for (let i = 0; i < pixels.length; i++) pixels[i] = grid.pixels[i]!;
      previous = head;
    },
  };
}
function freestyle(
  grid: Grid,
  s: number,
  drive: ReturnType<typeof driver>,
  marks: ReturnType<typeof tyreMarks>,
  clouds: ReturnType<typeof smoke>,
) {
  const head = Math.floor(s * 58);
  drive.run(head);
  const unit = drive.unit;
  function at(age: number) {
    const { x, y, heading, slip } = drive.at(age);
    const u = Math.cos(heading + slip),
      v = Math.sin(heading + slip);
    const point = (forward: number, side: number): Point => [
      x + unit * (u * forward - v * side),
      ((y + unit * (v * forward + u * side)) * grid.cw) / grid.ch,
    ];
    return { point, slip, wheels: [point(-1.44, -0.92), point(-1.44, 0.92)] as const };
  }
  const car = at(0);
  marks.paint(grid, head, at);
  for (let k = 488 + (head % 4); k >= 0; k -= 4) {
    const c = at(k);
    for (const i of [0, 1] as const) {
      const p = c.wheels[i];

      const age = k / 495;
      const id = Math.floor((head - k) / 9);
      const swirl = age * unit * (2 + age * 1.6);
      clouds.puff(
        [
          p[0] + swirl * Math.sin(id * 4.31 + age * 3),
          p[1] + swirl * 0.6 * Math.cos(id * 9.13 + age * 4),
        ],
        unit * (0.63 + age * 1.65),
        (0.015 + 0.76 * Math.min(1, Math.abs(c.slip)) ** 1.6) * (1 - age) ** 1.85,
      );
    }
  }
  clouds.render();
  for (const side of [-1, 1]) {
    for (let k = 0; k < 33; k += 4)
      grid.line(
        k < 9 ? "brake" : k < 17 ? "red" : "wine",
        at(k).point(-2.27, 0.74 * side),
        at(k + 4).point(-2.27, 0.74 * side),
      );
  }
  for (const [x, y] of drive.cones) {
    const base = (y * grid.cw) / grid.ch;
    const r = Math.max(3, unit * 0.85),
      h = Math.max(4, (unit * 1.65 * grid.cw) / grid.ch);
    grid.face("red", [
      [x - r * 1.23, base - 0.5],
      [x + r * 1.23, base - 0.5],
      [x + r * 1.4, base + 1.4],
      [x - r * 1.4, base + 1.4],
    ]);
    for (let j = 0; j < h; j++) {
      const w = r * (1 - (0.83 * j) / h);
      grid.line(
        j / h > 0.27 && j / h < 0.57 ? "white" : "hot",
        [x - w, base - j],
        [x + w, base - j],
      );
    }
  }
  coupe(grid, car.point, s * 2.7, -car.slip * 0.94);
}

export type PixelKey = "freestyle" | "chase" | "blackHole";

export function createPixelScene(
  key: PixelKey,
  canvas: HTMLCanvasElement,
  options: { draft?: boolean; marks?: ReturnType<typeof tyreMarks> } = {},
) {
  const marks = key === "freestyle" ? (options.marks ?? tyreMarks()) : undefined;
  let background: string | undefined;
  let grid: Grid | undefined;
  let clouds: ReturnType<typeof smoke> | undefined;
  let theme: Theme = "dark";
  let travel = key === "chase" ? 25.17 : key === "freestyle" ? 0 : 1.65;
  let boost = 0;
  let drive: ReturnType<typeof driver> | undefined;
  let size: [number, number, number] | undefined;
  function draw(seconds: number) {
    if (!grid || !size) return;
    boost = Math.max(0, boost - seconds * 0.82);
    travel += seconds * (5.6 + boost * 5);
    // Short windows place the composer below the canvas instead of over its centre.
    const belowComposer = options.draft === true && size[1] > 360;
    if (key === "blackHole") blackHole(grid, travel, boost);
    else if (key === "chase") touge(grid, travel, boost, (clouds ??= smoke(grid)), belowComposer);
    else if (drive && marks) freestyle(grid, travel, drive, marks, (clouds ??= smoke(grid)));
    grid.show();
  }
  function resize(w: number, h: number, dpr: number) {
    if (!w || !h) return;
    const previous = grid;
    size = [w, h, dpr];
    grid = new Grid(canvas, w, h, dpr, theme, key === "chase" ? 400 : 280, background);
    clouds = undefined;
    marks?.resize(grid, Math.floor(travel * 58));
    if (
      key === "freestyle" &&
      (!previous ||
        previous.cols !== grid.cols ||
        previous.rows !== grid.rows ||
        previous.ch / previous.cw !== grid.ch / grid.cw)
    ) {
      const next = driver(grid, Math.floor(travel * 58));
      if (previous && drive) {
        next.restore(
          drive.at,
          grid.cols / previous.cols,
          (grid.rows * grid.ch * previous.cw) / (grid.cw * previous.rows * previous.ch),
        );
        for (const [x, y] of drive.cones)
          next.add(x / previous.cols, (y * previous.cw) / (previous.rows * previous.ch));
      }
      drive = next;
    }
    draw(0);
  }
  return {
    draw,
    resize,
    tap(x: number, y: number) {
      if (drive && size) {
        drive.add(x / size[0], y / size[1]);
        draw(0);
      } else boost = 1;
    },
    theme(next: Theme, rgb?: RGB | null) {
      const color = rgb ? `rgb(${rgb.join(",")})` : undefined;
      if (next === theme && background === color) return;
      background = color;
      theme = next;
      if (size) resize(...size);
    },
  };
}
