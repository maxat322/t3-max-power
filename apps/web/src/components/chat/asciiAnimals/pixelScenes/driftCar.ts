import { lerp, TAU } from "../math";
import type { Grid, Ink, Point } from "./driftGrid";

type Vertex = [number, number, number];
export type Project = (x: number, y: number, z: number) => Point;

function body(grid: Grid, project: Project, spin: number, steering: number) {
  function face(color: Ink, ...vertices: Vertex[]) {
    grid.face(
      color,
      vertices.map((v) => project(...v)),
    );
  }
  function line(color: Ink, a: Vertex, b: Vertex) {
    grid.line(color, project(...a), project(...b));
  }
  const across = (
    color: Ink,
    x: number,
    w: number,
    z: number,
    end: number,
    width: number,
    h: number,
  ) => face(color, [x, -w, z], [x, w, z], [end, width, h], [end, -width, h]);

  function wheel(x: number, side: number, alloy = false) {
    const turn = x > 0 ? steering : 0;
    const sin = Math.sin(turn);
    const cos = Math.cos(turn);
    const camber = alloy ? 0.16 * sin : 0;
    const tire = (radius: number, depth: number, a: number): Vertex => {
      const u = radius * Math.cos(a) * (alloy ? 0.93 : 1);
      const height = radius * Math.sin(a);
      const v = depth * (alloy ? 0.83 : 1) + height * camber;
      return [
        x + u * cos - v * sin,
        side * 0.94 + v * cos + u * sin,
        (0.39 + height) * (alloy ? 0.883 : 1),
      ];
    };
    const disc = (color: Ink, r: number, d: number) =>
      face(color, ...Array.from({ length: 28 }, (_, i) => tire(r, d, (i * TAU) / 28)));
    if (!alloy) {
      disc("black", 0.447, -0.12);
      for (let i = 0; i < 16; i++) {
        const a = (i * TAU) / 32,
          b = ((i + 1) * TAU) / 32;
        face(
          i % 3 === 0 ? "rubber" : "black",
          tire(0.4, -0.14, a),
          tire(0.4, 0.14, a),
          tire(0.4, 0.14, b),
          tire(0.4, -0.14, b),
        );
      }
    }
    disc("black", 0.407, 0.145);
    if (alloy) {
      disc("shadow", 0.341, 0.15);
      disc("frost", 0.323, 0.154);
      disc("trim", 0.292, 0.157);
      disc("black", 0.261, 0.16);
      for (let j = 0; j < 5; j++) {
        const a = spin + (j * TAU) / 5;
        face(
          "frost",
          tire(0.07, 0.166, a - 0.45),
          tire(0.305, 0.166, a - 0.127),
          tire(0.305, 0.166, a + 0.127),
          tire(0.07, 0.166, a + 0.45),
        );
        line("pearl", tire(0.085, 0.17, a - 0.39), tire(0.29, 0.17, a - 0.12));
      }
      disc("silver", 0.108, 0.17);
      disc("charcoal", 0.042, 0.174);
      if (x > 0) {
        // The chase camera sees the rear half of the tread as the rim turns edge-on.
        const tread = (depth: number, i: number) => {
          const point = tire(0.407, depth, (i * TAU) / 32);
          // At shallow angles the wing hides the inner shoulder of the tyre.
          point[1] = Math.max(point[1], 1);
          return point;
        };
        const arc = (depth: number, steps: number) =>
          Array.from({ length: 2 * steps + 1 }, (_, i) => tread(depth, 16 - steps + i));
        face(
          "black",
          ...arc(-0.16, 6),
          tread(-0.1, 23),
          tread(0, 24),
          tread(0.1, 23),
          ...arc(0.145, 6).reverse(),
          tread(0.08, 9),
          tread(0, 8),
          tread(-0.08, 9),
        );
        for (const center of [-0.09, 0, 0.09]) {
          face("rubber", ...arc(center - 0.028, 5), ...arc(center + 0.028, 5).reverse());
        }
      }
      return;
    }
    disc("steel", 0.32, 0.15);
    disc("chrome", 0.289, 0.155);
    disc("black", 0.235, 0.16);
    for (let i = 0; i < 6; i++) {
      const a = spin + (i * TAU) / 6;
      face(
        "steel",
        tire(0.06, 0.17, a - 0.45),
        tire(0.27, 0.17, a + 0.04),
        tire(0.27, 0.17, a + 0.32),
        tire(0.06, 0.17, a + 0.6),
      );
    }
    disc("edge", 0.077, 0.18);
  }
  return { face, line, across, wheel };
}

