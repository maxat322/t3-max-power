import type { OrchestrationV2ThreadProjection } from "@t3tools/contracts";
import {
  effectiveSnoozed,
  type ThreadSnoozeShell,
} from "@t3tools/client-runtime/state/thread-settled";
import type { ThreadListStatus } from "@t3tools/client-runtime/state/thread-status";

export type ThreadNotificationKind = "input" | "completion";

const MAX_NOTIFICATION_PREVIEW_CHARS = 90;
const MIN_PREVIEW_WORD_BREAK_CHARS = 60;

export function formatNotificationPreviewText(
  raw: string | null | undefined,
  threadTitle?: string,
): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/```[a-zA-Z0-9_-]*\s*/g, " ")
    .replace(/\[([^\]]+)\]\([^)\s]*(?:\)|$)/g, "$1")
    .replace(/^[ \t]{0,3}(?:#{1,6}\s+|>\s+)/gm, "")
    .replace(/[*_`~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length === 0) return null;
  const normalizedTitle = threadTitle?.trim();
  if (normalizedTitle && cleaned === normalizedTitle) return null;
  if (cleaned.length <= MAX_NOTIFICATION_PREVIEW_CHARS) return cleaned;
  const slice = cleaned.slice(0, MAX_NOTIFICATION_PREVIEW_CHARS);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace >= MIN_PREVIEW_WORD_BREAK_CHARS ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

type NotificationPreviewProjection = Pick<
  OrchestrationV2ThreadProjection,
  "messages" | "turnItems" | "visibleTurnItems"
>;

function findProjectionTurnItem<
  T extends OrchestrationV2ThreadProjection["turnItems"][number]["type"],
>(
  projection: NotificationPreviewProjection,
  type: T,
  predicate?: (
    item: Extract<OrchestrationV2ThreadProjection["turnItems"][number], { readonly type: T }>,
  ) => boolean,
): Extract<OrchestrationV2ThreadProjection["turnItems"][number], { readonly type: T }> | null {
  for (let index = projection.turnItems.length - 1; index >= 0; index -= 1) {
    const item = projection.turnItems[index];
    if (item?.type !== type) continue;
    const typed = item as Extract<
      OrchestrationV2ThreadProjection["turnItems"][number],
      { readonly type: T }
    >;
    if (!predicate || predicate(typed)) return typed;
  }
  for (let index = projection.visibleTurnItems.length - 1; index >= 0; index -= 1) {
    const item = projection.visibleTurnItems[index]?.item;
    if (item?.type !== type) continue;
    const typed = item as Extract<
      OrchestrationV2ThreadProjection["turnItems"][number],
      { readonly type: T }
    >;
    if (!predicate || predicate(typed)) return typed;
  }
  return null;
}

function extractLatestAssistantMessageText(
  projection: NotificationPreviewProjection,
  assistantMessageId: string | null,
): string | null {
  if (assistantMessageId !== null) {
    const matchedMessage = projection.messages.find(
      (message) => message.id === assistantMessageId && message.role === "assistant",
    );
    if (matchedMessage?.text.trim()) return matchedMessage.text;
    const matchedItem = projection.visibleTurnItems.find(
      ({ item }) => item.type === "assistant_message" && item.id === assistantMessageId,
    )?.item;
    if (matchedItem?.type === "assistant_message" && matchedItem.text.trim()) {
      return matchedItem.text;
    }
  }
  for (let index = projection.messages.length - 1; index >= 0; index -= 1) {
    const message = projection.messages[index];
    if (message?.role === "assistant" && message.text.trim()) return message.text;
  }
  for (let index = projection.visibleTurnItems.length - 1; index >= 0; index -= 1) {
    const item = projection.visibleTurnItems[index]?.item;
    if (item?.type === "assistant_message" && item.text.trim()) return item.text;
  }
  return null;
}

export function extractThreadNotificationPreview(input: {
  readonly status: ThreadListStatus;
  readonly requestId: string | null;
  readonly assistantMessageId: string | null;
  readonly lastError: string | null | undefined;
  readonly latestVisibleMessageText: string | null | undefined;
  readonly projection: NotificationPreviewProjection | null;
}): string | null {
  if ((input.status === "failed" || input.status === "limited") && input.lastError?.trim()) {
    return input.lastError;
  }
  if (input.projection) {
    if (input.status === "approval") {
      const request =
        (input.requestId !== null
          ? findProjectionTurnItem(
              input.projection,
              "approval_request",
              (item) => item.requestId === input.requestId,
            )
          : null) ?? findProjectionTurnItem(input.projection, "approval_request");
      const text = request?.prompt?.trim() || request?.reason?.trim() || request?.appName?.trim();
      if (text) return text;
    }
    if (input.status === "input") {
      const request =
        (input.requestId !== null
          ? findProjectionTurnItem(
              input.projection,
              "user_input_request",
              (item) => item.requestId === input.requestId,
            )
          : null) ?? findProjectionTurnItem(input.projection, "user_input_request");
      const question = request?.questions.find(
        (candidate) => candidate.question.trim() || candidate.header.trim(),
      );
      const text = question?.question.trim() || question?.header.trim();
      if (text) return text;
    }
    const assistantText = extractLatestAssistantMessageText(
      input.projection,
      input.assistantMessageId,
    );
    if (assistantText) return assistantText;
  }
  if (input.latestVisibleMessageText?.trim()) return input.latestVisibleMessageText;
  if (input.lastError?.trim()) return input.lastError;
  return null;
}

