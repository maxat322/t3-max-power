import {
  createPixelScene,
  type PixelKey,
  tyreMarks,
} from "../src/components/chat/asciiAnimals/pixelScenes";
import type { Scene } from "./player";

function scene(name: string, key: PixelKey): Scene {
  const saved = key === "freestyle" ? tyreMarks() : undefined;
  return {
    name,
    key,
    create: (canvas, thumbnail) =>
      createPixelScene(key, canvas, thumbnail || !saved ? {} : { marks: saved }),
  };
}

export const driftScenes = [
  scene("Вид сверху", "freestyle"),
  scene("Погоня", "chase"),
  scene("Чёрная дыра", "blackHole"),
];
