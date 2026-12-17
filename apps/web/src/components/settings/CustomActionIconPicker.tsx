import type { MaxPowerCustomActionIcon } from "@t3tools/contracts";
import { msg, T, useGT, useMessages, type Msg } from "gt-react";
import { createElement, lazy, Suspense, useState } from "react";

import { cn } from "../../lib/utils";
import { firstEmoji } from "../../projectIconOptions";
import { CustomActionIcon } from "../chat/CustomActionIcon";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { ScrollArea } from "../ui/scroll-area";
import { Toggle, ToggleGroup } from "../ui/toggle-group";

const POPULAR_ACTION_ICONS: ReadonlyArray<string> = [
  "git-commit-horizontal",
  "archive",
  "trash-2",
  "zap",
  "command",
  "rocket",
  "send",
  "play",
  "terminal",
  "code-2",
  "bug",
  "wrench",
  "git-branch",
  "git-pull-request",
  "check",
  "check-check",
  "shield-check",
  "flask-conical",
  "search",
  "file-text",
  "message-square",
  "wand-sparkles",
  "sliders-horizontal",
  "refresh-cw",
  "list-checks",
  "eye",
  "broom",
  "flame",
  "lightbulb",
  "bot",
];

const ACTION_EMOJIS: ReadonlyArray<{ readonly emoji: string; readonly label: string | Msg }> = [
  { emoji: "🚀", label: msg({ context: "emoji name, custom action icon" })`Rocket` },
  { emoji: "⚡", label: msg({ context: "emoji name, custom action icon" })`Lightning` },
  { emoji: "✨", label: msg({ context: "emoji name, custom action icon" })`Sparkles` },
  { emoji: "🔥", label: msg({ context: "emoji name, custom action icon" })`Fire` },
  { emoji: "🛠️", label: msg({ context: "emoji name, custom action icon" })`Tools` },
  { emoji: "🐛", label: msg({ context: "emoji name, custom action icon" })`Bug` },
  { emoji: "🧪", label: msg({ context: "emoji name, custom action icon" })`Test tube` },
  { emoji: "📦", label: msg({ context: "emoji name, custom action icon" })`Package` },
  { emoji: "🔍", label: msg({ context: "emoji name, custom action icon" })`Search` },
  { emoji: "📝", label: msg({ context: "emoji name, custom action icon" })`Memo` },
  { emoji: "💬", label: msg({ context: "emoji name, custom action icon" })`Speech balloon` },
  { emoji: "✅", label: msg({ context: "emoji name, custom action icon" })`Check mark` },
  { emoji: "🗑️", label: msg({ context: "emoji name, custom action icon" })`Wastebasket` },
  { emoji: "📌", label: msg({ context: "emoji name, custom action icon" })`Pushpin` },
  { emoji: "🎯", label: msg({ context: "emoji name, custom action icon" })`Target` },
  { emoji: "🧠", label: msg({ context: "emoji name, custom action icon" })`Brain` },
  { emoji: "🤖", label: msg({ context: "emoji name, custom action icon" })`Robot` },
  { emoji: "💡", label: msg({ context: "emoji name, custom action icon" })`Lightbulb` },
  { emoji: "🔒", label: msg({ context: "emoji name, custom action icon" })`Lock` },
  { emoji: "🧹", label: msg({ context: "emoji name, custom action icon" })`Broom` },
  { emoji: "🎨", label: msg({ context: "emoji name, custom action icon" })`Palette` },
  { emoji: "📊", label: msg({ context: "emoji name, custom action icon" })`Chart` },
  { emoji: "⚙️", label: msg({ context: "emoji name, custom action icon" })`Gear` },
  { emoji: "🌟", label: msg({ context: "emoji name, custom action icon" })`Star` },
  { emoji: "🔀", label: msg({ context: "emoji name, custom action icon" })`Shuffle` },
  { emoji: "📎", label: msg({ context: "emoji name, custom action icon" })`Paperclip` },
  { emoji: "🏷️", label: msg({ context: "emoji name, custom action icon" })`Label` },
  { emoji: "🧭", label: msg({ context: "emoji name, custom action icon" })`Compass` },
  { emoji: "🎉", label: msg({ context: "emoji name, custom action icon" })`Party` },
  { emoji: "👀", label: msg({ context: "emoji name, custom action icon" })`Eyes` },
];

