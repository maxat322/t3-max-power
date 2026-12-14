import { useAtomValue } from "@effect/atom-react";
import {
  AuthOrchestrationOperateScope,
  DEFAULT_UNIFIED_SETTINGS,
  MAX_SETTLED_THREAD_RETENTION_DAYS,
  MIN_SETTLED_THREAD_RETENTION_DAYS,
} from "@t3tools/contracts";
import {
  isAtomCommandInterrupted,
  settlePromise,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { part, plural, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { refreshArchivedThreadsForEnvironment } from "../../lib/archivedThreadsState";
import { runClientSettledThreadCleanup } from "../../lib/clientSettledThreadCleanup";
import { readLocalApi } from "../../localApi";
import { environmentAtomList, environmentIdsKey } from "../../state/environmentAtomList";
import { serverEnvironment } from "../../state/server";
import { readEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { toastManager } from "../ui/toast";
import { ScopedSwitch } from "./ScopedSwitch";
import { SettingResetButton, SettingsRow, SettingsSection } from "./settingsLayout";
import {
  autoSettleDaysField,
  cancelAutoSettleDaysField,
  commitAutoSettleDaysField,
  editAutoSettleDaysField,
  failAutoSettleDaysField,
  syncAutoSettleDaysField,
} from "./SettingsPanels.logic";
import { useSettingsScope } from "./SettingsScopeContext";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

const DEFAULT_ARCHIVE_SETTLED_DAYS = 14;
const DEFAULT_DELETE_SETTLED_DAYS = 30;
const RETENTION_BOUNDS = {
  min: MIN_SETTLED_THREAD_RETENTION_DAYS,
  max: MAX_SETTLED_THREAD_RETENTION_DAYS,
} as const;

const settledCleanupPermissionsAtom = environmentAtomList(
  "web-settled-thread-cleanup-permissions",
  serverEnvironment.runSettledThreadCleanup.permissionAtom,
);

function RetentionDaysInput({
  value,
  ariaLabel,
  onCommit,
}: {
  readonly value: number;
  readonly ariaLabel: string;
  readonly onCommit: (days: number, options: { onFailed: () => void }) => void;
}) {
  const [stored, setField] = useState(() => autoSettleDaysField(value));
  const field = syncAutoSettleDaysField(stored, value);
  if (field !== stored) setField(field);

  const commit = () => {
    const next = commitAutoSettleDaysField(field, RETENTION_BOUNDS);
    setField(next.field);
    if (next.submit === null) return;
    const { revision } = next.field;
    onCommit(next.submit, {
      onFailed: () => setField((current) => failAutoSettleDaysField(current, revision)),
    });
  };

  return (
    <Input
      size="sm"
      type="number"
      min={MIN_SETTLED_THREAD_RETENTION_DAYS}
      max={MAX_SETTLED_THREAD_RETENTION_DAYS}
      className="w-full sm:w-24"
      value={field.draft}
      onChange={(event) => setField(editAutoSettleDaysField(field, event.target.value))}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) {
          if (event.key === "Escape") event.stopPropagation();
          return;
        }
        if (event.key === "Enter") commit();
        if (event.key === "Escape" && field.dirty) {
          event.preventDefault();
          event.stopPropagation();
          setField(cancelAutoSettleDaysField(field));
        }
      }}
      aria-label={ariaLabel}
    />
  );
}

