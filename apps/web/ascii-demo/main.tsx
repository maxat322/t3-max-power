import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  Moon,
  Pause,
  Play,
  Sun,
  Shuffle,
  type LucideIcon,
} from "lucide-react";
import { Button } from "../src/components/ui/button";
import { collections, play, type Scene } from "./player";
import { driftScenes } from "./drift";
import "./style.css";
import license from "../src/components/chat/asciiAnimals/LICENSE?raw";

document.head.append(document.createComment(license));

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const drift = import.meta.env.MODE === "drift";
if (drift) document.title = "ASCII Studio · Дрифт";
const speeds = [0.5, 1, 1.5, 2] as const;
const serial = (value: number) => String(value).padStart(2, "0");

function Control({
  label,
  icon: Icon,
  action,
  primary = false,
}: {
  label: string;
  icon: LucideIcon;
  action: () => void;
  primary?: boolean;
}) {
  return (
    <Button
      size={primary ? "icon-xl" : "icon-lg"}
      variant={primary ? "default" : "ghost"}
      aria-label={label}
      title={label}
      onClick={action}
    >
      <Icon aria-hidden className="size-[18px]" fill={primary ? "currentColor" : "none"} />
    </Button>
  );
}

function Thumbnail({ scene }: { scene: Scene }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    scene.create(ref.current!, true).resize(224, 132, 1);
  }, [scene]);
  return (
    <canvas
      aria-hidden
      ref={ref}
      className="h-9 w-[62px] shrink-0 rounded-md bg-[#06070c] ring-1 ring-white/10"
    />
  );
}