export function coupe(grid: Grid, project: Project, spin: number, steering: number) {
  const { face, line, across, wheel } = body(grid, project, spin, steering);
  across("black", -2.23, 1, 0.1, 2.25, 1, 0.1);
  across("red", -2.25, 0.98, 0.86, -2.24, 1, 0.14);
  for (const s of [-1, 1]) {
    const side = (ink: Ink, ...coords: [number, number][]) =>
      face(ink, ...coords.map(([x, z]): Vertex => [x, s * 1.015, z]));
    side(
      "red",
      [-2.25, 0.83],
      [-0.8, 0.89],
      [1.68, 0.78],
      [2.28, 0.6],
      [2.28, 0.13],
      [-2.18, 0.13],
    );
    side(
      "paint",
      [-2.25, 0.83],
      [-0.8, 0.89],
      [1.68, 0.78],
      [2.28, 0.6],
      [2.28, 0.49],
      [-2.22, 0.63],
    );
    side("wine", [-2.18, 0.32], [2.28, 0.19], [2.29, 0.1], [-2.16, 0.1]);
    side("black", [-1.28, 0.77], [-0.27, 0.71], [0.65, 0.18], [-0.2, 0.19]);
    side("hot", [-0.62, 0.76], [-0.43, 0.74], [0.52, 0.19], [0.32, 0.19]);
    side("edge", [-0.28, 0.74], [-0.15, 0.74], [0.81, 0.18], [0.69, 0.18]);
    line("hot", [-2.22, s * 1.02, 0.85], [1.8, s * 1.02, 0.74]);
    line("paint", [-1.12, s * 1.05, 0.14], [1.17, s * 1.05, 0.14]);
    for (const x of [-1.44, 1.42]) {
      for (let j = 0; j < 14; j++) {
        const angle = ((j - 1) * Math.PI) / 12;
        const arch = (a: number, r: number): Vertex => [
          x + r * Math.cos(a),
          s * 1.055,
          0.39 + r * Math.sin(a),
        ];
        face(
          "hot",
          arch(angle, 0.49),
          arch(angle, 0.42),
          arch(angle + 0.27, 0.42),
          arch(angle + 0.27, 0.49),
        );
      }
      wheel(x, s);
    }
  }

  across("paint", -2.26, 0.98, 0.86, -1.59, 1.01, 0.92);
  across("hot", -1.59, 1.01, 0.92, 0.97, 0.99, 0.83);
  across("paint", 0.97, 0.99, 0.83, 2.19, 0.95, 0.68);
  across("hot", 2.19, 0.95, 0.68, 2.31, 0.91, 0.58);
  for (const s of [-1, 1]) {
    face(
      "edge",
      [1, s * 0.84, 0.84],
      [1, s * 0.95, 0.84],
      [2.2, s * 0.91, 0.69],
      [2.1, s * 0.77, 0.71],
    );
    face("red", [1.08, s * 0.4, 0.83], [1.08, s * 0.72, 0.83], [2.13, s * 0.72, 0.69]);
    for (let j = 0; j < 3; j++) {
      const x = 1.19 + j * 0.15,
        z = 0.82 - j * 0.018;
      face(
        "black",
        [x, s * 0.16, z],
        [x, s * 0.56, z],
        [x + 0.09, s * 0.54, z - 0.01],
        [x + 0.09, s * 0.18, z - 0.01],
      );
    }
    line("edge", [-2.23, s * 0.93, 0.88], [-1.63, s * 0.95, 0.92]);
  }
  for (const s of [-1, 1]) {
    face(
      "black",
      [-2.13, s * 0.65, 0.86],
      [-1.98, s * 0.65, 0.86],
      [-2.1, s * 0.65, 1.18],
      [-2.25, s * 0.65, 1.18],
    );
    face(
      "brake",
      [-2.27, s * 0.49, 0.88],
      [-2.27, s * 0.97, 0.88],
      [-2.18, s * 0.97, 0.88],
      [-2.18, s * 0.49, 0.88],
    );
  }
  across("black", -2.35, 1.09, 1.16, -2.12, 1.09, 1.2);
  line("hot", [-2.35, -1.09, 1.16], [-2.35, 1.09, 1.16]);

  across("glass", -1.72, 0.84, 0.93, -0.9, 0.7, 1.31);
  for (let j = 0; j < 4; j++)
    across(
      "black",
      -1.65 + j * 0.17,
      0.78,
      0.96 + j * 0.079,
      -1.58 + j * 0.17,
      0.78,
      1 + j * 0.079,
    );
  across("black", 0.24, 0.74, 1.32, 1.09, 0.9, 0.84);
  across("glass", 0.25, 0.7, 1.31, 0.93, 0.85, 0.92);
  across("blue", 0.26, 0.68, 1.31, 0.43, 0.73, 1.21);
  face("blue", [0.38, -0.55, 1.24], [0.38, -0.36, 1.24], [0.93, -0.63, 0.93], [0.93, -0.82, 0.93]);
  across("paint", -0.97, 0.73, 1.31, 0.26, 0.74, 1.32);
  across("hot", -0.89, 0.7, 1.32, 0.17, 0.71, 1.33);
  for (const s of [-1, 1]) {
    face(
      "red",
      [-0.91, s * 0.09, 1.33],
      [-0.91, s * 0.19, 1.33],
      [0.22, s * 0.19, 1.33],
      [0.22, s * 0.09, 1.33],
    );
    face(
      "wine",
      [1.08, s * 0.09, 0.83],
      [1.08, s * 0.19, 0.83],
      [2.25, s * 0.19, 0.66],
      [2.25, s * 0.09, 0.66],
    );
  }
  for (const s of [-1, 1]) {
    face(
      "paint",
      [-1.8, s * 0.9, 0.91],
      [-0.94, s * 0.72, 1.32],
      [0.27, s * 0.73, 1.32],
      [1.13, s * 0.9, 0.83],
    );
    face(
      "black",
      [-1.48, s * 0.89, 0.93],
      [-0.85, s * 0.74, 1.27],
      [0.22, s * 0.75, 1.28],
      [0.98, s * 0.89, 0.88],
    );
    face(
      "glass",
      [-0.52, s * 0.76, 1.23],
      [0.18, s * 0.76, 1.23],
      [0.87, s * 0.88, 0.91],
      [-0.51, s * 0.88, 0.92],
    );
    face(
      "glass",
      [-1.31, s * 0.88, 0.95],
      [-0.82, s * 0.76, 1.23],
      [-0.67, s * 0.76, 1.23],
      [-0.68, s * 0.88, 0.94],
    );
    line("edge", [-0.93, s * 0.72, 1.32], [0.27, s * 0.73, 1.32]);
    line("hot", [0.27, s * 0.73, 1.32], [1.1, s * 0.9, 0.84]);
    face(
      "black",
      [0.68, s * 0.88, 0.91],
      [0.51, s * 1.18, 1.03],
      [0.77, s * 1.21, 1.03],
      [0.85, s * 0.86, 0.91],
    );
    line("hot", [0.53, s * 1.18, 1.05], [0.75, s * 1.21, 1.05]);
  }
  across("red", 2.31, 0.93, 0.62, 2.34, 0.99, 0.13);
  across("paint", 2.32, 0.98, 0.49, 2.33, 0.99, 0.37);
  across("black", 2.31, 0.93, 0.61, 2.32, 0.95, 0.47);
  across("black", 2.34, 0.54, 0.36, 2.35, 0.61, 0.16);
  across("black", 2.35, 1.06, 0.14, 2.41, 1.08, 0.06);
  line("hot", [2.41, -1.08, 0.08], [2.41, 1.08, 0.08]);
  for (const s of [-1, 1]) {
    face(
      "black",
      [2.34, s * 0.69, 0.36],
      [2.34, s * 0.94, 0.39],
      [2.35, s * 0.95, 0.19],
      [2.35, s * 0.7, 0.19],
    );
    face(
      "steel",
      [2.19, s * 0.47, 0.69],
      [2.18, s * 0.92, 0.69],
      [2.33, s * 0.9, 0.495],
      [2.33, s * 0.54, 0.5],
    );
    line("rubber", [2.33, s * 0.54, 0.5], [2.33, s * 0.91, 0.5]);
    line("edge", [2.36, s * 0.76, 0.23], [2.36, s * 0.89, 0.23]);
  }
  // The bonnet covers the inside edge of each countersteered tyre.
  for (const s of [-1, 1]) {
    const corner = (x: number, y: number): Vertex => [
      1.44 + x * Math.cos(steering) - y * Math.sin(steering),
      s * 0.986 + x * Math.sin(steering) + y * Math.cos(steering),
      0.39,
    ];
    const tip = Math.sign(s * steering) * 0.41;
    face("rubber", corner(0, -0.145), corner(tip, -0.145), corner(tip, 0.145), corner(0, 0.145));
    line("steel", corner(tip, 0.124 * s), corner(0, 0.124 * s));
  }
}

