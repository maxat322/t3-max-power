import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { QUEUED_TURN_START_GRACE_MS } from "@t3tools/client-runtime/state/thread-settled";
import {
  isListedThreadLineage,
  type EnvironmentId,
  type OrchestrationV2OlderSettledCursor,
  type OrchestrationV2ThreadShell,
  type ProjectId,
  type SettledThreadCleanupReport,
  type ThreadId,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";

import { appAtomRegistry } from "../rpc/atomRegistry";
import { archivedShellSnapshotRead, olderSettledThreadsRead } from "../state/orchestration";
import { environmentShell } from "../state/shell";
import { threadEnvironment } from "../state/threads";
import { refreshArchivedThreadsForEnvironment } from "./archivedThreadsState";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_OLDER_SETTLED_PAGES = 20;

const IDLE_CLEANUP_STATUSES: ReadonlySet<OrchestrationV2ThreadShell["status"]> = new Set([
  "idle",
  "completed",
  "interrupted",
  "failed",
  "cancelled",
  "rolled_back",
]);

function parseTimestampMs(value: unknown): number | null {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (value !== null && typeof value === "object" && "epochMillis" in value) {
    const epochMillis = (value as { readonly epochMillis?: unknown }).epochMillis;
    return typeof epochMillis === "number" && Number.isFinite(epochMillis) ? epochMillis : null;
  }
  return null;
}

function latestTimestampMs(values: ReadonlyArray<number | null>): number | null {
  let latest: number | null = null;
  for (const value of values) {
    if (value !== null && (latest === null || value > latest)) {
      latest = value;
    }
  }
  return latest;
}

export type ClientSettledThreadCleanupAction = "archive" | "delete" | null;

export function resolveClientSettledThreadCleanupAction(input: {
  readonly thread: OrchestrationV2ThreadShell;
  readonly nowMs: number;
  readonly autoArchiveSettledAfterDays: number | null;
  readonly autoDeleteSettledAfterDays: number | null;
}): ClientSettledThreadCleanupAction {
  const { thread, nowMs } = input;
  if (!isListedThreadLineage(thread.lineage) || thread.delegatedFrom != null) return null;
  if (thread.deletedAt !== null || thread.settledOverride !== "settled") return null;
  if (thread.pinnedAt != null) return null;

  const snoozedUntilMs = parseTimestampMs(thread.snoozedUntil);
  if (snoozedUntilMs !== null && snoozedUntilMs > nowMs) return null;

  if (
    thread.activeRunId !== null ||
    !IDLE_CLEANUP_STATUSES.has(thread.status) ||
    thread.pendingRuntimeRequest !== null ||
    (thread.pendingBackgroundTasks?.length ?? 0) > 0 ||
    (thread.pendingGuestMessageCount ?? 0) > 0
  ) {
    return null;
  }

  const latestUserMs = parseTimestampMs(thread.latestUserMessageAt);
  const latestRunRequestedMs = parseTimestampMs(thread.latestRunRequestedAt);
  const latestRunStartedMs = parseTimestampMs(thread.latestRunStartedAt);
  const latestRunCompletedMs = parseTimestampMs(thread.latestRunCompletedAt);
  const latestActivityMs = latestTimestampMs([
    latestRunRequestedMs,
    latestRunStartedMs,
    latestRunCompletedMs,
  ]);
  if (
    latestUserMs !== null &&
    (latestActivityMs === null || latestUserMs > latestActivityMs) &&
    nowMs - latestUserMs < QUEUED_TURN_START_GRACE_MS
  ) {
    return null;
  }

  const settledAtMs =
    parseTimestampMs(thread.settledAt) ??
    latestTimestampMs([latestRunCompletedMs, latestUserMs, parseTimestampMs(thread.updatedAt)]) ??
    parseTimestampMs(thread.createdAt);
  if (settledAtMs === null) return null;

  if (
    input.autoDeleteSettledAfterDays !== null &&
    settledAtMs <= nowMs - input.autoDeleteSettledAfterDays * DAY_MS
  ) {
    return "delete";
  }
  if (
    thread.archivedAt === null &&
    input.autoArchiveSettledAfterDays !== null &&
    settledAtMs <= nowMs - input.autoArchiveSettledAfterDays * DAY_MS
  ) {
    return "archive";
  }
  return null;
}

export async function runClientSettledThreadCleanup(input: {
  readonly environmentId: EnvironmentId;
  readonly projectId?: ProjectId | null;
  readonly autoArchiveSettledAfterDays: number | null;
  readonly autoDeleteSettledAfterDays: number | null;
  readonly nowMs?: number;
}): Promise<SettledThreadCleanupReport> {
  const {
    environmentId,
    projectId = null,
    autoArchiveSettledAfterDays,
    autoDeleteSettledAfterDays,
  } = input;
  if (autoArchiveSettledAfterDays === null && autoDeleteSettledAfterDays === null) {
    return { archivedCount: 0, deletedCount: 0, skippedCount: 0 };
  }

  const candidates = new Map<ThreadId, OrchestrationV2ThreadShell>();
  const shellState = appAtomRegistry.get(environmentShell.stateValueAtom(environmentId));
  const snapshot = Option.getOrNull(shellState.snapshot);
  if (snapshot) {
    for (const thread of snapshot.threads) {
      candidates.set(thread.id, thread);
    }

    const olderSettled = snapshot.olderSettled;
    const hasOlderSettled =
      olderSettled !== undefined &&
      olderSettled.counts.some(
        (entry) => (projectId === null || entry.projectId === projectId) && entry.count > 0,
      );
    if (hasOlderSettled) {
      let cursor: OrchestrationV2OlderSettledCursor = { settledAt: olderSettled.before };
      for (let page = 0; page < MAX_OLDER_SETTLED_PAGES; page += 1) {
        const pageResult = await runAtomCommand(appAtomRegistry, olderSettledThreadsRead, {
          environmentId,
          input: {
            before: cursor,
            ...(projectId !== null ? { projectIds: [projectId] } : {}),
            limit: 50,
            compactShell: true,
            compactIds: true,
          },
        });
        if (pageResult._tag !== "Success" || pageResult.value.threads.length === 0) break;
        for (const thread of pageResult.value.threads) {
          candidates.set(thread.id, thread);
        }
        if (pageResult.value.threads.length < 50) break;
        const last = pageResult.value.threads.at(-1);
        if (!last?.settledAt) break;
        cursor = { settledAt: DateTime.formatIso(last.settledAt), threadId: last.id };
      }
    }
  }

  if (autoDeleteSettledAfterDays !== null) {
    const archivedResult = await runAtomCommand(appAtomRegistry, archivedShellSnapshotRead, {
      environmentId,
      input: { compactShell: true, compactIds: true },
    });
    if (archivedResult._tag === "Success") {
      for (const thread of archivedResult.value.threads) {
        if (!candidates.has(thread.id)) {
          candidates.set(thread.id, thread);
        }
      }
    }
  }

  const nowMs = input.nowMs ?? Date.now();
  let archivedCount = 0;
  let deletedCount = 0;
  let skippedCount = 0;

  for (const thread of candidates.values()) {
    if (projectId !== null && thread.projectId !== projectId) continue;
    const action = resolveClientSettledThreadCleanupAction({
      thread,
      nowMs,
      autoArchiveSettledAfterDays,
      autoDeleteSettledAfterDays,
    });
    if (action === null) continue;
    if (action === "delete") {
      const result = await runAtomCommand(appAtomRegistry, threadEnvironment.delete, {
        environmentId,
        input: { threadId: thread.id },
      });
      if (result._tag === "Success") deletedCount += 1;
      else skippedCount += 1;
    } else {
      const result = await runAtomCommand(appAtomRegistry, threadEnvironment.archive, {
        environmentId,
        input: { threadId: thread.id },
      });
      if (result._tag === "Success") archivedCount += 1;
      else skippedCount += 1;
    }
  }

  if (archivedCount > 0 || deletedCount > 0) {
    refreshArchivedThreadsForEnvironment(environmentId);
  }

  return { archivedCount, deletedCount, skippedCount };
}