function iconLabel(name: string): string {
  return name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const LucideActionIconGrid = lazy(() =>
  import("../../lib/lucideIconByName").then(({ lucideIconByName, lucideIconNames }) => ({
    default: function LucideActionIconGrid(props: {
      readonly query: string;
      readonly selectedName: string | null;
      readonly onSelect: (name: string) => void;
    }) {
      const normalized = props.query.trim().toLowerCase().replaceAll(/\s+/g, "-");
      const matches = normalized
        ? lucideIconNames.filter((name) => name.includes(normalized)).slice(0, 60)
        : POPULAR_ACTION_ICONS.filter((name) => lucideIconByName(name) !== undefined);
      const icons =
        !normalized && props.selectedName && !matches.includes(props.selectedName)
          ? [props.selectedName, ...matches]
          : matches;

      if (icons.length === 0) {
        return (
          <p className="py-6 text-center text-xs text-muted-foreground">
            <T>No icons found.</T>
          </p>
        );
      }

      return (
        <div className="grid grid-cols-7 gap-1 p-0.5">
          {icons.map((name) => {
            const Icon = lucideIconByName(name);
            if (!Icon) return null;
            return (
              <button
                key={name}
                type="button"
                aria-label={iconLabel(name)}
                aria-pressed={props.selectedName === name}
                className={cn(
                  "flex aspect-square items-center justify-center rounded-md border border-transparent text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  props.selectedName === name && "border-border bg-accent",
                )}
                onClick={() => props.onSelect(name)}
              >
                {createElement(Icon, { className: "size-4", "aria-hidden": true })}
              </button>
            );
          })}
        </div>
      );
    },
  })),
);

function CustomActionIconPickerContent({
  value,
  onSelect,
}: {
  readonly value: MaxPowerCustomActionIcon;
  readonly onSelect: (icon: MaxPowerCustomActionIcon) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const [mode, setMode] = useState<MaxPowerCustomActionIcon["kind"]>(value.kind);
  const [query, setQuery] = useState("");
  const [customEmoji, setCustomEmoji] = useState(
    value.kind === "emoji" && !ACTION_EMOJIS.some((option) => option.emoji === value.emoji)
      ? value.emoji
      : "",
  );

  const parsedCustomEmoji = firstEmoji(customEmoji);
  const invalidCustomEmoji = customEmoji.trim() !== "" && parsedCustomEmoji === null;

  return (
    <div className="flex flex-col gap-2.5">
      <ToggleGroup
        aria-label={gt`Icon type`}
        variant="segmented"
        value={[mode]}
        onValueChange={(next) => {
          const nextMode = next[0];
          if (nextMode === "lucide" || nextMode === "emoji") {
            setMode(nextMode);
          }
        }}
      >
        <Toggle value="lucide">
          <T>Icons</T>
        </Toggle>
        <Toggle value="emoji">
          <T>Emoji</T>
        </Toggle>
      </ToggleGroup>

      {mode === "lucide" ? (
        <>
          <Input
            type="text"
            role="searchbox"
            size="sm"
            value={query}
            aria-label={gt`Search icons`}
            placeholder={gt`Search Lucide icons`}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (
                event.key !== "Escape" ||
                event.nativeEvent.isComposing ||
                event.keyCode === 229
              ) {
                return;
              }
              if (!query && !event.repeat) return;
              event.stopPropagation();
              setQuery("");
            }}
          />
          <div className="h-48">
            <ScrollArea scrollFade>
              <Suspense
                fallback={
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    <T>Loading icons...</T>
                  </p>
                }
              >
                <LucideActionIconGrid
                  query={query}
                  selectedName={value.kind === "lucide" ? value.name : null}
                  onSelect={(name) => onSelect({ kind: "lucide", name })}
                />
              </Suspense>
            </ScrollArea>
          </div>
        </>
      ) : (
        <>
          <div className="h-44">
            <ScrollArea scrollFade>
              <div className="grid grid-cols-6 gap-1 p-0.5">
                {ACTION_EMOJIS.map((option) => (
                  <button
                    key={option.emoji}
                    type="button"
                    aria-label={m(option.label)}
                    aria-pressed={value.kind === "emoji" && value.emoji === option.emoji}
                    className={cn(
                      "flex aspect-square items-center justify-center rounded-md border border-transparent text-lg outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      value.kind === "emoji" &&
                        value.emoji === option.emoji &&
                        "border-border bg-accent",
                    )}
                    onClick={() => onSelect({ kind: "emoji", emoji: option.emoji })}
                  >
                    {option.emoji}
                  </button>
                ))}
              </div>
            </ScrollArea>
          </div>
          <div className="flex items-center gap-1.5">
            <Input
              size="sm"
              value={customEmoji}
              aria-label={gt`Custom emoji`}
              placeholder={gt`Or paste any emoji`}
              aria-invalid={invalidCustomEmoji}
              onChange={(event) => setCustomEmoji(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && parsedCustomEmoji) {
                  event.preventDefault();
                  onSelect({ kind: "emoji", emoji: parsedCustomEmoji });
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!parsedCustomEmoji}
              onClick={() => {
                if (!parsedCustomEmoji) return;
                onSelect({ kind: "emoji", emoji: parsedCustomEmoji });
              }}
            >
              <T>Use</T>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export function CustomActionIconPicker({
  value,
  onChange,
  disabled = false,
  ariaLabel,
  size = "default",
}: {
  readonly value: MaxPowerCustomActionIcon;
  readonly onChange: (icon: MaxPowerCustomActionIcon) => void;
  readonly disabled?: boolean | undefined;
  readonly ariaLabel?: string | undefined;
  readonly size?: "default" | "sm" | undefined;
}) {
  const gt = useGT();
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size={size === "sm" ? "icon-sm" : "icon"}
            disabled={disabled}
            aria-label={ariaLabel ?? gt`Choose icon`}
          />
        }
      >
        <CustomActionIcon icon={value} className={size === "sm" ? "size-3.5" : "size-4"} />
      </PopoverTrigger>
      <PopoverPopup align="start" width="md" padding="compact">
        <CustomActionIconPickerContent
          value={value}
          onSelect={(icon) => {
            onChange(icon);
            setOpen(false);
          }}
        />
      </PopoverPopup>
    </Popover>
  );
}
