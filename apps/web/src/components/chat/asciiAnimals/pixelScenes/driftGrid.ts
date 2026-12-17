import { hash3 } from "../math";
import type { Theme } from "../renderer";

export type Point = [number, number];

// Each material has a glyph ramp, a dark and light ink, and a wash beneath the type.
const materials = {
  clear: [" ", "#06070c", "#f6f3ec", 0],
  dust: [".:.", "#37354f", "#c5bdc1", 0],
  asphalt: [".:'", "#24243c", "#ded5d2", 0.24],
  rail: ["=|/+", "#606484", "#958b98", 0.18],
  tread: ["x#%", "#676589", "#86708e", 0.26],
  skid: ["x%+", "#3c394c", "#bcb2b7", 0.11],
  void: [" ", "#06070c", "#100e16", 1],
  cinder: [".:,", "#693a2d", "#693a2d", 0.1],
  rust: [":+-", "#a05732", "#a05732", 0.17],
  shade: [" .", "#151129", "#c7b9ca", 0.45],
  black: [" .", "#161327", "#201932", 0.94],
  rubber: ["x%#", "#403852", "#493f58", 0.53],
  steel: ["*#%", "#968daf", "#746780", 0.32],
  chrome: ["%@#", "#f8efff", "#423c58", 0.57],
  paint: ["#%@", "#ff4c35", "#e33121", 0.52],
  hot: ["#@%", "#ff9452", "#fc671b", 0.54],
  edge: ["@#", "#ffde8a", "#ffac27", 0.62],
  red: ["x#%", "#c62144", "#9d1834", 0.53],
  wine: ["+=#", "#792045", "#72113a", 0.55],
  glass: ["/:.", "#49437e", "#39375e", 0.58],
  blue: ["/=+", "#6788eb", "#31599f", 0.46],
  pearl: ["%#@", "#fff9ec", "#fffdf6", 0.88],
  frost: ["=+#", "#dbddeb", "#d4d7e3", 0.89],
  silver: ["+%=", "#abb1cf", "#a4aac0", 0.82],
  shadow: ["*=+", "#777d9e", "#757990", 0.72],
  charcoal: [":/-", "#282644", "#24243c", 0.86],
  trim: ["=-+", "#4b4662", "#504c61", 0.86],
  garnet: ["x+*", "#96102e", "#90113b", 0.8],
  tail: ["#@%", "#ff2444", "#e91538", 0.88],
  signal: ["=*+", "#ff8e24", "#fc8116", 0.97],
  number: ["#%", "#07453f", "#07453f", 0.9],
  pine: ["*/x", "#245253", "#54736c", 0.48],
  cedar: [":;/", "#142e38", "#2f5150", 0.66],
  ridge: ["-:.", "#655886", "#97839c", 0.46],
  mist: [".:-", "#ac7996", "#cf9c9b", 0.34],
  dusk: [".:;", "#412f5c", "#e0b0b0", 0.28],
  sky: [".: ", "#201d42", "#cacbdc", 0.36],
  ice: ["#%*", "#70ebff", "#147995", 0.45],
  lamp: ["@@#", "#f0ffff", "#ffffff", 0.96],
  brake: ["@#", "#ff2358", "#ff003d", 0.93],
  fog0: [".,.", "#73618e", "#a294b0", 0.01],
  fog1: ["::;", "#937baa", "#9686a9", 0.06],
  fog2: ["++~", "#c3a9d8", "#88749f", 0.09],
  fog3: ["*xo", "#e0d5f6", "#655187", 0.18],
  fog4: ["%#*", "#ffefff", "#564673", 0.22],
  ember: [".:,", "#614141", "#cfad94", 0.08],
  copper: [":,-", "#a05732", "#bc7652", 0.13],
  amber: ["=-+", "#e48138", "#ae5626", 0.21],
  gold: ["+*x", "#ffae50", "#c26316", 0.35],
  honey: ["#%*", "#ffd078", "#dc821e", 0.43],
  cream: ["@%#", "#ffe8b1", "#f7b347", 0.54],
  white: ["@#@", "#fff9e6", "#fff4d8", 0.86],
  pink: ["#%=", "#ff649a", "#b62467", 0.48],
  streak: ["--=", "#545084", "#9786b4", 0.07],
} as const;

export type Ink = keyof typeof materials;
const keys = Object.keys(materials) as Ink[];
export const fog = ["fog0", "fog1", "fog2", "fog3", "fog4"] as const;

