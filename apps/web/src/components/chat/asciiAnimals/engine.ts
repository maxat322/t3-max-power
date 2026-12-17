import { observeResize } from "~/lib/observeResize";
import { Flock, type Animal } from "./flock";
import type { RGB } from "./ink";
import { AsciiRenderer, type Theme } from "./renderer";

const FRAME_MS = 1000 / 24;
const STEP = 1 / 60;
const MAX_STEPS = 4;

type BackdropView = {
  draw(seconds: number): void;
  resize(width: number, height: number, dpr: number): void;
  tap(x: number, y: number): void;
  theme(theme: Theme, background?: RGB | null): void;
  still?(): void;
  scatterOut?(): void;
  cancelScatterOut?(): void;
  empty?(): boolean;
};

export function createFlockView(canvas: HTMLCanvasElement, animal: Animal): BackdropView {
  const tuning = { ...animal.defaults, grid: 0.75 };
  const flock = new Flock(animal, tuning);
  const renderer = new AsciiRenderer(canvas, tuning);
  renderer.setFontFamily(getComputedStyle(canvas).fontFamily);
  renderer.setAnimal(animal, tuning);
  let acc = 0;
  return {
    resize(w, h, dpr) {
      renderer.resize(w, h, dpr);
      flock.resize(w, h);
    },
    theme(theme, background) {
      if (background !== undefined) renderer.setBackground(background);
      renderer.setTheme(theme);
    },
    draw(dt) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < MAX_STEPS) {
        flock.step(STEP);
        acc -= STEP;
        steps++;
      }
      if (steps === MAX_STEPS) acc = 0;
      renderer.render(flock, dt);
    },
    still() {
      if (flock.time < 4) {
        for (let i = 0; i < 240; i++) flock.step(STEP);
      }
      renderer.render(flock, STEP);
    },
    tap: (x, y) => flock.startle(x, y),
    scatterOut: () => flock.scatterOut(),
    cancelScatterOut: () => flock.cancelScatterOut(),
    empty: () => flock.creatures.length === 0,
  };
}

export class BackdropEngine {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private last = 0;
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
    private view: BackdropView,
    theme: Theme,
    background: RGB | null,
  ) {
    view.theme(theme, background);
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
    if (this.reducedMotion.matches && view.still) {
      const fontFamily = getComputedStyle(canvas).fontFamily;
      canvas.ownerDocument.fonts?.load(`600 16px ${fontFamily}`).then(() => {
        if (!this.disposed && this.reducedMotion.matches) this.view.still?.();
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

  setTheme(theme: Theme, background: RGB | null) {
    this.view.theme(theme, background);
    if (this.reducedMotion.matches) this.view.still?.();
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
    this.view.scatterOut?.();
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
    this.view.cancelScatterOut?.();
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
    this.view.resize(w, h, dpr);
    if (this.reducedMotion.matches) this.view.still?.();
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
    this.view.draw(dt);
    if (
      this.exitStartedAt !== null &&
      (now - this.exitStartedAt >= this.exitDurationMs ||
        !this.view.scatterOut ||
        this.view.empty?.())
    ) {
      // Canvas finished scattering; let the GPU CSS opacity fade finish until exitTimer fires.
      this.timer = undefined;
      return;
    }
    this.timer = setTimeout(this.frame, Math.max(0, FRAME_MS - (performance.now() - now)));
  };

  private onVisibilityChange = () => {
    this.schedule();
  };

  private onMotionPreference = () => {
    if (this.reducedMotion.matches) {
      clearTimeout(this.timer);
      this.view.still?.();
    } else {
      this.schedule();
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.reducedMotion.matches || e.target !== this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    this.view.tap(e.clientX - rect.left, e.clientY - rect.top);
  };
}
