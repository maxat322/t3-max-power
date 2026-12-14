import { useAtomValue } from "@effect/atom-react";
import { threadRuntimeCanArchive } from "@t3tools/client-runtime/state/models";
import {
  canSnooze,
  effectiveSnoozed,
  QUEUED_TURN_START_GRACE_MS,
} from "@t3tools/client-runtime/state/thread-settled";
import {
  AuthOrchestrationOperateScope,
  type ContextMenuItem,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { useGT } from "gt-react";
import {
  AlarmClockOffIcon,
  ArchiveIcon,
  CircleCheckIcon,
  ClockIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import { Fragment, useState } from "react";

import { useNowAfter } from "~/hooks/useDeadline";
import { useThreadShell } from "~/state/entities";
import { serverEnvironment } from "~/state/server";
import { useEnvironmentScopeDenied } from "~/state/session";

import type { ThreadActionMenuId } from "../threadActionMenu.logic";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuItemDetail, MenuPopup, MenuSeparator, MenuTrigger } from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

interface ThreadActionMenuHandle {
  readonly items: ReadonlyArray<ContextMenuItem<ThreadActionMenuId>>;
  readonly run: (action: ThreadActionMenuId) => Promise<void>;
}

interface ChatHeaderQuickActionsProps {
  readonly threadRef: ScopedThreadRef;
  readonly canOperate: boolean;
  readonly settleShortcutLabel: string | null;
  readonly readMenu: () => ThreadActionMenuHandle | null;
}

interface OpenSnoozeMenu {
  readonly items: ReadonlyArray<ContextMenuItem<ThreadActionMenuId>>;
  readonly run: (action: ThreadActionMenuId) => Promise<void>;
}

export function ChatHeaderQuickActions({
  threadRef,
  canOperate,
  settleShortcutLabel,
  readMenu,
}: ChatHeaderQuickActionsProps) {
  const gt = useGT();
  const thread = useThreadShell(threadRef);
  const configLoaded =
    useAtomValue(serverEnvironment.configValueAtom(threadRef.environmentId)) !== null;
  const canTriage = !useEnvironmentScopeDenied(
    threadRef.environmentId,
    AuthOrchestrationOperateScope,
  );
  const snoozeWakeMs = thread?.snoozedUntil != null ? Date.parse(thread.snoozedUntil) : Number.NaN;
  const queuedGraceMs =
    thread?.latestUserMessageAt != null
      ? Date.parse(thread.latestUserMessageAt) + QUEUED_TURN_START_GRACE_MS + 50
      : Number.NaN;
  const nowAfterSnooze = useNowAfter(Number.isFinite(snoozeWakeMs) ? snoozeWakeMs : null);
  const nowAfterQueuedGrace = useNowAfter(Number.isFinite(queuedGraceMs) ? queuedGraceMs : null);
  const nowMs = Math.max(nowAfterSnooze, nowAfterQueuedGrace);
  const [snoozeMenuOpen, setSnoozeMenuOpen] = useState(false);
  const [snoozeMenu, setSnoozeMenu] = useState<OpenSnoozeMenu | null>(null);

  if (thread === null) return null;

  const nowIso = new Date(nowMs).toISOString();
  const isSettled = configLoaded && thread.settledOverride === "settled";
  const isSnoozed = configLoaded && effectiveSnoozed(thread, { now: nowIso });
  const canSnoozeNow =
    configLoaded && canTriage && !isSnoozed && canSnooze(thread, { now: nowIso });
  const isRunning = !threadRuntimeCanArchive(thread.runtime);

  if (snoozeMenuOpen && (!canSnoozeNow || isSnoozed)) {
    setSnoozeMenuOpen(false);
  }

  const settleLabel = isSettled ? gt`Un-settle thread` : gt`Settle thread`;
  const settleTooltip = settleShortcutLabel
    ? isSettled
      ? gt`Un-settle thread (${{ shortcut: settleShortcutLabel }})`
      : gt`Settle thread (${{ shortcut: settleShortcutLabel }})`
    : settleLabel;
  const archiveTooltip = isRunning
    ? gt`Cannot archive while the provider is active.`
    : gt`Archive thread`;

  const runAction = (action: ThreadActionMenuId) => {
    const menu = readMenu();
    if (!menu) return;
    void menu.run(action);
  };

  const handleSnoozeMenuOpenChange = (open: boolean) => {
    if (!open) {
      setSnoozeMenuOpen(false);
      return;
    }
    const menu = readMenu();
    const snoozeItem = menu?.items.find((item) => item.id === "snooze");
    if (!menu || !snoozeItem || snoozeItem.disabled || !snoozeItem.children?.length) {
      setSnoozeMenuOpen(false);
      return;
    }
    setSnoozeMenu({ items: snoozeItem.children, run: menu.run });
    setSnoozeMenuOpen(true);
  };

  return (
    <div
      role="group"
      aria-label={gt`Thread quick actions`}
      data-chat-header-quick-actions
      className="flex shrink-0 items-center gap-0.5 [-webkit-app-region:no-drag]"
    >
      {configLoaded ? (
        isSnoozed ? (
          <SharedTooltipTrigger
            side="bottom"
            render={<span className="inline-flex shrink-0" />}
            label={gt`Wake thread`}
          >
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Wake thread`}
              disabled={!canTriage}
              onClick={() => runAction("unsnooze")}
            >
              <AlarmClockOffIcon />
            </Button>
          </SharedTooltipTrigger>
        ) : (
          <Menu open={snoozeMenuOpen} onOpenChange={handleSnoozeMenuOpenChange}>
            <SharedTooltipTrigger
              side="bottom"
              disabled={snoozeMenuOpen}
              render={<span className="inline-flex shrink-0" />}
              label={gt`Snooze thread`}
            >
              <MenuTrigger
                disabled={!canSnoozeNow}
                render={
                  <Button
                    size="icon-xs"
                    variant="ghost-muted"
                    aria-label={gt`Snooze thread`}
                    disabled={!canSnoozeNow}
                  />
                }
              >
                <ClockIcon />
              </MenuTrigger>
            </SharedTooltipTrigger>
            <MenuPopup side="bottom" align="start">
              {snoozeMenu?.items.map((item) => (
                <Fragment key={item.id}>
                  {item.separatorBefore ? <MenuSeparator /> : null}
                  <MenuItem disabled={item.disabled} onClick={() => void snoozeMenu.run(item.id)}>
                    {item.label}
                    {item.detail ? <MenuItemDetail>{item.detail}</MenuItemDetail> : null}
                  </MenuItem>
                </Fragment>
              ))}
            </MenuPopup>
          </Menu>
        )
      ) : null}

      {configLoaded ? (
        <SharedTooltipTrigger
          side="bottom"
          render={<span className="inline-flex shrink-0" />}
          label={settleTooltip}
        >
          <Button
            size="icon-xs"
            variant="ghost-muted"
            aria-label={settleLabel}
            disabled={!canTriage}
            onClick={() => runAction(isSettled ? "unsettle" : "settle")}
          >
            {isSettled ? <Undo2Icon /> : <CircleCheckIcon />}
          </Button>
        </SharedTooltipTrigger>
      ) : null}

      <SharedTooltipTrigger
        side="bottom"
        render={<span className="inline-flex shrink-0" />}
        label={archiveTooltip}
      >
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label={gt`Archive thread`}
          disabled={!canOperate || isRunning}
          onClick={() => runAction("archive")}
        >
          <ArchiveIcon />
        </Button>
      </SharedTooltipTrigger>

      <SharedTooltipTrigger
        side="bottom"
        render={<span className="inline-flex shrink-0" />}
        label={gt`Delete thread`}
      >
        <Button
          size="icon-xs"
          variant="ghost-destructive"
          data-quick-action="delete"
          aria-label={gt`Delete thread`}
          disabled={!canOperate}
          onClick={() => runAction("delete")}
        >
          <Trash2Icon />
        </Button>
      </SharedTooltipTrigger>
    </div>
  );
}
