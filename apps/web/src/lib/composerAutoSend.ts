import type { ScopedThreadRef } from "@t3tools/contracts";
import { useSyncExternalStore } from "react";

import { composerTargetKey, type DraftId } from "../composerDraftStore";

const pendingAutoSends = new Set<string>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function requestComposerAutoSend(target: ScopedThreadRef | DraftId): void {
  const key = composerTargetKey(target);
  if (pendingAutoSends.has(key)) return;
  pendingAutoSends.add(key);
  notify();
}

export function consumeComposerAutoSend(target: ScopedThreadRef | DraftId): boolean {
  const key = composerTargetKey(target);
  if (!pendingAutoSends.delete(key)) return false;
  notify();
  return true;
}

export function useHasPendingComposerAutoSend(target: ScopedThreadRef | DraftId): boolean {
  const key = composerTargetKey(target);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => pendingAutoSends.has(key),
    () => false,
  );
}
