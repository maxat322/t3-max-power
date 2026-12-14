import { useEffect, useEffectEvent, useRef } from "react";
import { useLocation } from "@tanstack/react-router";
import type { EnvironmentId, ProjectId, PullRequestListInput } from "@t3tools/contracts";

import { useClientSettings } from "../../hooks/useSettings";
import { useHiddenNavigationEntries } from "../../hooks/useHiddenNavigationEntries";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useProjects } from "../../state/entities";
import {
  useEnvironments,
  useIssuesSupported,
  usePullRequestsSupported,
} from "../../state/environments";
import { useIssueList, type IssueListTarget } from "../../state/issues";
import { usePullRequestHostList } from "../../state/pullRequests";
import {
  computeUnreadForgeCount,
  EMPTY_FORGE_SEEN_STATE,
  extractOpenIssueSnapshot,
  extractOpenPullRequestSnapshot,
  FORGE_CHECK_INTERVAL_MS,
  ForgeSeenStateSchema,
  ISSUE_SEEN_STORAGE_KEY,
  PULL_REQUEST_SEEN_STORAGE_KEY,
  reconcileForgeSeenState,
} from "./forgeNotifications.logic";

const PULL_REQUEST_BADGE_LIMIT = 99;
const ISSUE_BADGE_LIMIT = 50;

function usePeriodicForgeRefresh(
  intervalMs: number | null,
  enabled: boolean,
  onRefresh: () => void,
) {
  const runRefresh = useEffectEvent(onRefresh);
  const lastRefreshedAtRef = useRef<number>(0);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- drives background polling timer and visibility resume listeners for sidebar badge checks
  useEffect(() => {
    if (!enabled || intervalMs === null) return;
    lastRefreshedAtRef.current = Date.now();

    const trigger = () => {
      if (document.visibilityState !== "visible") return;
      lastRefreshedAtRef.current = Date.now();
      runRefresh();
    };

    const timer = window.setInterval(trigger, intervalMs);
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshedAtRef.current >= intervalMs) {
        trigger();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, intervalMs]);
}

export function useForgeNotificationBadges() {
  const checkInterval = useClientSettings((settings) => settings.maxPowerForgeCheckInterval);
  const intervalMs = FORGE_CHECK_INTERVAL_MS[checkInterval];
  const pullRequestsSupported = usePullRequestsSupported();
  const issuesSupported = useIssuesSupported();
  const [hiddenEntries] = useHiddenNavigationEntries();
  const { environments } = useEnvironments();
  const projects = useProjects();
  const pathname = useLocation({ select: (location) => location.pathname });

  const isViewingPullRequests =
    pathname === "/pull-requests" || pathname.startsWith("/pull-requests/");
  const isViewingIssues = pathname === "/issues" || pathname.startsWith("/issues/");

  const projectsByEnvironment = new Map<EnvironmentId, Array<ProjectId>>();
  for (const project of projects) {
    const list = projectsByEnvironment.get(project.environmentId);
    if (list === undefined) {
      projectsByEnvironment.set(project.environmentId, [project.id]);
    } else {
      list.push(project.id);
    }
  }

  const pollPullRequests =
    intervalMs !== null && pullRequestsSupported && !hiddenEntries.includes("pullRequests");
  const pollIssues = intervalMs !== null && issuesSupported && !hiddenEntries.includes("issues");

  const pullRequestTargets: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly input: PullRequestListInput;
  }> = pollPullRequests
    ? environments
        .filter(
          (environment) =>
            environment.serverConfig !== null &&
            projectsByEnvironment.has(environment.environmentId),
        )
        .toSorted((left, right) => left.environmentId.localeCompare(right.environmentId))
        .map((environment) => ({
          environmentId: environment.environmentId,
          input: {
            state: "open",
            involvement: "all",
            limit: PULL_REQUEST_BADGE_LIMIT,
          },
        }))
    : [];

  const issueTargets: ReadonlyArray<IssueListTarget> = pollIssues
    ? environments
        .filter(
          (environment) =>
            environment.serverConfig?.environment.capabilities.issues === true &&
            projectsByEnvironment.has(environment.environmentId),
        )
        .toSorted((left, right) => left.environmentId.localeCompare(right.environmentId))
        .map((environment) => ({
          environmentId: environment.environmentId,
          input: {
            state: "open",
            involvement: "all",
            sort: "created",
            limit: ISSUE_BADGE_LIMIT,
          },
        }))
    : [];

  const pullRequestList = usePullRequestHostList(pullRequestTargets);
  const issueList = useIssueList(issueTargets);

  usePeriodicForgeRefresh(intervalMs, pullRequestTargets.length > 0, () => {
    if (!pullRequestList.isPending) {
      pullRequestList.refresh();
    }
  });

  usePeriodicForgeRefresh(intervalMs, issueTargets.length > 0, () => {
    if (!issueList.isPending) {
      issueList.reload();
    }
  });

  const [pullRequestSeenState, setPullRequestSeenState] = useLocalStorage(
    PULL_REQUEST_SEEN_STORAGE_KEY,
    EMPTY_FORGE_SEEN_STATE,
    ForgeSeenStateSchema,
  );
  const [issueSeenState, setIssueSeenState] = useLocalStorage(
    ISSUE_SEEN_STORAGE_KEY,
    EMPTY_FORGE_SEEN_STATE,
    ForgeSeenStateSchema,
  );

  const pullRequestSnapshot = extractOpenPullRequestSnapshot(
    pullRequestList.observations,
    projectsByEnvironment,
  );
  const issueSnapshot = extractOpenIssueSnapshot(issueList.answers, projectsByEnvironment);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- persists seeded PR baselines and seen keys to localStorage on host answers or page visits
  useEffect(() => {
    if (intervalMs === null) return;
    if (
      pullRequestSnapshot.items.length === 0 &&
      pullRequestSnapshot.observedScopeKeys.length === 0
    ) {
      return;
    }
    const reconciled = reconcileForgeSeenState(pullRequestSeenState, pullRequestSnapshot, {
      isViewing: isViewingPullRequests,
      now: Date.now(),
    });
    if (reconciled.changed) {
      setPullRequestSeenState(reconciled.nextState);
    }
  }, [
    intervalMs,
    isViewingPullRequests,
    pullRequestSeenState,
    pullRequestSnapshot,
    setPullRequestSeenState,
  ]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- persists seeded issue baselines and seen keys to localStorage on host answers or page visits
  useEffect(() => {
    if (intervalMs === null) return;
    if (issueSnapshot.items.length === 0 && issueSnapshot.observedScopeKeys.length === 0) {
      return;
    }
    const reconciled = reconcileForgeSeenState(issueSeenState, issueSnapshot, {
      isViewing: isViewingIssues,
      now: Date.now(),
    });
    if (reconciled.changed) {
      setIssueSeenState(reconciled.nextState);
    }
  }, [intervalMs, isViewingIssues, issueSeenState, issueSnapshot, setIssueSeenState]);

  const unreadPullRequestCount =
    pollPullRequests && pullRequestTargets.length > 0
      ? computeUnreadForgeCount(pullRequestSeenState, pullRequestSnapshot, isViewingPullRequests)
      : 0;

  const unreadIssueCount =
    pollIssues && issueTargets.length > 0
      ? computeUnreadForgeCount(issueSeenState, issueSnapshot, isViewingIssues)
      : 0;

  return {
    unreadPullRequestCount,
    unreadIssueCount,
  };
}