// Round the fixed 3D contours once. The same curves then follow the camera
// through a drift, including when the visible side changes.
function rounded(...corners: Vertex[]): Vertex[] {
  const points: Vertex[] = [];
  for (const [i, b] of corners.entries()) {
    const a = corners[(i + corners.length - 1) % corners.length]!;
    const c = corners[(i + 1) % corners.length]!;
    for (let j = 0; j < 6; j++) {
      const t = j / 6,
        u = 0.5 * (1 - t) ** 2,
        v = 0.5 * t * t;
      const axis = (k: 0 | 1 | 2) => u * a[k] + (1 - u - v) * b[k] + v * c[k];
      points.push([axis(0), axis(1), axis(2)]);
    }
  }
  return points;
}

// Each station defines the roof edge and the rise towards the centreline.
// A long shallow crown keeps the saloon profile as the camera moves around it.
const roof = rounded(
  [-1.89, 0.946, 0.974],
  [-1.81, 0.94, 1.008],
  [-1.495, 0.866, 1.149],
  [-1.098, 0.757, 1.294],
  [-0.901, 0.708, 1.347],
  [-0.579, 0.702, 1.368],
  [-0.063, 0.71, 1.353],
  [0.26, 0.727, 1.318],
  [0.455, 0.75, 1.273],
  [0.692, 0.8, 1.174],
  [0.923, 0.893, 1.036],
  [1.157, 0.973, 0.86],
  [1.2, 0.972, 0.847],
  [-1.79, 0.954, 0.943],
).flatMap(([x, y, z]) => {
  const crown = 0.041 * Math.max(0, (z - 0.985) / 0.38);
  const cuts = crown > 0 ? [-1, -0.94, -0.82, -0.55, 0, 0.55, 0.82, 0.94, 1] : [-1, 1];
  return cuts.map((t): Vertex => [x, y * t, z + crown * (1 - 0.84 * t * t - 0.74 * t ** 10)]);
});