export class Grid {
  readonly pixels: Ink[];
  readonly cols: number;
  readonly rows: number;
  readonly cw: number;
  readonly ch: number;
  private readonly sheet: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tiles = new Map<Ink, number>();
  private readonly seed: Uint8Array;
  private readonly previous: Ink[];

  constructor(
    canvas: HTMLCanvasElement,
    width: number,
    height: number,
    dpr: number,
    theme: Theme,
    resolution = 280,
    background?: string,
  ) {
    const unit = Math.max(2, width / resolution, height / 250);
    this.cw = Math.round(unit * dpr);
    this.ch = Math.round(unit * 1.52 * dpr);
    this.cols = Math.ceil((width * dpr) / this.cw);
    this.rows = Math.ceil((height * dpr) / this.ch);
    this.pixels = new Array<Ink>(this.cols * this.rows);
    this.previous = new Array<Ink>(this.pixels.length).fill("clear");
    this.seed = Uint8Array.from(this.pixels, (_, i) => Math.floor(hash3(i, 2, 0) * 3));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    const atlas = canvas.ownerDocument.createElement("canvas");
    this.sheet = atlas;
    atlas.width = this.cw * 3;
    atlas.height = this.ch * keys.length;
    const g = atlas.getContext("2d")!;
    g.fillStyle = background ?? (theme === "light" ? materials.clear[2] : materials.clear[1]);
    g.fillRect(0, 0, atlas.width, atlas.height);
    this.ctx.fillStyle = g.fillStyle;
    this.ctx.fillRect(0, 0, canvas.width, canvas.height);
    g.font = `bold ${Math.round(this.ch * 1.04)}px Consolas, monospace`;
    g.textBaseline = "middle";
    g.textAlign = "center";
    for (const [j, key] of keys.entries()) {
      const [chars, dark, light, opacity] = materials[key];
      const y = j * this.ch;
      this.tiles.set(key, y);
      g.save();
      g.beginPath();
      g.rect(0, y, atlas.width, this.ch);
      g.clip();
      if (key === "cinder" || key === "rust") {
        g.fillStyle = materials.void[theme === "light" ? 2 : 1];
        g.fillRect(0, y, atlas.width, this.ch);
      }

      g.fillStyle = theme === "light" ? light : dark;
      g.globalAlpha = opacity;
      g.fillRect(0, y, atlas.width, this.ch);
      g.globalAlpha = 1;
      for (let k = 0; k < 3; k++)
        g.fillText(chars[k % chars.length]!, (k + 0.5) * this.cw, y + this.ch * 0.52, this.cw);
      g.restore();
    }
  }

  show() {
    const { ctx, cw, ch, pixels, cols, sheet } = this;
    for (let i = 0; i < pixels.length; i++) {
      const ink = pixels[i]!;
      if (ink === this.previous[i]) continue;
      this.previous[i] = ink;
      ctx.drawImage(
        sheet,
        this.seed[i]! * cw,
        this.tiles.get(ink)!,
        cw,
        ch,
        (i % cols) * cw,
        Math.floor(i / cols) * ch,
        cw,
        ch,
      );
    }
  }

  put(x: number, y: number, ink: Ink) {
    if (x >= 0 && x < this.cols && y >= 0 && y < this.rows)
      this.pixels[Math.floor(y) * this.cols + Math.floor(x)] = ink;
  }

  line(ink: Ink, [x, y]: Point, [u, v]: Point) {
    const n = Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))) || 1;
    for (let k = 0; k <= n; k++) this.put(x + ((u - x) * k) / n, y + ((v - y) * k) / n, ink);
  }

  // The model uses convex faces. A horizontal slice only needs its two outer edges.
  face(ink: Ink, points: Point[]) {
    const ys = points.map((p) => p[1]);
    const end = Math.min(this.rows, Math.max(...ys));
    for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y < end; y++) {
      let left = this.cols,
        right = 0;
      let [a, b] = points[points.length - 1]!;
      for (const [x, h] of points) {
        if (b > y !== h > y) {
          const u = a + ((x - a) * (y - b)) / (h - b);
          left = Math.min(left, u);
          right = Math.max(right, u);
        }
        a = x;
        b = h;
      }
      const offset = y * this.cols;
      if (right > left)
        this.pixels.fill(
          ink,
          offset + Math.max(0, Math.ceil(left)),
          offset + Math.min(this.cols, Math.ceil(right)),
        );
    }
  }
}
