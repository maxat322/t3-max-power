import type {
  MaxPowerCustomAction,
  MaxPowerCustomActionIcon,
  MaxPowerCustomActionItem,
  MaxPowerCustomListAction,
} from "@t3tools/contracts";

import { randomUUID } from "../../lib/utils";

export function createCustomActionId(prefix = "action"): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export function resolveSelectedListItem(
  action: MaxPowerCustomListAction,
): MaxPowerCustomActionItem | null {
  if (action.items.length === 0) return null;
  if (action.selectedItemId) {
    const match = action.items.find((item) => item.id === action.selectedItemId);
    if (match) return match;
  }
  return action.items[0] ?? null;
}

function areCustomActionIconsEqual(
  left: MaxPowerCustomActionIcon,
  right: MaxPowerCustomActionIcon,
): boolean {
  if (left.kind !== right.kind) return false;
  return left.kind === "lucide" && right.kind === "lucide"
    ? left.name === right.name
    : left.kind === "emoji" && right.kind === "emoji"
      ? left.emoji === right.emoji
      : false;
}

function areCustomActionItemsEqual(
  left: MaxPowerCustomActionItem,
  right: MaxPowerCustomActionItem,
): boolean {
  return (
    left.id === right.id &&
    left.label === right.label &&
    left.prompt === right.prompt &&
    left.sendImmediately === right.sendImmediately &&
    areCustomActionIconsEqual(left.icon, right.icon)
  );
}

function areCustomActionsSingleEqual(
  left: MaxPowerCustomAction,
  right: MaxPowerCustomAction,
): boolean {
  if (left.kind !== right.kind) return false;
  if (left.kind === "single" && right.kind === "single") {
    return (
      left.id === right.id &&
      left.label === right.label &&
      left.prompt === right.prompt &&
      left.sendImmediately === right.sendImmediately &&
      areCustomActionIconsEqual(left.icon, right.icon)
    );
  }
  if (left.kind === "list" && right.kind === "list") {
    return (
      left.id === right.id &&
      left.label === right.label &&
      left.selectedItemId === right.selectedItemId &&
      areCustomActionIconsEqual(left.icon, right.icon) &&
      left.items.length === right.items.length &&
      left.items.every((item, index) => {
        const candidate = right.items[index];
        return candidate !== undefined && areCustomActionItemsEqual(item, candidate);
      })
    );
  }
  return false;
}

export function areMaxPowerCustomActionsEqual(
  left: ReadonlyArray<MaxPowerCustomAction>,
  right: ReadonlyArray<MaxPowerCustomAction>,
): boolean {
  if (left.length !== right.length) return false;
  return left.every((action, index) => {
    const candidate = right[index];
    return candidate !== undefined && areCustomActionsSingleEqual(action, candidate);
  });
}

export function moveArrayItem<T>(items: ReadonlyArray<T>, from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return [...items];
  next.splice(to, 0, moved);
  return next;
}
