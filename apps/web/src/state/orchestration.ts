import { ORCHESTRATION_V2_WS_METHODS } from "@t3tools/contracts";
import { createOrchestrationEnvironmentAtoms } from "@t3tools/client-runtime/state/orchestration";
import { createEnvironmentRpcCommand } from "@t3tools/client-runtime/state/runtime";

import { connectionAtomRuntime } from "../connection/runtime";
import { environmentShell } from "./shell";

export const orchestrationEnvironment = createOrchestrationEnvironmentAtoms(connectionAtomRuntime, {
  shellState: environmentShell.stateValueAtom,
});

export const threadTitlesRead = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:orchestration:thread-titles-read",
  tag: ORCHESTRATION_V2_WS_METHODS.getThreadTitles,
});

export const archivedShellSnapshotRead = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:orchestration:archived-shell-snapshot-read",
  tag: ORCHESTRATION_V2_WS_METHODS.getArchivedShellSnapshot,
});

export const olderSettledThreadsRead = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:orchestration:older-settled-threads-read",
  tag: ORCHESTRATION_V2_WS_METHODS.getOlderSettledThreads,
});