export function formatThreadNotificationContent(input: {
  readonly projectTitle: string | null | undefined;
  readonly threadTitle: string;
  readonly status: ThreadListStatus;
  readonly requestId: string | null;
  readonly assistantMessageId: string | null;
  readonly lastError: string | null | undefined;
  readonly latestVisibleMessageText: string | null | undefined;
  readonly projection: NotificationPreviewProjection | null;
}): { readonly body: string; readonly inAppDescription: string } {
  const cleanProject = input.projectTitle?.trim() || null;
  const cleanThread = input.threadTitle.trim();
  const header =
    cleanProject && cleanThread && cleanProject !== cleanThread
      ? `${cleanProject} · ${cleanThread}`
      : cleanThread || cleanProject || "";
  const preview = formatNotificationPreviewText(
    extractThreadNotificationPreview(input),
    cleanThread,
  );
  if (!preview) return { body: header, inAppDescription: header };
  if (!header) return { body: preview, inAppDescription: preview };
  return {
    body: `${header}\n${preview}`,
    inAppDescription: `${header}: ${preview}`,
  };
}

export interface ThreadNotificationObservation {
  /** Status and request key, or status and run without a request, while the thread needs attention. */
  readonly attention: string | null;
  /** The pending request's id, when it has one; null whenever attention is. */
  readonly requestId: string | null;
  /** The thread is idle and its latest run completed. */
  readonly settled: boolean;
  /** When the latest run completed, if it did. */
  readonly completedAt: number | null;
  /** The latest run answers a background-work progress wake, like a Monitor line. */
  readonly backgroundWake: boolean;
}

/** Matches the push relay's completion confirmation: a final wake can start right after a progress wake. */
export const RELEASED_COMPLETION_GRACE_MS = 5_000;

/**
 * Whether completion notifications are suppressed by snooze. A completion that landed
 * during the snooze stays suppressed even when its update is processed after the wake.
 */
export function isSnoozedForNotification(
  thread: ThreadSnoozeShell,
  completedAt: number | null,
  now: number,
): boolean {
  if (effectiveSnoozed(thread, { now: new Date(now).toISOString() })) return true;
  if (completedAt === null) return false;
  if (thread.snoozedAt != null && completedAt < Date.parse(thread.snoozedAt)) return false;
  return effectiveSnoozed(thread, { now: new Date(completedAt).toISOString() });
}

export function createThreadNotificationGate<Key>(
  notify: (key: Key, kind: ThreadNotificationKind) => void,
) {
  // The newest completion already notified, or deliberately skipped.
  const handled = new Map<Key, number>();
  // Wake completions waiting out the grace, by completion time; no timer while paused.
  const releases = new Map<
    Key,
    { readonly at: number; readonly timer: ReturnType<typeof setTimeout> | undefined }
  >();
  const release = (key: Key, at: number) => {
    const timer = setTimeout(() => {
      releases.delete(key);
      handled.set(key, at);
      notify(key, "completion");
    }, RELEASED_COMPLETION_GRACE_MS);
    releases.set(key, { at, timer });
  };
  const skip = (key: Key, at: number | null) => {
    if (at !== null && at > (handled.get(key) ?? -Infinity)) handled.set(key, at);
  };
  const cancel = (key: Key) => {
    clearTimeout(releases.get(key)?.timer);
    releases.delete(key);
  };
  // Attention keys with a request id seen since the thread last stopped needing attention.
  const attended = new Map<Key, Set<string>>();
  const attend = (
    key: Key,
    prior: ThreadNotificationObservation | undefined,
    next: ThreadNotificationObservation,
  ): boolean => {
    if (next.attention === null) {
      attended.delete(key);
      return false;
    }
    if (next.requestId === null) return next.attention !== prior?.attention;
    const seen = attended.get(key);
    if (seen?.has(next.attention)) return false;
    if (seen) seen.add(next.attention);
    else attended.set(key, new Set([next.attention]));
    return true;
  };
  return {
    observe(
      key: Key,
      prior: ThreadNotificationObservation | undefined,
      next: ThreadNotificationObservation,
      options: { readonly archived: boolean; readonly quiet: boolean; readonly snoozed: boolean },
    ): void {
      // The grace survives updates that keep the wake's completion; anything else cancels it.
      const pending = releases.get(key);
      const silenced = options.archived || options.quiet || options.snoozed;
      if (pending?.at === next.completedAt && !silenced) {
        if (pending.timer === undefined) release(key, pending.at);
        return;
      }
      cancel(key);
      // The first sighting, archived or snoozed threads, and stopped or silent runs never notify completion.
      if (!prior || silenced) skip(key, next.completedAt);
      const fresh = attend(key, prior, next);
      if (!prior || options.archived) return;
      if (fresh) {
        notify(key, "input");
        return;
      }
      const at = next.completedAt;
      if (!next.settled || at === null || at <= (handled.get(key) ?? -Infinity)) return;
      if (next.backgroundWake) {
        release(key, at);
        return;
      }
      handled.set(key, at);
      notify(key, "completion");
    },
    /** Stops grace timers while the snapshot is stale; the next observation restarts or drops them. */
    pause(): void {
      for (const [key, { at, timer }] of releases) {
        clearTimeout(timer);
        releases.set(key, { at, timer: undefined });
      }
    },
    /** Forgets threads that left the snapshot. */
    retain(keys: ReadonlySet<Key>): void {
      for (const key of handled.keys()) if (!keys.has(key)) handled.delete(key);
      for (const key of releases.keys()) if (!keys.has(key)) cancel(key);
      for (const key of attended.keys()) if (!keys.has(key)) attended.delete(key);
    },
    clear(): void {
      for (const key of releases.keys()) cancel(key);
      handled.clear();
      attended.clear();
    },
  };
}
