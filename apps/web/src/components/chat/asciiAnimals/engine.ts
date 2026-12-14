import { observeResize } from "~/lib/observeResize";
import { ANIMALS, type AnimalKey } from "./animals";
import { Flock, type Animal, type Tuning } from "./flock";
import type { RGB } from "./ink";
import { AsciiRenderer, type Theme } from "./renderer";

const FRAME_MS = 1000 / 24;
const STEP = 1 / 60;
const resolve = (animal: AnimalKey | Animal<any>) =>
  typeof animal === "string" ? ANIMALS[animal] : animal;
const MAX_STEPS = 4;

/** Drives Flock + AsciiRenderer on a canvas with pause off-screen and reduced-motion support. */
export class AnimalEngine {
  tuning: Tuning;
  animal: Animal<any>;
  private flock: Flock<any>;
  private renderer: AsciiRenderer;
  private count: number | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private last = 0;
  private acc = 0;
  private lastWidth = 0;
  private lastHeight = 0;
  private lastDpr = 0;
  private visible = true;
  private reducedMotion: MediaQueryList;
  private stopResize: () => void;
  private intersectionObserver: IntersectionObserver;
  private disposed = false;
  private exitStartedAt: number | null = null;
  private exitDurationMs = 780;
  private exitTimer: ReturnType<typeof setTimeout> | null = null;
  private onExitComplete: (() => void) | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    {
      animal = "cranes",
      count,
      theme = "dark",
      background = null,
      tuning,
    }: {
      animal?: AnimalKey | Animal<any>;
      count?: number;
      theme?: Theme;
      background?: RGB | null;
      tuning?: Partial<Tuning>;
    } = {},
  ) {
    this.count = count;
    this.animal = resolve(animal);
    this.tuning = { ...this.animal.defaults, ...tuning } as Tuning;
    this.flock = new Flock(this.animal, this.tuning, count);
    const fontFamily = getComputedStyle(canvas).fontFamily;
    this.renderer = new AsciiRenderer(canvas, this.tuning);
    this.renderer.setFontFamily(fontFamily);
    this.renderer.setAnimal(this.animal, this.tuning);
    this.renderer.setBackground(background);
    this.renderer.setTheme(theme);
    const ownerWindow = canvas.ownerDocument.defaultView ?? window;
    this.reducedMotion = ownerWindow.matchMedia("(prefers-reduced-motion: reduce)");

    this.stopResize = observeResize(canvas, () => this.resize());
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.visible = entry?.isIntersecting ?? true;
      this.schedule();
    });
    this.intersectionObserver.observe(canvas);

    this.reducedMotion.addEventListener("change", this.onMotionPreference);
    ownerWindow.addEventListener("pointerdown", this.onPointerDown, { passive: true });
    canvas.ownerDocument.addEventListener("visibilitychange", this.onVisibilityChange);

    this.resize();
    if (this.reducedMotion.matches) {
      canvas.ownerDocument.fonts?.load(`600 16px ${fontFamily}`).then(() => {
        if (!this.disposed && this.reducedMotion.matches) this.drawStill();
      });
    }
    this.schedule();
  }

  destroy() {
    this.disposed = true;
    clearTimeout(this.timer);
    if (this.exitTimer !== null) {
      clearTimeout(this.exitTimer);
      this.exitTimer = null;
    }
    this.stopResize();
    this.intersectionObserver.disconnect();
    this.reducedMotion.removeEventListener("change", this.onMotionPreference);
    const ownerWindow = this.canvas.ownerDocument.defaultView ?? window;
    ownerWindow.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.ownerDocument.removeEventListener("visibilitychange", this.onVisibilityChange);
  }

  setAnimal(animal: AnimalKey | Animal<any>, tuning?: Partial<Tuning>) {
    this.animal = resolve(animal);
    this.tuning = { ...this.animal.defaults, ...tuning } as Tuning;
    this.flock = new Flock(this.animal, this.tuning, this.count);
    this.renderer.setAnimal(this.animal, this.tuning);
    this.lastWidth = 0;
    this.resize();
  }

  set(key: string, value: number | boolean) {
    this.tuning[key] = value;
    if (key === "detail") this.resize();
    else if (key === "hueShift" || key === "grid") this.renderer.restyle();
    if (this.reducedMotion.matches) this.drawStill();
  }

  setTheme(theme: Theme, background?: RGB | null) {
    if (background !== undefined) this.renderer.setBackground(background);
    this.renderer.setTheme(theme);
    if (this.reducedMotion.matches) this.drawStill();
  }

  scatterOut(onComplete: () => void, durationMs = 780) {
    if (this.disposed || this.reducedMotion.matches) {
      onComplete();
      return;
    }
    if (this.exitStartedAt !== null) {
      this.onExitComplete = onComplete;
      return;
    }
    this.exitStartedAt = performance.now();
    this.exitDurationMs = durationMs;
    this.onExitComplete = onComplete;
    this.flock.scatterOut();
    this.exitTimer = setTimeout(() => {
      this.exitTimer = null;
      const done = this.onExitComplete;
      this.onExitComplete = null;
      clearTimeout(this.timer);
      this.timer = undefined;
      done?.();
    }, durationMs);
    this.schedule();
  }

  cancelScatterOut() {
    if (this.exitStartedAt === null) return;
    this.exitStartedAt = null;
    this.onExitComplete = null;
    if (this.exitTimer !== null) {
      clearTimeout(this.exitTimer);
      this.exitTimer = null;
    }
    this.flock.cancelScatterOut();
    this.schedule();
  }

  private resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const ownerWindow = this.canvas.ownerDocument.defaultView ?? window;
    const dpr = Math.min(ownerWindow.devicePixelRatio || 1, 1.5);
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w === this.lastWidth && h === this.lastHeight && dpr === this.lastDpr) return;
    this.lastWidth = w;
    this.lastHeight = h;
    this.lastDpr = dpr;
    this.renderer.resize(w, h, dpr);
    this.flock.resize(w, h);
    if (this.reducedMotion.matches) this.drawStill();
  }

  private schedule() {
    clearTimeout(this.timer);
    if (
      this.disposed ||
      !this.visible ||
      this.canvas.ownerDocument.hidden ||
      this.reducedMotion.matches
    ) {
      return;
    }
    this.last = performance.now();
    this.timer = setTimeout(this.frame, FRAME_MS);
  }

  private frame = () => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= STEP && steps < MAX_STEPS) {
      this.flock.step(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS) this.acc = 0;
    this.renderer.render(this.flock, dt);
    if (
      this.exitStartedAt !== null &&
      (now - this.exitStartedAt >= this.exitDurationMs || this.flock.creatures.length === 0)
    ) {
      // Canvas finished scattering; let the GPU CSS opacity fade finish until exitTimer fires.
      this.timer = undefined;
      return;
    }
    this.timer = setTimeout(this.frame, Math.max(0, FRAME_MS - (performance.now() - now)));
  };

  private drawStill() {
    if (this.flock.time < 4) {
      for (let i = 0; i < 240; i++) this.flock.step(STEP);
    }
    this.renderer.render(this.flock, STEP);
  }

  private onVisibilityChange = () => {
    this.schedule();
  };

  private onMotionPreference = () => {
    if (this.reducedMotion.matches) {
      clearTimeout(this.timer);
      this.drawStill();
    } else {
      this.schedule();
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.reducedMotion.matches || e.target !== this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.flock.startle(e.clientX - rect.left, e.clientY - rect.top);
  };
}