function scrollSelected(node: HTMLButtonElement | null) {
  node?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function Stage({ scene, light, rate }: { scene: Scene; light: boolean; rate: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<ReturnType<typeof play> | null>(null);
  useEffect(() => {
    const active = play(canvas.current!, scene);
    player.current = active;
    return () => active.destroy();
  }, [scene]);
  useEffect(() => {
    document.documentElement.classList.toggle("light", light);
    player.current?.theme(light ? "light" : "dark");
  }, [light]);
  useEffect(() => {
    player.current?.setSpeed(rate);
  }, [rate]);
  return (
    <canvas
      ref={canvas}
      aria-label={scene.name}
      className="absolute inset-0 size-full cursor-crosshair touch-manipulation"
    />
  );
}

function App() {
  const [group, setGroup] = useState<0 | 1>(0);
  const [index, setIndex] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(motion.matches);
  const [light, setLight] = useState(false);
  const [focus, setFocus] = useState(false);
  const scenes = drift ? driftScenes : collections[group];
  const scene = scenes[index]!;
  const move = (offset: number) =>
    setIndex((current) => (current + offset + scenes.length) % scenes.length);
  const toggle = () => setPaused((current) => !current);

  const key = useEffectEvent((e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") setFocus(false);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      move(e.key === "ArrowRight" ? 1 : -1);
    }
    if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (!e.repeat) toggle();
    }
  });
  useEffect(() => {
    const change = () => setPaused(motion.matches);
    motion.addEventListener("change", change);
    window.addEventListener("keydown", key);
    return () => {
      motion.removeEventListener("change", change);
      window.removeEventListener("keydown", key);
    };
  }, []);

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-background text-foreground md:flex-row">
      {!focus && !drift && (
        <aside className="flex min-h-0 shrink-0 flex-col border-line md:w-[262px] md:border-r">
          <div className="flex items-center justify-between gap-2 px-4 py-3 md:block md:px-5 md:pt-6 md:pb-4">
            <div className="flex items-center gap-2.5">
              <svg viewBox="0 0 15 15" className="size-7 fill-primary" aria-hidden>
                <path d="M7 0h1v3h1v2h1v1h2v1h3v1h-3v1h-2v1H9v2H8v3H7v-3H6v-2H5V9H3V8H0V7h3V6h2V5h1V3h1zM1 1h2v2H1zm11 11h2v2h-2z" />
              </svg>
              <span className="font-mono text-base font-semibold tracking-tight md:text-lg">
                ASCII Studio
              </span>
            </div>
            <div className="flex rounded-lg bg-accent/65 p-1 md:mt-6">
              {([0, 1] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={group === g}
                  onClick={() => {
                    if (group !== g) {
                      setGroup(g);
                      setIndex(0);
                    }
                  }}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
                >
                  {g === 0 ? "Новые" : "Классика"}{" "}
                  <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
                    {collections[g].length}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <nav
            aria-label="Сцены"
            className="flex gap-1 overflow-auto px-3 pb-3 [scrollbar-width:thin] md:flex-col"
          >
            {scenes.map((item, i) => (
              <button
                type="button"
                key={item.key}
                aria-current={i === index}
                ref={i === index ? scrollSelected : undefined}
                onClick={() => setIndex(i)}
                className="flex shrink-0 cursor-pointer items-center gap-3 rounded-[10px] border border-transparent px-2.5 py-2 text-[13px] font-medium whitespace-nowrap hover:bg-accent aria-current:border-primary/25 aria-current:bg-primary/10 aria-current:text-primary"
              >
                <Thumbnail scene={item} />
                {item.name}
                {i === index && <span className="ml-auto size-1.5 rounded-full bg-primary" />}
              </button>
            ))}
          </nav>
        </aside>
      )}
      <section className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {!focus && (
          <header className="flex items-center gap-3 border-y border-line px-4 py-3 md:border-t-0 md:px-7 md:py-4">
            {drift && (
              <>
                <h1 className="hidden items-center gap-2 font-mono text-lg font-bold lg:flex">
                  <span aria-hidden className="text-primary tracking-tighter">
                    {"///"}
                  </span>{" "}
                  ASCII Drift
                </h1>
                <nav
                  aria-label="Сцены"
                  className="flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none] lg:absolute lg:left-1/2 lg:-translate-x-1/2"
                >
                  {scenes.map((item, i) => (
                    <button
                      type="button"
                      key={item.key}
                      aria-current={index === i}
                      onClick={() => setIndex(i)}
                      ref={i === index ? scrollSelected : undefined}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-xs font-medium whitespace-nowrap text-muted-foreground hover:text-foreground aria-current:bg-primary/15 aria-current:text-primary sm:px-3 sm:text-sm"
                    >
                      <span className="hidden sm:flex">
                        <Thumbnail scene={item} />
                      </span>
                      {item.name}
                    </button>
                  ))}
                </nav>
              </>
            )}
            <h1
              hidden={drift}
              aria-live="polite"
              className="text-base font-semibold tracking-tight md:text-xl"
            >
              {scene.name}
            </h1>
            <span hidden={drift} className="font-mono text-xs text-muted-foreground">
              {serial(index + 1)} / {serial(scenes.length)}
            </span>
            <div className="ml-auto flex items-center gap-1">
              <Control
                icon={light ? Moon : Sun}
                label={light ? "Тёмная тема" : "Светлая тема"}
                action={() => setLight(!light)}
              />
              <Control icon={Maximize} label="Скрыть панели" action={() => setFocus(true)} />
            </div>
          </header>
        )}
        <div className="stage relative min-h-0 flex-1 overflow-hidden">
          <Stage key={scene.key} scene={scene} light={light} rate={paused ? 0 : speeds[speed]!} />
        </div>
        {focus ? (
          <div className="absolute top-4 right-4 rounded-lg bg-background/70">
            <Control icon={Minimize} label="Показать панели (Esc)" action={() => setFocus(false)} />
          </div>
        ) : (
          <footer className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-line px-4 py-3 md:px-7 md:py-4">
            <div className="flex items-center gap-2">
              {drift ? (
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  {scene.key === "freestyle"
                    ? "Клик — поставить или убрать конус"
                    : scene.key === "blackHole"
                      ? "Клик по сцене — приближение"
                      : "Клик по сцене — газ"}
                </span>
              ) : (
                <Control
                  icon={Shuffle}
                  label="Случайная сцена"
                  action={() => move(1 + Math.floor(Math.random() * (scenes.length - 1)))}
                />
              )}
            </div>
            <div className="flex items-center gap-3">
              <Control icon={ChevronLeft} label="Предыдущая сцена (←)" action={() => move(-1)} />
              <Control
                icon={paused ? Play : Pause}
                primary
                label={paused ? "Продолжить" : "Пауза"}
                action={toggle}
              />
              <Control icon={ChevronRight} label="Следующая сцена (→)" action={() => move(1)} />
            </div>
            <div className="flex items-center justify-end gap-3">
              <span className="hidden text-xs text-muted-foreground sm:inline">Скорость</span>
              <Button
                size="default"
                variant="secondary"
                title="Изменить скорость"
                onClick={() => setSpeed((speed + 1) % speeds.length)}
              >
                <span className="w-9 font-mono text-[13px]">{speeds[speed]}×</span>
              </Button>
            </div>
          </footer>
        )}
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