function silhouette(project: Project, vertices: Vertex[]) {
  const points = vertices.map((p) => project(...p)).sort(([x], [u]) => x - u);
  const hull: Point[] = [];
  function append(p: Point, start: number) {
    while (hull.length >= start + 2) {
      const [x, y] = hull[hull.length - 2]!,
        [u, v] = hull[hull.length - 1]!;
      if ((u - x) * (p[1] - y) > (v - y) * (p[0] - x)) break;
      hull.pop();
    }
    hull.push(p);
  }
  for (const p of points) append(p, 0);
  const end = hull.length - 1;
  for (let i = points.length - 2; i >= 0; i--) append(points[i]!, end);
  hull.pop();
  return hull;
}

const sideGlass = rounded(
  [-1.16, 0.943, 0.964],
  [-1.139, 0.914, 1.028],
  [-1.014, 0.845, 1.18],
  [-0.854, 0.756, 1.297],
  [-0.778, 0.745, 1.317],
  [-0.514, 0.738, 1.324],
  [-0.148, 0.741, 1.307],
  [0.172, 0.751, 1.281],
  [0.421, 0.769, 1.233],
  [0.702, 0.839, 1.106],
  [0.949, 0.915, 0.935],
  [1.043, 0.946, 0.871],
  [1.021, 0.947, 0.859],
  [-0.119, 0.95, 0.912],
  [-1.136, 0.948, 0.963],
);
const rearFrame = rounded(
  [-1.856, -0.919, 0.972],
  [-1.781, -0.93, 1.01],
  [-1.034, -0.731, 1.278],
  [-0.91, -0.662, 1.333],
  [-0.872, 0, 1.368],
  [-0.91, 0.662, 1.333],
  [-1.034, 0.731, 1.278],
  [-1.781, 0.93, 1.01],
  [-1.856, 0.919, 0.972],
  [-1.883, 0, 0.965],
);
const rearGlass = rounded(
  [-1.747, -0.784, 1.017],
  [-1.607, -0.786, 1.078],
  [-1.053, -0.653, 1.259],
  [-0.989, -0.59, 1.293],
  [-0.944, -0.377, 1.315],
  [-0.929, 0, 1.328],
  [-0.944, 0.377, 1.315],
  [-0.954, 0.551, 1.31],
  [-0.976, 0.618, 1.276],
  [-1.216, 0.741, 1.146],
  [-1.493, 0.789, 1.04],
  [-1.586, 0.791, 1.018],
  [-1.747, 0.622, 1.004],
  [-1.791, 0, 0.999],
  [-1.784, -0.613, 1.004],
);

