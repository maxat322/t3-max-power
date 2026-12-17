import { useGT, useMessages } from "gt-react";
import { CheckIcon, ChevronDownIcon, EyeOffIcon, ShuffleIcon } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";

import {
  getClientSettings,
  persistClientSettingsPatch,
  useClientSettings,
  useClientSettingsHydrated,
} from "~/hooks/useSettings";
import { useOwnerWindow } from "~/lib/ownerWindow";
import { cn } from "~/lib/utils";
import { Menu, MenuItem, MenuItemLabel, MenuPopup, MenuSeparator, MenuTrigger } from "../ui/menu";
import { ANIMALS, BackdropEngine, createFlockView, type Theme } from "./asciiAnimals";
import type { RGB } from "./asciiAnimals/ink";
import { BACKDROP_LABELS, BACKDROP_KEYS, type BackdropKey } from "./asciiAnimals/labels";
import type { PixelKey } from "./asciiAnimals/pixelScenes";

const pixelSwatches = {
  freestyle: [255, 74, 54],
  chase: [174, 178, 221],
  blackHole: [255, 165, 63],
} satisfies Record<PixelKey, RGB>;

function isPixelScene(key: BackdropKey): key is PixelKey {
  return Object.hasOwn(pixelSwatches, key);
}

function swatchFor(key: BackdropKey) {
  return isPixelScene(key) ? pixelSwatches[key] : ANIMALS[key].swatch;
}

type BackdropChoice = BackdropKey | "random" | "off";

const STORAGE_KEY = "t3code.draftAsciiBackdrop.v1";

let lastRandomScene: BackdropKey | null = null;

function pickNextRandomScene(exclude?: BackdropKey | null): BackdropKey {
  const avoid = exclude ?? lastRandomScene;
  const candidates = avoid ? BACKDROP_KEYS.filter((key) => key !== avoid) : BACKDROP_KEYS;
  const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? "cranes";
  lastRandomScene = picked;
  return picked;
}

function saveChoice(next: BackdropChoice) {
  return persistClientSettingsPatch(
    next === "off"
      ? { maxPowerDraftAsciiBackdropEnabled: false }
      : { maxPowerDraftAsciiBackdropEnabled: true, maxPowerDraftAsciiBackdrop: next },
  );
}

function migrateCornerChoice() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return;
    const settings = getClientSettings();
    const legacy = raw === "off" ? raw : BACKDROP_KEYS.find((key) => key === raw);
    if (
      legacy &&
      settings.maxPowerDraftAsciiBackdropEnabled &&
      settings.maxPowerDraftAsciiBackdrop === "random"
    ) {
      void saveChoice(legacy);
    }
    globalThis.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
}

const RGB_PATTERN = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/i;

