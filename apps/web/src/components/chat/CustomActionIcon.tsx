import type { MaxPowerCustomActionIcon } from "@t3tools/contracts";
import {
  ArchiveIcon,
  BugIcon,
  CheckIcon,
  Code2Icon,
  FileTextIcon,
  GitBranchIcon,
  GitCommitHorizontalIcon,
  PlayIcon,
  RocketIcon,
  SearchIcon,
  SendIcon,
  SlidersHorizontalIcon,
  TerminalIcon,
  Trash2Icon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { createElement, lazy, Suspense } from "react";

import { cn } from "../../lib/utils";

const COMMON_LUCIDE_ICONS: Readonly<Record<string, LucideIcon>> = {
  archive: ArchiveIcon,
  bug: BugIcon,
  check: CheckIcon,
  "code-2": Code2Icon,
  "file-text": FileTextIcon,
  "git-branch": GitBranchIcon,
  "git-commit": GitCommitHorizontalIcon,
  "git-commit-horizontal": GitCommitHorizontalIcon,
  play: PlayIcon,
  rocket: RocketIcon,
  search: SearchIcon,
  send: SendIcon,
  "sliders-horizontal": SlidersHorizontalIcon,
  terminal: TerminalIcon,
  "trash-2": Trash2Icon,
  wrench: WrenchIcon,
  zap: ZapIcon,
};

// All lucide icons load as one lazy chunk only when a custom action picks one outside COMMON_LUCIDE_ICONS.
const DynamicLucideActionIcon = lazy(() =>
  import("../../lib/lucideIconByName").then(({ lucideIconByName }) => ({
    default: function DynamicLucideActionIcon(props: {
      readonly name: string;
      readonly className?: string | undefined;
    }) {
      return createElement(lucideIconByName(props.name) ?? ZapIcon, {
        className: props.className,
        "aria-hidden": true,
      });
    },
  })),
);

export function CustomActionIcon({
  icon,
  className,
}: {
  readonly icon: MaxPowerCustomActionIcon;
  readonly className?: string | undefined;
}) {
  if (icon.kind === "emoji") {
    return (
      <span
        aria-hidden
        className={cn(
          "inline-flex size-3.5 shrink-0 items-center justify-center text-sm leading-none",
          className,
        )}
      >
        {icon.emoji}
      </span>
    );
  }

  const StaticIcon = COMMON_LUCIDE_ICONS[icon.name];
  if (StaticIcon) {
    return <StaticIcon className={className} aria-hidden />;
  }

  return (
    <Suspense fallback={<ZapIcon className={className} aria-hidden />}>
      <DynamicLucideActionIcon name={icon.name} className={className} />
    </Suspense>
  );
}