const mirror = rounded(
  [0.936, 1.015, 0.87],
  [0.937, 1.018, 0.987],
  [0.969, 1.058, 1.008],
  [1.086, 1.197, 1.004],
  [1.102, 1.208, 0.97],
  [1.108, 1.201, 0.878],
  [1.077, 1.178, 0.86],
  [0.957, 1.042, 0.857],
);
const reflector = mirror.map(([x, y, z]): Vertex => [
  lerp(0.987, x, 0.69),
  lerp(1.114, y, 0.69),
  lerp(0.928, z, 0.73),
]);
const opposite = ([x, y, z]: Vertex): Vertex => [x, -y, z];
const farMirror = mirror.map(opposite);
const farReflector = reflector.map(opposite);

const fuelDoor = rounded(
  [-1.875, 1, 0.941],
  [-1.622, 1, 0.94],
  [-1.606, 1, 0.906],
  [-1.608, 1, 0.786],
  [-1.636, 1, 0.777],
  [-1.864, 1, 0.778],
  [-1.881, 1, 0.8],
  [-1.881, 1, 0.926],
);
const fuelInset = fuelDoor.map(([x, y, z]): Vertex => [
  lerp(-1.74, x, 0.84),
  y,
  lerp(0.861, z, 0.74),
]);

const rear = (y: number, z: number): Vertex => {
  const lip = Math.max(0, 0.241 - z);
  const trunk = Math.max(0, z - 0.758);
  return [-2.615 + 0.225 * y ** 6 + trunk * 0.372 - 0.78 * lip, y * (1 + lip * 0.22), z];
};