/** Resolves CSS background color to RGB without GPU readback on rgb/rgba values. */
function resolveElementBackgroundRgb(element: HTMLElement): RGB | null {
  let current: HTMLElement | null = element;
  let cssColor = "";
  while (current) {
    const bg = getComputedStyle(current).backgroundColor;
    if (bg && bg !== "transparent" && bg !== "rgba(0, 0, 0, 0)") {
      cssColor = bg;
      break;
    }
    current = current.parentElement;
  }
  if (!cssColor) return null;
  const rgbMatch = RGB_PATTERN.exec(cssColor);
  if (rgbMatch) {
    const alpha = rgbMatch[4] !== undefined ? Number(rgbMatch[4]) : 1;
    if (alpha === 0) return null;
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  const probe = element.ownerDocument.createElement("canvas");
  probe.width = 1;
  probe.height = 1;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.fillStyle = cssColor;
  ctx.fillRect(0, 0, 1, 1);
  const pixel = ctx.getImageData(0, 0, 1, 1).data;
  if ((pixel[3] ?? 0) === 0) return null;
  return [pixel[0] ?? 0, pixel[1] ?? 0, pixel[2] ?? 0];
}

export const DraftAsciiAnimalsBackdrop = memo(function DraftAsciiAnimalsBackdrop(props: {
  readonly active: boolean;
  readonly theme: Theme;
  readonly seed: string;
}) {
  const gt = useGT();
  const m = useMessages();
  const ownerWindow = useOwnerWindow();
  const ownerDocument = ownerWindow.document;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BackdropEngine | null>(null);
  const hydrated = useClientSettingsHydrated();
  const choice = useClientSettings((settings) =>
    settings.maxPowerDraftAsciiBackdropEnabled ? settings.maxPowerDraftAsciiBackdrop : "off",
  );
  const pickerVisible = useClientSettings((settings) => settings.maxPowerDraftAsciiPickerVisible);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- import the old localStorage choice once device preferences are available
  useEffect(() => {
    if (hydrated) migrateCornerChoice();
  }, [hydrated]);
  const [randomScene, setRandomScene] = useState<BackdropKey>(() => pickNextRandomScene());
  const [prevActive, setPrevActive] = useState(props.active);
  const [prevSeed, setPrevSeed] = useState(props.seed);
  const [exiting, setExiting] = useState(false);
  const [entered, setEntered] = useState(false);

  const activeScene: BackdropKey | null =
    choice === "off" ? null : choice === "random" ? randomScene : choice;

  if (prevActive !== props.active || prevSeed !== props.seed) {
    setPrevSeed(props.seed);
    setPrevActive(props.active);
    if (prevActive && !props.active && activeScene !== null) {
      setExiting(true);
    } else if (props.active) {
      if (exiting) setExiting(false);
      if (choice === "random") setRandomScene(pickNextRandomScene(randomScene));
    }
  }

  const canvasMounted = activeScene !== null && (props.active || exiting);

  if (!canvasMounted && entered) {
    setEntered(false);
  }

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- defers canvas engine boot until after the draft route paints, then triggers the fade-in
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvasMounted || activeScene === null) return;
    let cancelled = false;
    let observer: MutationObserver | null = null;
    let engine: BackdropEngine | null = null;
    let raf2 = 0;
    const raf1 = ownerWindow.requestAnimationFrame(() => {
      raf2 = ownerWindow.requestAnimationFrame(async () => {
        if (cancelled) return;
        const view = isPixelScene(activeScene)
          ? (await import("./asciiAnimals/pixelScenes")).createPixelScene(activeScene, canvas, {
              draft: true,
            })
          : createFlockView(canvas, ANIMALS[activeScene]);
        if (cancelled) return;
        engine = new BackdropEngine(canvas, view, props.theme, resolveElementBackgroundRgb(canvas));
        engineRef.current = engine;

        observer = new MutationObserver(() => {
          engine?.setTheme(props.theme, resolveElementBackgroundRgb(canvas));
        });
        observer.observe(ownerDocument.documentElement, {
          attributes: true,
          attributeFilter: ["class", "style", "data-theme"],
        });

        setEntered(true);
      });
    });

    return () => {
      cancelled = true;
      ownerWindow.cancelAnimationFrame(raf1);
      ownerWindow.cancelAnimationFrame(raf2);
      observer?.disconnect();
      engine?.destroy();
      engineRef.current = null;
    };
  }, [activeScene, canvasMounted, props.theme, ownerDocument, ownerWindow]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- triggers imperative scatter-out exit animation on the canvas engine
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) {
      if (!exiting) return;
      const timer = ownerWindow.setTimeout(() => setExiting(false), 0);
      return () => ownerWindow.clearTimeout(timer);
    }
    if (exiting) {
      engine.scatterOut(() => setExiting(false));
    } else {
      engine.cancelScatterOut();
    }
  }, [exiting, ownerWindow]);

  const selectChoice = (next: BackdropChoice) => {
    void saveChoice(next);
    if (next === "random") {
      setRandomScene(pickNextRandomScene(randomScene));
    }
  };

  if (!props.active && !exiting) return null;

  const visible = entered && !exiting;
  const swatch = activeScene ? swatchFor(activeScene) : null;
  const currentLabel =
    choice === "off"
      ? gt`Background off`
      : choice === "random"
        ? `${gt`Random`} · ${m(BACKDROP_LABELS[randomScene])}`
        : m(BACKDROP_LABELS[choice]);

  return (
    <>
      {canvasMounted && activeScene !== null ? (
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-0 overflow-hidden",
            exiting ? "pointer-events-none z-0" : "z-10",
          )}
        >
          <div
            className={cn(
              "draft-ascii-grid pointer-events-none absolute inset-0 transition-opacity ease-out will-change-[opacity]",
              visible ? "opacity-100 duration-500" : "opacity-0 duration-700",
            )}
          />
          <canvas
            key={activeScene}
            ref={canvasRef}
            data-draft-ascii-backdrop={activeScene}
            className={cn(
              "absolute inset-0 size-full font-mono select-none transition-opacity ease-out will-change-[opacity]",
              isPixelScene(activeScene) &&
                activeScene !== "blackHole" &&
                "draft-ascii-fade [@media(max-height:34rem)]:h-[max(5rem,calc(100%_-_16rem))]",
              exiting
                ? "pointer-events-none opacity-0 delay-150 duration-500"
                : visible
                  ? "opacity-100 delay-75 duration-700"
                  : "opacity-0 duration-300",
            )}
          />
        </div>
      ) : null}

      {pickerVisible ? (
        <div
          className={cn(
            "absolute bottom-3 left-3 z-20 transition-opacity duration-300 [@media(max-height:34rem)]:top-3 [@media(max-height:34rem)]:bottom-auto",
            exiting ? "pointer-events-none opacity-0" : "pointer-events-auto opacity-100",
          )}
        >
          <Menu>
            <MenuTrigger
              render={
                <button
                  type="button"
                  aria-label={gt`Choose ASCII background`}
                  className={cn(
                    "dropdown-glass inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-foreground/80 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    choice === "off" && "opacity-60 hover:opacity-100",
                  )}
                />
              }
            >
              {swatch ? (
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: `rgb(${swatch[0]}, ${swatch[1]}, ${swatch[2]})` }}
                />
              ) : (
                <EyeOffIcon className="size-3.5 text-muted-foreground" aria-hidden />
              )}
              <span>{currentLabel}</span>
              <ChevronDownIcon className="size-3.5 text-muted-foreground" aria-hidden />
            </MenuTrigger>
            <MenuPopup align="start" side="top" sideOffset={6}>
              {BACKDROP_KEYS.map((key) => {
                const dot = swatchFor(key);
                const selected = choice === key;
                return (
                  <MenuItem key={key} onClick={() => selectChoice(key)}>
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: `rgb(${dot[0]}, ${dot[1]}, ${dot[2]})` }}
                    />
                    <MenuItemLabel>{m(BACKDROP_LABELS[key])}</MenuItemLabel>
                    {selected ? <CheckIcon className="ms-auto size-3.5" aria-hidden /> : null}
                  </MenuItem>
                );
              })}
              <MenuSeparator />
              <MenuItem onClick={() => selectChoice("random")}>
                <ShuffleIcon />
                <MenuItemLabel>{gt`Random`}</MenuItemLabel>
                {choice === "random" ? (
                  <CheckIcon className="ms-auto size-3.5" aria-hidden />
                ) : null}
              </MenuItem>
              <MenuItem onClick={() => selectChoice("off")}>
                <EyeOffIcon />
                <MenuItemLabel>{gt`Hide background`}</MenuItemLabel>
                {choice === "off" ? <CheckIcon className="ms-auto size-3.5" aria-hidden /> : null}
              </MenuItem>
            </MenuPopup>
          </Menu>
        </div>
      ) : null}
    </>
  );
});
