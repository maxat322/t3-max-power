import { AuthOrchestrationOperateScope, type EnvironmentId } from "@t3tools/contracts";
import { useEffect, useRef } from "react";

import { useClientSettings } from "../hooks/useSettings";
import { runClientSettledThreadCleanup } from "../lib/clientSettledThreadCleanup";
import { useEnvironments } from "../state/environments";
import { readEnvironmentScope } from "../state/session";

const CLIENT_CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Fallback cleanup loop for environments whose server does not advertise `settledThreadCleanup`.
 * Runs only while the app is open and skips environments handled server-side.
 */
export function SettledThreadCleanupCoordinator() {
  const autoArchiveDays = useClientSettings(
    (settings) => settings.maxPowerAutoArchiveSettledAfterDays,
  );
  const autoDeleteDays = useClientSettings(
    (settings) => settings.maxPowerAutoDeleteSettledAfterDays,
  );
  const { environments } = useEnvironments();
  const runningRef = useRef(false);

  const environmentIdsKey = environments
    .filter(
      (environment) =>
        environment.connection.phase === "connected" &&
        environment.serverConfig?.environment.capabilities.settledThreadCleanup !== true,
    )
    .map((environment) => environment.environmentId)
    .join(",");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- periodic timer executing client-side settled thread cleanup against servers without native support
  useEffect(() => {
    if ((autoArchiveDays === null && autoDeleteDays === null) || environmentIdsKey.length === 0) {
      return;
    }
    const environmentIds = environmentIdsKey.split(",") as EnvironmentId[];
    let cancelled = false;
    const sweep = async () => {
      if (runningRef.current || cancelled) return;
      runningRef.current = true;
      for (const environmentId of environmentIds) {
        if (cancelled) break;
        if (!readEnvironmentScope(environmentId, AuthOrchestrationOperateScope)) continue;
        await runClientSettledThreadCleanup({
          environmentId,
          autoArchiveSettledAfterDays: autoArchiveDays,
          autoDeleteSettledAfterDays: autoDeleteDays,
        });
      }
      runningRef.current = false;
    };

    const initialTimer = window.setTimeout(() => void sweep(), 5_000);
    const interval = window.setInterval(() => void sweep(), CLIENT_CLEANUP_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [autoArchiveDays, autoDeleteDays, environmentIdsKey]);

  return null;
}