const crossSection = (z: number) => Array.from({ length: 25 }, (_, i) => rear(1 - i / 12, z));
const trunkEdge = crossSection(0.986);
const rearShell = [
  ...trunkEdge,
  ...crossSection(0.758),
  ...crossSection(0.241),
  ...crossSection(0.093),
];
const deck: Vertex[] = [[-1.73, -0.944, 0.991], [-1.73, 0.944, 0.991], ...trunkEdge];
const rearAxle = -1.31;
const rearTires = [-1, 1].map((side) =>
  [0.8, 1.055].flatMap((y) =>
    Array.from({ length: 32 }, (_, i): Vertex => {
      const a = (i * TAU) / 32;
      return [rearAxle + 0.378 * Math.cos(a), side * y, 0.344 + 0.36 * Math.sin(a)];
    }),
  ),
);
const bow = Array.from({ length: 33 }, (_, i) => (i * Math.PI) / 32);
const plateDigits = ["1110111", "1010101", "1110101", "0010101", "1110111"];

export function markII(
  grid: Grid,
  project: Project,
  spin: number,
  angle: number,
  steering: number,
  sign: number,
  braking: boolean,
) {
  const { face, line, across, wheel } = body(grid, project, spin, steering);
  const side = (ink: Ink, ...p: [number, number][]) =>
    face(ink, ...p.map(([x, z]): Vertex => [x, 1, z]));
  const axles = [1.611, rearAxle];
  // At grazing angles the door and mirror sit behind the rear quarter.
  const sideVisible = angle > 0.102;
  if (!sideVisible) {
    face("pearl", ...mirror);
    face("charcoal", ...reflector);
  }
  face("pearl", ...farMirror);
  face("charcoal", ...farReflector);
  across("void", -2.06, 0.961, 0, 2.33, 0.983, 0);
  across("black", -2.49, 0.95, 0.13, 2.4, 0.95, 0.13);
  for (const tire of rearTires) grid.face("black", silhouette(project, tire));
  across("frost", 2.51, 0.916, 0.619, 1.11, 0.96, 0.863);

  side(
    "silver",
    [-2.46, 0.103],
    [-2.39, 0.825],
    [-2.31, 0.985],
    [-1.71, 1.006],
    [1.28, 0.867],
    [2.25, 0.708],
    [2.513, 0.57],
    [2.534, 0.176],
    [2.378, 0.104],
  );
  side(
    "frost",
    [-2.39, 0.813],
    [-2.332, 0.986],
    [-1.747, 1.002],
    [1.272, 0.87],
    [2.203, 0.726],
    [2.507, 0.566],
    [2.398, 0.48],
    [-2.39, 0.592],
  );
  side("pearl", [-2.36, 0.956], [-1.81, 1.002], [1.319, 0.875], [2.24, 0.704], [1.027, 0.833]);
  side("shadow", [-2.39, 0.228], [2.5, 0.251], [2.5, 0.118], [-2.46, 0.105]);
  side("frost", [-1.055, 0.187], [1.163, 0.215], [1.14, 0.074], [-1.088, 0.061]);
  line("pearl", [-1.061, 1, 0.077], [1.144, 1, 0.089]);
  side("frost", [1.819, 0.25], [2.574, 0.288], [2.629, 0.118], [1.874, 0.111]);
  side("pearl", [1.899, 0.143], [2.636, 0.163], [2.68, 0.112], [1.893, 0.08]);
  side("trim", [2.357, 0.612], [2.51, 0.567], [2.556, 0.481], [2.407, 0.487]);
  side("signal", [2.399, 0.582], [2.501, 0.555], [2.52, 0.495], [2.429, 0.495]);
  line("frost", [-0.91, 1, 0.429], [1.063, 1, 0.411]);
  line("shadow", [-0.91, 1, 0.393], [1.063, 1, 0.377]);
  for (const x of [-1.059, -0.124, 1.14]) {
    const shift = x < -1 ? 0.141 : 0.046;
    line("shadow", [x, 1, 0.902 - x * 0.042], [x - 0.03, 1, 0.623]);
    line("shadow", [x - 0.03, 1, 0.623], [x + shift, 1, x < -1 ? 0.471 : 0.221]);
    if (x < 0.5) {
      side(
        "shadow",
        [x + 0.112, 0.796],
        [x + 0.316, 0.792],
        [x + 0.311, 0.721],
        [x + 0.121, 0.719],
      );
      line("pearl", [x + 0.131, 1, 0.77], [x + 0.29, 1, 0.77]);
    }
  }
  if (sign < 0) {
    face("shadow", ...fuelDoor);
    face("frost", ...fuelInset);
  }
  for (const x of axles) {
    const arch = (a: number, r: number): Vertex => [
      x + Math.cos(a) * r * 0.93,
      1.044,
      (0.39 + Math.sin(a) * r) * 0.883,
    ];

    face("frost", ...bow.map((a) => arch(a, 0.465)));
    face("silver", ...bow.map((a) => arch(a, 0.445)));
    if (x > 0) {
      face("void", [x + 0.39, 1.044, 0.09], ...bow.map((a) => arch(a, 0.42)), [
        x - 0.39,
        1.044,
        0.09,
      ]);
    }
    wheel(x, 1, true);
  }

  const frame = silhouette(project, roof);
  grid.face("pearl", frame);
  // Keep the pillars visible when the glass and roof fall on the same row.
  grid.face(
    "pearl",
    frame.map(([x, y]) => [x, y - 0.75]),
  );
  if (sideVisible) {
    face("charcoal", ...sideGlass);
    face(
      "black",
      [-0.15, 0.741, 1.304],
      [-0.103, 0.741, 1.297],
      [-0.008, 0.952, 0.908],
      [-0.051, 0.952, 0.911],
    );
    face(
      "trim",
      [-1.143, 0.949, 0.963],
      [1.048, 0.946, 0.864],
      [1.055, 0.946, 0.85],
      [-1.14, 0.949, 0.948],
    );
  }
  face("pearl", ...rearFrame);
  face("charcoal", ...rearGlass);
  face(
    "trim",
    [-1.56, -0.535, 1.086],
    [-1.243, -0.279, 1.209],
    [-1.294, -0.272, 1.19],
    [-1.6, -0.52, 1.069],
  );
  face(
    "trim",
    [-1.564, -0.429, 1.08],
    [-1.297, -0.204, 1.189],
    [-1.317, -0.198, 1.181],
    [-1.583, -0.417, 1.073],
  );
  face(
    "black",
    [-1.775, 0.177 * sign, 1.021],
    [-1.298, -0.225 * sign, 1.182],
    [-1.313, -0.242 * sign, 1.175],
    [-1.776, 0.14 * sign, 1.016],
  );
  if (sideVisible) {
    face(
      "pearl",
      [1.026, 0.916, 0.84],
      [0.92, 1.041, 0.923],
      [1.049, 1.114, 0.871],
      [1.119, 0.982, 0.833],
    );
    face("pearl", ...mirror);
    face("charcoal", ...reflector);
  }
  face("pearl", ...deck);
  grid.face("frost", silhouette(project, rearShell));
  const band = (ink: Ink, y0: number, y1: number, z0: number, z1: number) => {
    const n = Math.ceil((y1 - y0) * 11);
    const panel: Vertex[] = [];
    for (let i = 0; i <= n; i++) panel.push(rear(lerp(y0, y1, i / n), z0));
    for (let i = n; i >= 0; i--) panel.push(rear(lerp(y0, y1, i / n), z1));
    face(ink, ...panel);
  };
  face("frost", rear(0.866, 0.989), [-1.88, 0.973, 0.991], [-1.956, 1, 0.789], rear(0.999, 0.781));
  face("silver", rear(0.993, 0.807), [-1.893, 1, 0.806], [-1.662, 1, 0.159], rear(0.979, 0.177));
  face("frost", rear(0.985, 0.672), [-1.733, 1, 0.613], [-1.733, 1, 0.596], rear(0.985, 0.61));
  face("frost", rear(0.965, 0.238), [-1.682, 1, 0.195], [-1.675, 1, 0.058], rear(0.962, 0.093));
  face("pearl", rear(0.957, 0.137), [-1.675, 1, 0.084], [-1.675, 1, 0.073], rear(0.963, 0.093));
  band("frost", -0.968, 0.968, 0.228, 0.788);
  band("silver", -1, 1, 0.201, 0.29);
  band("frost", -1, 1, 0.135, 0.234);
  band("pearl", -1, 1, 0.106, 0.144);
  band("shadow", -1, 1, 0.093, 0.119);
  band("pearl", -0.986, 0.986, 0.563, 0.674);
  band("frost", -0.976, 0.976, 0.796, 0.983);
  band("pearl", -0.899, 0.899, 0.925, 0.986);
  band("black", -0.991, 0.991, 0.653, 0.811);
  band("garnet", -0.987, 0.987, 0.68, 0.789);
  band("red", -0.258, 0.258, 0.692, 0.756);
  for (const s of [-1, 1]) {
    const lens = (ink: Ink, a: number, b: number, low: number, high: number) =>
      band(ink, s < 0 ? -b : a, s < 0 ? -a : b, low, high);
    lens("trim", 0.258, 0.373, 0.677, 0.781);
    lens("steel", 0.274, 0.346, 0.715, 0.761);
    lens(braking ? "tail" : "red", 0.38, 0.858, 0.673, 0.794);
    lens(braking ? "hot" : "tail", 0.405, 0.842, 0.697, 0.724);
    if (braking) lens("tail", 0.417, 0.831, 0.758, 0.789);
    lens("signal", 0.858, 0.973, 0.681, 0.781);
    lens("garnet", 0.376, 0.977, 0.725, 0.741);
    line("silver", rear(s * 0.823, 0.807), rear(s * 0.764, 0.986));
  }
  face(
    "black",
    rear(0.972, 0.81),
    [-2.232, 1, 0.794],
    [-2.12, 1, 0.768],
    [-2.019, 1, 0.682],
    [-2.014, 1, 0.638],
    rear(0.978, 0.652),
  );
  face(
    "garnet",
    rear(0.979, 0.783),
    [-2.232, 1, 0.768],
    [-2.108, 1, 0.732],
    [-2.048, 1, 0.666],
    rear(0.981, 0.677),
  );
  face(
    "signal",
    rear(0.962, 0.774),
    [-2.264, 1, 0.751],
    [-2.19, 1, 0.726],
    [-2.128, 1, 0.681],
    rear(0.98, 0.682),
  );
  line("garnet", rear(0.979, 0.742), [-2.085, 1, 0.703]);
  across("silver", -2.616, 0.326, 0.594, -2.622, 0.264, 0.307);
  across("shadow", -2.623, 0.286, 0.575, -2.627, 0.268, 0.321);
  across("pearl", -2.63, 0.244, 0.552, -2.63, 0.244, 0.363);
  const oval = (ink: Ink, x: number, y: number, z: number, w: number, h: number) => {
    face(
      ink,
      ...Array.from({ length: 32 }, (_, i): Vertex => [
        x,
        y + w * Math.cos((i * TAU) / 32),
        z + h * Math.sin((i * TAU) / 32),
      ]),
    );
  };
  const [px, py] = project(-2.63, 0, 0.457);
  const [right, top] = project(-2.63, sign * 0.244, 0.552);
  if (right - px >= 4 && py - top >= 2.5) {
    for (const [row, bits] of plateDigits.entries()) {
      for (let col = 0; col < bits.length; col++) {
        if (bits[col] === "1") grid.put(Math.round(px) + col - 3, Math.round(py) + row - 2, "trim");
      }
    }
  } else if (right - px >= 2) {
    grid.put(Math.round(px) - 1, Math.round(py), "trim");
    grid.put(Math.round(px) + 1, Math.round(py), "trim");
  }
  oval("shadow", -2.584, 0, 0.89, 0.059, 0.042);
  oval("pearl", -2.592, 0, 0.89, 0.04, 0.027);
  line("trim", rear(0, 0.912), rear(0, 0.857));
  oval("shadow", -2.68, sign * 0.685, 0.183, 0.105, 0.082);
  oval("void", -2.686, sign * 0.685, 0.183, 0.078, 0.063);
}
