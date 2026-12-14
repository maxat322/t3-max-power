import {
  EnvironmentId,
  IssueTrackerKind,
  ProjectId,
  SourceControlProviderKind,
} from "@t3tools/contracts";
import type { IssueListResult, PullRequestListResult } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  computeUnreadForgeCount,
  EMPTY_FORGE_SEEN_STATE,
  extractOpenIssueSnapshot,
  extractOpenPullRequestSnapshot,
  reconcileForgeSeenState,
} from "./forgeNotifications.logic";

const ENV_A = EnvironmentId.make("env-a");
const PROJECT_1 = ProjectId.make("project-1");
const PROJECT_2 = ProjectId.make("project-2");

const NOW = Date.parse("2026-05-01T12:00:00.000Z");

function makePrResult(
  entries: PullRequestListResult["entries"],
  overrides?: Partial<PullRequestListResult>,
): PullRequestListResult {
  return {
    viewers: { "github.com": "alice" },
    providers: [
      {
        host: "github.com",
        kind: SourceControlProviderKind.make("github"),
        searchesOnHost: true,
        projectCount: 1,
        configured: true,
        detail: null,
      },
    ],
    entries,
    nextCursors: {},
    truncated: false,
    errors: [],
    ...overrides,
  };
}

function makePrEntry(
  number: number,
  createdAt: string,
  projectId: ProjectId = PROJECT_1,
): PullRequestListResult["entries"][number] {
  return {
    provider: SourceControlProviderKind.make("github"),
    host: "github.com",
    projectId,
    projectTitle: "Demo",
    repository: "org/repo",
    number,
    title: `PR #${number}`,
    url: `https://github.com/org/repo/pull/${number}`,
    author: null,
    headBranch: `feat-${number}`,
    baseBranch: "main",
    state: "open",
    isDraft: false,
    mergeability: "mergeable",
    additions: 1,
    deletions: 0,
    createdAt,
    updatedAt: createdAt,
    viewerReviewRequested: false,
    labels: [],
  };
}

function makeIssueResult(
  entries: IssueListResult["entries"],
  overrides?: Partial<IssueListResult>,
): IssueListResult {
  return {
    viewers: {},
    trackers: [
      {
        tracker: IssueTrackerKind.make("github"),
        host: "github.com",
        projectCount: 1,
        capabilities: null,
        configured: true,
        detail: null,
      },
    ],
    entries,
    nextCursors: {},
    errors: [],
    ...overrides,
  };
}

function makeIssueEntry(
  key: string,
  createdAt: string,
  projectId: ProjectId = PROJECT_1,
): IssueListResult["entries"][number] {
  return {
    tracker: IssueTrackerKind.make("github"),
    host: "github.com",
    scope: "org/repo",
    key,
    displayKey: `#${key}`,
    title: `Issue ${key}`,
    url: `https://github.com/org/repo/issues/${key}`,
    author: null,
    state: {
      name: "Open",
      category: "open",
    },
    createdAt,
    updatedAt: createdAt,
    closedAt: null,
    assignees: [],
    labels: [],
    commentCount: 0,
    projectId,
    projectTitle: "Demo",
  };
}

describe("forgeNotifications.logic", () => {
  it("seeds existing PRs on first observation without showing a badge, then alerts on new PRs", () => {
    const projectsByEnv = new Map([[ENV_A, [PROJECT_1]]]);
    const initialSnapshot = extractOpenPullRequestSnapshot(
      [[ENV_A, makePrResult([makePrEntry(1, "2026-04-01T10:00:00.000Z")]), NOW]],
      projectsByEnv,
    );

    expect(computeUnreadForgeCount(EMPTY_FORGE_SEEN_STATE, initialSnapshot, false)).toBe(0);
    const seeded = reconcileForgeSeenState(EMPTY_FORGE_SEEN_STATE, initialSnapshot, {
      isViewing: false,
      now: NOW,
    });
    expect(seeded.changed).toBe(true);
    expect(computeUnreadForgeCount(seeded.nextState, initialSnapshot, false)).toBe(0);

    const nextSnapshot = extractOpenPullRequestSnapshot(
      [
        [
          ENV_A,
          makePrResult([
            makePrEntry(1, "2026-04-01T10:00:00.000Z"),
            makePrEntry(2, "2026-05-01T12:02:00.000Z"),
          ]),
          NOW + 120_000,
        ],
      ],
      projectsByEnv,
    );
    expect(computeUnreadForgeCount(seeded.nextState, nextSnapshot, false)).toBe(1);

    const viewed = reconcileForgeSeenState(seeded.nextState, nextSnapshot, {
      isViewing: true,
      now: NOW + 130_000,
    });
    expect(viewed.changed).toBe(true);
    expect(computeUnreadForgeCount(viewed.nextState, nextSnapshot, false)).toBe(0);
  });

  it("alerts when a project initially had zero issues and a new issue arrives later", () => {
    const projectsByEnv = new Map([[ENV_A, [PROJECT_1]]]);
    const emptySnapshot = extractOpenIssueSnapshot([[ENV_A, makeIssueResult([])]], projectsByEnv);
    const seeded = reconcileForgeSeenState(EMPTY_FORGE_SEEN_STATE, emptySnapshot, {
      isViewing: false,
      now: NOW,
    });
    expect(seeded.changed).toBe(true);

    const withNewIssue = extractOpenIssueSnapshot(
      [[ENV_A, makeIssueResult([makeIssueEntry("10", "2026-05-01T12:03:00.000Z")])]],
      projectsByEnv,
    );
    expect(computeUnreadForgeCount(seeded.nextState, withNewIssue, false)).toBe(1);
  });

  it("ignores older items predating the scope baseline and unconfigured providers", () => {
    const projectsByEnv = new Map([[ENV_A, [PROJECT_1, PROJECT_2]]]);
    const unconfigured = extractOpenPullRequestSnapshot(
      [
        [
          ENV_A,
          makePrResult([], {
            providers: [
              {
                host: "github.com",
                kind: SourceControlProviderKind.make("github"),
                searchesOnHost: true,
                projectCount: 2,
                configured: false,
                detail: "Missing gh auth",
              },
            ],
          }),
          NOW,
        ],
      ],
      projectsByEnv,
    );
    expect(unconfigured.observedScopeKeys).toEqual([]);

    const seeded = reconcileForgeSeenState(
      EMPTY_FORGE_SEEN_STATE,
      extractOpenPullRequestSnapshot([[ENV_A, makePrResult([]), NOW]], projectsByEnv),
      { isViewing: false, now: NOW },
    );

    const resurfacedOldPr = extractOpenPullRequestSnapshot(
      [[ENV_A, makePrResult([makePrEntry(99, "2025-01-01T00:00:00.000Z", PROJECT_1)]), NOW]],
      projectsByEnv,
    );
    expect(computeUnreadForgeCount(seeded.nextState, resurfacedOldPr, false)).toBe(0);
  });
});
