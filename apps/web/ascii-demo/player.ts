import { ANIMALS } from "../src/components/chat/asciiAnimals/animals";
import { Flock, type Animal, type Creature } from "../src/components/chat/asciiAnimals/flock";
import { AsciiRenderer, type Theme } from "../src/components/chat/asciiAnimals/renderer";

const step = 1 / 60;

function scene<C extends Creature>(name: string, animal: Animal<C>) {
  return {
    name,
    key: animal.key,
    create(canvas: HTMLCanvasElement, thumbnail = false) {
      const portrait = thumbnail && animal.speed > 0;
      const tuning = { ...animal.defaults };
      if (portrait) {
        tuning.farthest = 1;
        tuning.size = (animal === ANIMALS.sakura ? 1.48 : 1.65) / animal.scale;
      }
      const renderer = new AsciiRenderer(canvas, tuning);
      renderer.setFontFamily("Consolas, monospace");
      renderer.setAnimal(animal, tuning);
      renderer.setTheme("dark");
      const flock = new Flock(animal, tuning, portrait ? 1 : undefined);
      let remainder = 0;
      function draw(seconds: number) {
        remainder += seconds;
        while (remainder >= step) {
          flock.step(step);
          remainder -= step;
        }
        renderer.render(flock, seconds);
      }
      return {
        draw,
        theme(theme: Theme) {
          renderer.setTheme(theme);
          draw(0);
        },
        resize(width: number, height: number, dpr: number) {
          if (!width || !height) return;
          renderer.resize(width, height, dpr);
          flock.resize(width, height);
          if (portrait) {
            const subject = flock.creatures[0]!;
            subject.x = width * (animal.key === "koi" ? 0.67 : 0.5);
            subject.y = height / 2;
            animal.enter?.(subject, flock);
          }
          draw(flock.time === 0 ? step : 0);
        },
        tap(x: number, y: number) {
          flock.startle(x, y);
        },
      };
    },
  };
}

export const collections = [
  [
    scene("Галактика", ANIMALS.galaxy),
    scene("Аквариум", ANIMALS.aquarium),
    scene("Котики", ANIMALS.cats),
    scene("Сакура", ANIMALS.sakura),
    scene("Черепахи", ANIMALS.turtles),
    scene("Полярное сияние", ANIMALS.aurora),
    scene("Пчёлы", ANIMALS.bees),
    scene("Метеоры", ANIMALS.meteors),
    scene("Летучие мыши", ANIMALS.bats),
    scene("Цифровой дождь", ANIMALS.matrix),
    scene("Светлячки", ANIMALS.fireflies),
  ],
  [
    scene("Журавли", ANIMALS.cranes),
    scene("Карпы кои", ANIMALS.koi),
    scene("Бабочки", ANIMALS.butterflies),
    scene("Медузы", ANIMALS.jellyfish),
    scene("Стрекозы", ANIMALS.dragonflies),
    scene("Лягушки", ANIMALS.frogs),
    scene("Крабы", ANIMALS.crabs),
  ],
] as const;

export type Scene = (typeof collections)[number][number];

export function play(canvas: HTMLCanvasElement, selected: Scene) {
  const view = selected.create(canvas);
  const resize = new ResizeObserver(() => {
    view.resize(canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 1.5));
  });
  resize.observe(canvas);

  let timer = 0;
  let previous = 0;
  let speed = 0;
  function tick() {
    const now = performance.now();
    view.draw(Math.min(0.1, (now - previous) / 1000) * speed);
    previous = now;
    timer = window.setTimeout(tick, Math.max(0, 1000 / 24 - (performance.now() - now)));
  }
  function schedule() {
    clearTimeout(timer);
    if (speed && !document.hidden) {
      previous = performance.now();
      timer = window.setTimeout(tick, 1000 / 24);
    }
  }
  function tap(event: PointerEvent) {
    if (speed || selected.key === "freestyle") view.tap(event.offsetX, event.offsetY);
  }
  document.addEventListener("visibilitychange", schedule);
  canvas.addEventListener("pointerdown", tap);
  return {
    theme: view.theme,
    setSpeed(next: number) {
      speed = next;
      schedule();
    },
    destroy() {
      clearTimeout(timer);
      resize.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      canvas.removeEventListener("pointerdown", tap);
    },
  };
}
