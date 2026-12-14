import { issueEntryKey } from "@t3tools/client-runtime/state/issues";
import type {
  EnvironmentId,
  IssueListEntry,
  IssueListResult,
  MaxPowerForgeCheckInterval,
  ProjectId,
  PullRequestListEntry,
  PullRequestListResult,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";

export const FORGE_CHECK_INTERVAL_MS: Readonly<Record<MaxPowerForgeCheckInterval, number | null>> =
  {
    off: null,
    "1m": 60_000,
    "2m": 2 * 60_000,
    "3m": 3 * 60_000,
    "5m": 5 * 60_000,
    "10m": 10 * 60_000,
    "15m": 15 * 60_000,
    "30m": 30 * 60_000,
  };

export const PULL_REQUEST_SEEN_STORAGE_KEY = "t3.maxPower.pullRequests.seen.v1";
export const ISSUE_SEEN_STORAGE_KEY = "t3.maxPower.issues.seen.v1";

/** Allows slight clock drift between remote forge timestamps and the local machine. */
export const FORGE_CLOCK_SKEW_TOLERANCE_MS = 60_000;
const MAX_SEEN_KEYS = 2_000;

export const ForgeSeenStateSchema = Schema.Struct({
  baselines: Schema.Record(Schema.String, Schema.Finite),
  seenKeys: Schema.Array(Schema.String),
});
export type ForgeSeenState = typeof ForgeSeenStateSchema.Type;

export const EMPTY_FORGE_SEEN_STATE: ForgeSeenState = {
  baselines: {},
  seenKeys: [],
};

export interface ForgeNotificationItem {
  readonly key: string;
  readonly scopeKey: string;
  readonly createdAtMs: number;
}

export interface ForgeNotificationSnapshot {
  readonly items: ReadonlyArray<ForgeNotificationItem>;
  readonly observedScopeKeys: ReadonlyArray<string>;
}

export function forgeScopeKey(environmentId: EnvironmentId, projectId: ProjectId): string {
  return `${environmentId}\u0000${projectId}`;
}

export function pullRequestNotificationKey(
  environmentId: EnvironmentId,
  entry: Pick<PullRequestListEntry, "projectId" | "host" | "repository" | "number">,
): string {
  return `${environmentId}\u0000${entry.projectId}\u0000${entry.host.toLowerCase()}\u0000${entry.repository.toLowerCase()}\u0000${entry.number}`;
}

export function issueNotificationKey(
  environmentId: EnvironmentId,
  entry: Pick<IssueListEntry, "projectId" | "host" | "scope" | "key">,
): string {
  return `${environmentId}\u0000${issueEntryKey(entry)}`;
}

function parseIsoTimestampMs(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function extractOpenPullRequestSnapshot(
  observations: ReadonlyArray<readonly [EnvironmentId, PullRequestListResult, number]>,
  projectsByEnvironment: ReadonlyMap<EnvironmentId, ReadonlyArray<ProjectId>>,
): ForgeNotificationSnapshot {
  const items: Array<ForgeNotificationItem> = [];
  const observedScopeKeys = new Set<string>();
  const seenItemKeys = new Set<string>();

  for (const [environmentId, result] of observations) {
    if (result.providers.length > 0 && !result.providers.some((provider) => provider.configured)) {
      continue;
    }
    const failedProjects = new Set(result.errors.map((error) => error.projectId));
    for (const projectId of projectsByEnvironment.get(environmentId) ?? []) {
      if (!failedProjects.has(projectId)) {
        observedScopeKeys.add(forgeScopeKey(environmentId, projectId));
      }
    }
    for (const entry of result.entries) {
      if (entry.state !== "open") continue;
      const scopeKey = forgeScopeKey(environmentId, entry.projectId);
      observedScopeKeys.add(scopeKey);
      const key = pullRequestNotificationKey(environmentId, entry);
      if (seenItemKeys.has(key)) continue;
      seenItemKeys.add(key);
      items.push({
        key,
        scopeKey,
        createdAtMs: parseIsoTimestampMs(entry.createdAt),
      });
    }
  }

  return {
    items,
    observedScopeKeys: [...observedScopeKeys],
  };
}

export function extractOpenIssueSnapshot(
  answers: ReadonlyArray<readonly [EnvironmentId, IssueListResult]>,
  projectsByEnvironment: ReadonlyMap<EnvironmentId, ReadonlyArray<ProjectId>>,
): ForgeNotificationSnapshot {
  const items: Array<ForgeNotificationItem> = [];
  const observedScopeKeys = new Set<string>();
  const seenItemKeys = new Set<string>();

  for (const [environmentId, result] of answers) {
    if (result.trackers.length > 0 && !result.trackers.some((tracker) => tracker.configured)) {
      continue;
    }
    const failedProjects = new Set(result.errors.map((error) => error.projectId));
    for (const projectId of projectsByEnvironment.get(environmentId) ?? []) {
      if (!failedProjects.has(projectId)) {
        observedScopeKeys.add(forgeScopeKey(environmentId, projectId));
      }
    }
    for (const entry of result.entries) {
      if (entry.state.category !== "open") continue;
      const scopeKey = forgeScopeKey(environmentId, entry.projectId);
      observedScopeKeys.add(scopeKey);
      const key = issueNotificationKey(environmentId, entry);
      if (seenItemKeys.has(key)) continue;
      seenItemKeys.add(key);
      items.push({
        key,
        scopeKey,
        createdAtMs: parseIsoTimestampMs(entry.createdAt),
      });
    }
  }

  return {
    items,
    observedScopeKeys: [...observedScopeKeys],
  };
}

/** Pure count of unseen items whose scope has already been seeded with a baseline. */
export function computeUnreadForgeCount(
  state: ForgeSeenState,
  snapshot: ForgeNotificationSnapshot,
  isViewing: boolean,
): number {
  if (isViewing || snapshot.items.length === 0) return 0;
  const seenSet = new Set(state.seenKeys);
  let count = 0;
  for (const item of snapshot.items) {
    const baseline = state.baselines[item.scopeKey];
    if (baseline !== undefined && item.createdAtMs >= baseline && !seenSet.has(item.key)) {
      count += 1;
    }
  }
  return count;
}

function pruneSeenKeys(
  seenSet: ReadonlySet<string>,
  activeKeys: ReadonlySet<string>,
): ReadonlyArray<string> {
  if (seenSet.size <= MAX_SEEN_KEYS) return [...seenSet];
  const inactive: Array<string> = [];
  const active: Array<string> = [];
  for (const key of seenSet) {
    if (activeKeys.has(key)) active.push(key);
    else inactive.push(key);
  }
  const keepInactiveCount = Math.max(0, MAX_SEEN_KEYS - active.length);
  return [...inactive.slice(-keepInactiveCount), ...active];
}

export function reconcileForgeSeenState(
  state: ForgeSeenState,
  snapshot: ForgeNotificationSnapshot,
  options: {
    readonly isViewing: boolean;
    readonly now: number;
  },
): {
  readonly nextState: ForgeSeenState;
  readonly changed: boolean;
} {
  let changed = false;
  const baselines: Record<string, number> = { ...state.baselines };
  const newlyInitializedScopes = new Set<string>();

  for (const scopeKey of snapshot.observedScopeKeys) {
    if (baselines[scopeKey] === undefined) {
      baselines[scopeKey] = options.now - FORGE_CLOCK_SKEW_TOLERANCE_MS;
      newlyInitializedScopes.add(scopeKey);
      changed = true;
    }
  }

  const seenSet = new Set(state.seenKeys);
  for (const item of snapshot.items) {
    if (!options.isViewing && !newlyInitializedScopes.has(item.scopeKey)) {
      continue;
    }
    if (!seenSet.has(item.key)) {
      seenSet.add(item.key);
      changed = true;
    }
  }

  if (!changed) {
    return { nextState: state, changed: false };
  }

  const activeKeys = new Set(snapshot.items.map((item) => item.key));
  return {
    changed: true,
    nextState: {
      baselines,
      seenKeys: pruneSeenKeys(seenSet, activeKeys),
    },
  };
}