export function SettledThreadCleanupSection() {
  const gt = useGT();
  const messages = useMessages();
  const setting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const { connectedEnvironments, targets } = useSettingsScope();
  const [pending, setPending] = useState(false);
  const runCleanup = useAtomCommand(serverEnvironment.runSettledThreadCleanup, {
    reportFailure: false,
  });

  const supportedEnvironmentIds = new Set(
    connectedEnvironments
      .filter(
        (environment) => environment.serverConfig?.environment.capabilities.settledThreadCleanup,
      )
      .map((environment) => environment.environmentId),
  );
  const supportedTargets = targets.filter((target) =>
    supportedEnvironmentIds.has(target.environmentId),
  );
  const useServerCleanup = supportedTargets.length > 0;
  const uniqueSupportedEnvironmentIds = [
    ...new Set(supportedTargets.map((target) => target.environmentId)),
  ];
  const permissions = useAtomValue(
    settledCleanupPermissionsAtom(environmentIdsKey(uniqueSupportedEnvironmentIds)),
  );
  const allowedEnvironmentIds = new Set(
    uniqueSupportedEnvironmentIds.filter((_, index) => permissions[index] === true),
  );
  const runnableServerTargets = supportedTargets.filter((target) =>
    allowedEnvironmentIds.has(target.environmentId),
  );

  const clientTargets =
    targets.length > 0
      ? targets.filter((target) =>
          readEnvironmentScope(target.environmentId, AuthOrchestrationOperateScope),
        )
      : connectedEnvironments
          .filter((environment) =>
            readEnvironmentScope(environment.environmentId, AuthOrchestrationOperateScope),
          )
          .map((environment) => ({
            environmentId: environment.environmentId,
            projectId: null,
            label: environment.label,
          }));

  const archiveDays = useServerCleanup
    ? settings.sidebarAutoArchiveSettledAfterDays
    : settings.maxPowerAutoArchiveSettledAfterDays;
  const deleteDays = useServerCleanup
    ? settings.sidebarAutoDeleteSettledAfterDays
    : settings.maxPowerAutoDeleteSettledAfterDays;
  const defaultArchiveDays = useServerCleanup
    ? DEFAULT_UNIFIED_SETTINGS.sidebarAutoArchiveSettledAfterDays
    : DEFAULT_UNIFIED_SETTINGS.maxPowerAutoArchiveSettledAfterDays;
  const defaultDeleteDays = useServerCleanup
    ? DEFAULT_UNIFIED_SETTINGS.sidebarAutoDeleteSettledAfterDays
    : DEFAULT_UNIFIED_SETTINGS.maxPowerAutoDeleteSettledAfterDays;

  const updateArchiveDays = (value: number | null, options?: { onFailed?: () => void }) =>
    updateSettings(
      useServerCleanup
        ? { sidebarAutoArchiveSettledAfterDays: value }
        : { maxPowerAutoArchiveSettledAfterDays: value },
      options,
    );

  const updateDeleteDays = (value: number | null, options?: { onFailed?: () => void }) =>
    updateSettings(
      useServerCleanup
        ? { sidebarAutoDeleteSettledAfterDays: value }
        : { maxPowerAutoDeleteSettledAfterDays: value },
      options,
    );

  const targetHasRule = (target: (typeof supportedTargets)[number]) =>
    target.settings.sidebarAutoArchiveSettledAfterDays !== null ||
    target.settings.sidebarAutoDeleteSettledAfterDays !== null ||
    (target.projectId === null &&
      Object.values(target.settings.projectSettingsOverrides).some(
        (override) =>
          (override.sidebarAutoArchiveSettledAfterDays !== undefined &&
            override.sidebarAutoArchiveSettledAfterDays !== null) ||
          (override.sidebarAutoDeleteSettledAfterDays !== undefined &&
            override.sidebarAutoDeleteSettledAfterDays !== null),
      ));
  const targetHasDeleteRule = (target: (typeof supportedTargets)[number]) =>
    target.settings.sidebarAutoDeleteSettledAfterDays !== null ||
    (target.projectId === null &&
      Object.values(target.settings.projectSettingsOverrides).some(
        (override) =>
          override.sidebarAutoDeleteSettledAfterDays !== undefined &&
          override.sidebarAutoDeleteSettledAfterDays !== null,
      ));

  const hasRules = useServerCleanup
    ? supportedTargets.some(targetHasRule)
    : archiveDays !== null || deleteDays !== null;
  const hasDeleteRule = useServerCleanup
    ? runnableServerTargets.some(targetHasDeleteRule)
    : deleteDays !== null;
  const canRunNow = useServerCleanup ? runnableServerTargets.length > 0 : clientTargets.length > 0;

  const handleRunNow = async () => {
    if (pending || !canRunNow || !hasRules) return;
    if (hasDeleteRule) {
      const api = readLocalApi();
      if (api) {
        const confirmed = await settlePromise(() =>
          api.dialogs.confirm(
            gt`Permanently delete old settled threads matching your rules? This includes archived settled threads.`,
            { variant: "destructive" },
          ),
        );
        if (confirmed._tag === "Failure" || !confirmed.value) return;
      }
    }
    setPending(true);
    let archivedCount = 0;
    let deletedCount = 0;
    let skippedCount = 0;
    let hadError = false;

    if (useServerCleanup) {
      const touchedEnvironments = new Set<string>();
      const results = await Promise.all(
        runnableServerTargets.map(async (target) => ({
          target,
          result: await runCleanup({
            environmentId: target.environmentId,
            input: target.projectId !== null ? { projectId: target.projectId } : {},
          }),
        })),
      );
      setPending(false);

      for (const { target, result } of results) {
        if (result._tag === "Success") {
          archivedCount += result.value.archivedCount;
          deletedCount += result.value.deletedCount;
          skippedCount += result.value.skippedCount;
          if (result.value.archivedCount > 0 || result.value.deletedCount > 0) {
            touchedEnvironments.add(target.environmentId);
          }
        } else if (!isAtomCommandInterrupted(result)) {
          hadError = true;
          toastManager.add({
            type: "error",
            title: gt`Could not clean up old settled threads on ${{ label: target.label }}`,
            description:
              thrownErrorMessage(squashAtomCommandFailure(result), messages) ??
              gt`An error occurred.`,
          });
        }
      }

      for (const target of runnableServerTargets) {
        if (touchedEnvironments.has(target.environmentId)) {
          refreshArchivedThreadsForEnvironment(target.environmentId);
        }
      }
    } else {
      const results = await Promise.all(
        clientTargets.map((target) =>
          runClientSettledThreadCleanup({
            environmentId: target.environmentId,
            projectId: target.projectId,
            autoArchiveSettledAfterDays: archiveDays,
            autoDeleteSettledAfterDays: deleteDays,
          }),
        ),
      );
      setPending(false);

      for (const report of results) {
        archivedCount += report.archivedCount;
        deletedCount += report.deletedCount;
        skippedCount += report.skippedCount;
      }
    }

    if (hadError && archivedCount === 0 && deletedCount === 0) return;

    if (archivedCount === 0 && deletedCount === 0) {
      toastManager.add({
        type: "info",
        title:
          skippedCount > 0
            ? gt`No old settled threads were cleaned up`
            : gt`No old settled threads matched your rules`,
      });
      return;
    }

    const summary =
      archivedCount > 0 && deletedCount > 0
        ? gt`Archived ${{ archivedCount }} and deleted ${{ deletedCount }} old settled threads.`
        : archivedCount > 0
          ? gt`${plural(
              { count: archivedCount },
              {
                one: part`Archived ${{ count: archivedCount }} old settled thread.`,
                other: part`Archived ${{ count: archivedCount }} old settled threads.`,
              },
            )}`
          : gt`${plural(
              { count: deletedCount },
              {
                one: part`Deleted ${{ count: deletedCount }} old settled thread.`,
                other: part`Deleted ${{ count: deletedCount }} old settled threads.`,
              },
            )}`;
    toastManager.add({
      type: "success",
      title: gt`Old settled threads cleaned up`,
      description: summary,
    });
  };

  return (
    <SettingsSection id="settled-threads-cleanup" title={gt`Old settled threads`}>
      <SettingsRow
        serverScoped={useServerCleanup}
        devicePreference={!useServerCleanup}
        {...(useServerCleanup ? { settingKeys: ["sidebarAutoArchiveSettledAfterDays"] } : {})}
        {...setting("auto-archive-old-settled-threads")}
        description={
          useServerCleanup
            ? gt`Settled threads older than this archive automatically.`
            : gt`Settled threads older than this archive automatically while this app is open.`
        }
        resetAction={
          archiveDays !== defaultArchiveDays ? (
            <SettingResetButton
              ariaLabel={gt`Reset auto-archive old settled threads to default`}
              onClick={() => updateArchiveDays(defaultArchiveDays)}
            />
          ) : null
        }
        control={
          useServerCleanup ? (
            <ScopedSwitch
              settingKeys={["sidebarAutoArchiveSettledAfterDays"]}
              checked={archiveDays !== null}
              onCheckedChange={(checked) =>
                updateArchiveDays(checked ? DEFAULT_ARCHIVE_SETTLED_DAYS : null)
              }
              aria-label={gt`Auto-archive old settled threads`}
            />
          ) : (
            <Switch
              checked={archiveDays !== null}
              onCheckedChange={(checked) =>
                updateArchiveDays(checked ? DEFAULT_ARCHIVE_SETTLED_DAYS : null)
              }
              aria-label={gt`Auto-archive old settled threads`}
            />
          )
        }
      />
      {archiveDays !== null ? (
        <SettingsRow
          serverScoped={useServerCleanup}
          devicePreference={!useServerCleanup}
          {...(useServerCleanup ? { settingKeys: ["sidebarAutoArchiveSettledAfterDays"] } : {})}
          title={setting("days-before-auto-archive-settled").title}
          description={gt`Measured from when each thread was settled.`}
          control={
            <RetentionDaysInput
              value={archiveDays}
              ariaLabel={gt`Days after settling before archiving`}
              onCommit={(days, options) => updateArchiveDays(days, options)}
            />
          }
        />
      ) : null}

      <SettingsRow
        serverScoped={useServerCleanup}
        devicePreference={!useServerCleanup}
        {...(useServerCleanup ? { settingKeys: ["sidebarAutoDeleteSettledAfterDays"] } : {})}
        {...setting("auto-delete-old-settled-threads")}
        description={
          useServerCleanup
            ? gt`Settled threads older than this are permanently deleted, including archived ones.`
            : gt`Settled threads older than this are permanently deleted while this app is open, including archived ones.`
        }
        resetAction={
          deleteDays !== defaultDeleteDays ? (
            <SettingResetButton
              ariaLabel={gt`Reset auto-delete old settled threads to default`}
              onClick={() => updateDeleteDays(defaultDeleteDays)}
            />
          ) : null
        }
        control={
          useServerCleanup ? (
            <ScopedSwitch
              settingKeys={["sidebarAutoDeleteSettledAfterDays"]}
              checked={deleteDays !== null}
              onCheckedChange={(checked) =>
                updateDeleteDays(checked ? DEFAULT_DELETE_SETTLED_DAYS : null)
              }
              aria-label={gt`Auto-delete old settled threads`}
            />
          ) : (
            <Switch
              checked={deleteDays !== null}
              onCheckedChange={(checked) =>
                updateDeleteDays(checked ? DEFAULT_DELETE_SETTLED_DAYS : null)
              }
              aria-label={gt`Auto-delete old settled threads`}
            />
          )
        }
      />
      {deleteDays !== null ? (
        <SettingsRow
          serverScoped={useServerCleanup}
          devicePreference={!useServerCleanup}
          {...(useServerCleanup ? { settingKeys: ["sidebarAutoDeleteSettledAfterDays"] } : {})}
          title={setting("days-before-auto-delete-settled").title}
          description={gt`Applies to both unarchived and archived settled threads.`}
          control={
            <RetentionDaysInput
              value={deleteDays}
              ariaLabel={gt`Days after settling before deletion`}
              onCommit={(days, options) => updateDeleteDays(days, options)}
            />
          }
        />
      ) : null}

      <SettingsRow
        {...setting("clean-up-old-settled-threads-now")}
        description={
          hasRules
            ? gt`Apply the archive and delete rules above immediately.`
            : gt`Enable archiving or deletion above to run cleanup.`
        }
        control={
          <Button
            size="sm"
            variant="outline"
            disabled={pending || !hasRules || !canRunNow}
            onClick={() => void handleRunNow()}
          >
            {pending ? gt`Running…` : gt`Run now`}
          </Button>
        }
      />
    </SettingsSection>
  );
}
