import {
  DEFAULT_UNIFIED_SETTINGS,
  type MaxPowerCommitAction,
  type MaxPowerDraftAsciiBackdrop,
  type MaxPowerForgeCheckInterval,
  type NotificationDuration,
} from "@t3tools/contracts";
import { msg, type Msg, useGT, useMessages } from "gt-react";

import { NOTIFICATION_DURATION_LABELS } from "../../threadNotifications";
import { ANIMAL_KEYS } from "../chat/asciiAnimals/animals";
import { ANIMAL_LABELS } from "../chat/asciiAnimals/labels";
import { COMMIT_AGENT_ACTIONS } from "../chat/ThreadCustomActionsCard";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { SettledThreadCleanupSection } from "./SettledThreadCleanupSection";
import {
  SettingResetButton,
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

const NOTIFICATION_DURATIONS: readonly NotificationDuration[] = [
  "system",
  "5s",
  "10s",
  "15s",
  "30s",
  "until-dismissed",
];

const COMMIT_ACTION_IDS: readonly MaxPowerCommitAction[] = [
  "commit-organize",
  "commit-archive",
  "commit-delete",
];

const FORGE_CHECK_INTERVAL_LABELS = {
  off: msg({ context: "pull request and issue check interval" })`Off`,
  "1m": msg("Every 1 minute"),
  "2m": msg("Every 2 minutes"),
  "3m": msg("Every 3 minutes"),
  "5m": msg("Every 5 minutes"),
  "10m": msg("Every 10 minutes"),
  "15m": msg("Every 15 minutes"),
  "30m": msg("Every 30 minutes"),
} as const satisfies Record<MaxPowerForgeCheckInterval, string | Msg>;

const FORGE_CHECK_INTERVALS: readonly MaxPowerForgeCheckInterval[] = [
  "off",
  "1m",
  "2m",
  "3m",
  "5m",
  "10m",
  "15m",
  "30m",
];

type AsciiBackdropScene = Exclude<MaxPowerDraftAsciiBackdrop, "off">;

const ASCII_BACKDROP_SCENES: readonly AsciiBackdropScene[] = ["random", ...ANIMAL_KEYS];

function isNotificationDuration(value: unknown): value is NotificationDuration {
  return (
    typeof value === "string" && NOTIFICATION_DURATIONS.includes(value as NotificationDuration)
  );
}

function isCommitAction(value: unknown): value is MaxPowerCommitAction {
  return typeof value === "string" && COMMIT_ACTION_IDS.includes(value as MaxPowerCommitAction);
}

function isAsciiBackdropScene(value: unknown): value is AsciiBackdropScene {
  return typeof value === "string" && ASCII_BACKDROP_SCENES.includes(value as AsciiBackdropScene);
}

function isForgeCheckInterval(value: unknown): value is MaxPowerForgeCheckInterval {
  return (
    typeof value === "string" && FORGE_CHECK_INTERVALS.includes(value as MaxPowerForgeCheckInterval)
  );
}

export function MaxPowerSettingsPanel() {
  const gt = useGT();
  const m = useMessages();
  const setting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();

  const commitActionLabel = (id: MaxPowerCommitAction): string => {
    const action = COMMIT_AGENT_ACTIONS.find((candidate) => candidate.id === id);
    return action ? m(action.label) : id;
  };

  const asciiBackdropEnabled =
    settings.maxPowerDraftAsciiBackdropEnabled && settings.maxPowerDraftAsciiBackdrop !== "off";
  const activeAsciiScene: AsciiBackdropScene =
    settings.maxPowerDraftAsciiBackdrop === "off" ? "random" : settings.maxPowerDraftAsciiBackdrop;

  const asciiBackdropSceneLabel = (value: AsciiBackdropScene): string => {
    if (value === "random") return gt`Random`;
    return m(ANIMAL_LABELS[value]);
  };

  return (
    <SettingsPageContainer>
      <SettingsSection id="max-power-interface" title={gt`Interface`}>
        <SettingsRow
          devicePreference
          {...setting("max-power-header-quick-actions")}
          description={gt`Show snooze, settle, archive, and delete buttons next to the thread title.`}
          resetAction={
            settings.maxPowerHeaderQuickActionsEnabled !==
            DEFAULT_UNIFIED_SETTINGS.maxPowerHeaderQuickActionsEnabled ? (
              <SettingResetButton
                ariaLabel={gt`Reset thread header quick actions to default`}
                onClick={() =>
                  updateSettings({
                    maxPowerHeaderQuickActionsEnabled:
                      DEFAULT_UNIFIED_SETTINGS.maxPowerHeaderQuickActionsEnabled,
                  })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={settings.maxPowerHeaderQuickActionsEnabled}
              onCheckedChange={(checked) =>
                updateSettings({ maxPowerHeaderQuickActionsEnabled: Boolean(checked) })
              }
              aria-label={gt`Thread header quick actions`}
            />
          }
        />

        <SettingsRow
          devicePreference
          {...setting("max-power-custom-actions-card")}
          description={gt`Show the extra actions card below thread details with quick commit prompts.`}
          resetAction={
            settings.maxPowerCustomActionsCardEnabled !==
            DEFAULT_UNIFIED_SETTINGS.maxPowerCustomActionsCardEnabled ? (
              <SettingResetButton
                ariaLabel={gt`Reset custom thread actions card to default`}
                onClick={() =>
                  updateSettings({
                    maxPowerCustomActionsCardEnabled:
                      DEFAULT_UNIFIED_SETTINGS.maxPowerCustomActionsCardEnabled,
                  })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={settings.maxPowerCustomActionsCardEnabled}
              onCheckedChange={(checked) =>
                updateSettings({ maxPowerCustomActionsCardEnabled: Boolean(checked) })
              }
              aria-label={gt`Custom thread actions card`}
            />
          }
        />

        {settings.maxPowerCustomActionsCardEnabled ? (
          <SettingsRow
            devicePreference
            {...setting("max-power-default-commit-action")}
            description={gt`Prompt sent when clicking the primary commit button in the custom actions card.`}
            resetAction={
              settings.maxPowerDefaultCommitAction !==
              DEFAULT_UNIFIED_SETTINGS.maxPowerDefaultCommitAction ? (
                <SettingResetButton
                  ariaLabel={gt`Reset default commit action to default`}
                  onClick={() =>
                    updateSettings({
                      maxPowerDefaultCommitAction:
                        DEFAULT_UNIFIED_SETTINGS.maxPowerDefaultCommitAction,
                    })
                  }
                />
              ) : null
            }
            control={
              <Select
                value={settings.maxPowerDefaultCommitAction}
                onValueChange={(value) => {
                  if (!isCommitAction(value)) return;
                  updateSettings({ maxPowerDefaultCommitAction: value });
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-full sm:w-56"
                  aria-label={gt`Default commit action`}
                >
                  <SelectValue>
                    {commitActionLabel(settings.maxPowerDefaultCommitAction)}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  {COMMIT_AGENT_ACTIONS.map((option) => (
                    <SelectItem key={option.id} hideIndicator value={option.id}>
                      {m(option.label)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            }
          />
        ) : null}
      </SettingsSection>

      <SettingsSection id="max-power-draft-backdrop" title={gt`Draft backdrop`}>
        <SettingsRow
          devicePreference
          {...setting("max-power-draft-ascii-backdrop")}
          description={gt`Animated ASCII scene shown behind empty draft threads.`}
          resetAction={
            !asciiBackdropEnabled ? (
              <SettingResetButton
                ariaLabel={gt`Reset ASCII backdrop to default`}
                onClick={() =>
                  updateSettings({
                    maxPowerDraftAsciiBackdropEnabled:
                      DEFAULT_UNIFIED_SETTINGS.maxPowerDraftAsciiBackdropEnabled,
                    maxPowerDraftAsciiBackdrop:
                      settings.maxPowerDraftAsciiBackdrop === "off"
                        ? DEFAULT_UNIFIED_SETTINGS.maxPowerDraftAsciiBackdrop
                        : settings.maxPowerDraftAsciiBackdrop,
                  })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={asciiBackdropEnabled}
              onCheckedChange={(checked) => {
                const enabled = Boolean(checked);
                updateSettings({
                  maxPowerDraftAsciiBackdropEnabled: enabled,
                  ...(enabled && settings.maxPowerDraftAsciiBackdrop === "off"
                    ? { maxPowerDraftAsciiBackdrop: "random" }
                    : {}),
                });
              }}
              aria-label={gt`ASCII animals backdrop`}
            />
          }
        />

        {asciiBackdropEnabled ? (
          <SettingsRow
            devicePreference
            {...setting("max-power-draft-ascii-scene")}
            description={gt`Choose a specific ASCII scene or rotate randomly on each new draft.`}
            resetAction={
              activeAsciiScene !== DEFAULT_UNIFIED_SETTINGS.maxPowerDraftAsciiBackdrop ? (
                <SettingResetButton
                  ariaLabel={gt`Reset ASCII backdrop scene to default`}
                  onClick={() =>
                    updateSettings({
                      maxPowerDraftAsciiBackdrop:
                        DEFAULT_UNIFIED_SETTINGS.maxPowerDraftAsciiBackdrop,
                    })
                  }
                />
              ) : null
            }
            control={
              <Select
                value={activeAsciiScene}
                onValueChange={(value) => {
                  if (!isAsciiBackdropScene(value)) return;
                  updateSettings({ maxPowerDraftAsciiBackdrop: value });
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-full sm:w-56"
                  aria-label={gt`ASCII backdrop scene`}
                >
                  <SelectValue>{asciiBackdropSceneLabel(activeAsciiScene)}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  {ASCII_BACKDROP_SCENES.map((option) => (
                    <SelectItem key={option} hideIndicator value={option}>
                      {asciiBackdropSceneLabel(option)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            }
          />
        ) : null}

        <SettingsRow
          devicePreference
          {...setting("max-power-draft-ascii-picker")}
          description={gt`Show the corner button on empty draft threads to switch or hide the ASCII backdrop.`}
          resetAction={
            settings.maxPowerDraftAsciiPickerVisible !==
            DEFAULT_UNIFIED_SETTINGS.maxPowerDraftAsciiPickerVisible ? (
              <SettingResetButton
                ariaLabel={gt`Reset ASCII backdrop switcher visibility to default`}
                onClick={() =>
                  updateSettings({
                    maxPowerDraftAsciiPickerVisible:
                      DEFAULT_UNIFIED_SETTINGS.maxPowerDraftAsciiPickerVisible,
                  })
                }
              />
            ) : null
          }
          control={
            <Switch
              checked={settings.maxPowerDraftAsciiPickerVisible}
              onCheckedChange={(checked) =>
                updateSettings({ maxPowerDraftAsciiPickerVisible: Boolean(checked) })
              }
              aria-label={gt`Show ASCII backdrop switcher`}
            />
          }
        />
      </SettingsSection>

      <SettingsSection id="max-power-notifications" title={gt`Notifications`}>
        <SettingsRow
          devicePreference
          {...setting("notification-duration")}
          description={gt`How long desktop notifications stay on screen before closing automatically. Timed durations keep Windows notifications clickable until they close.`}
          resetAction={
            settings.notificationDuration !== DEFAULT_UNIFIED_SETTINGS.notificationDuration ? (
              <SettingResetButton
                ariaLabel={gt`Reset notification duration to default`}
                onClick={() =>
                  updateSettings({
                    notificationDuration: DEFAULT_UNIFIED_SETTINGS.notificationDuration,
                  })
                }
              />
            ) : null
          }
          control={
            <Select
              value={settings.notificationDuration}
              onValueChange={(value) => {
                if (!isNotificationDuration(value)) return;
                updateSettings({ notificationDuration: value });
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-full sm:w-56"
                aria-label={gt`Notification duration`}
              >
                <SelectValue>
                  {m(NOTIFICATION_DURATION_LABELS[settings.notificationDuration])}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {Object.entries(NOTIFICATION_DURATION_LABELS).map(([value, label]) => (
                  <SelectItem key={value} hideIndicator value={value}>
                    {m(label)}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />

        <SettingsRow
          devicePreference
          {...setting("max-power-forge-check-interval")}
          description={gt`How often to check for new open pull requests and issues to show sidebar notification dots.`}
          resetAction={
            settings.maxPowerForgeCheckInterval !==
            DEFAULT_UNIFIED_SETTINGS.maxPowerForgeCheckInterval ? (
              <SettingResetButton
                ariaLabel={gt`Reset PR & issue check interval to default`}
                onClick={() =>
                  updateSettings({
                    maxPowerForgeCheckInterval: DEFAULT_UNIFIED_SETTINGS.maxPowerForgeCheckInterval,
                  })
                }
              />
            ) : null
          }
          control={
            <Select
              value={settings.maxPowerForgeCheckInterval}
              onValueChange={(value) => {
                if (!isForgeCheckInterval(value)) return;
                updateSettings({ maxPowerForgeCheckInterval: value });
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-full sm:w-56"
                aria-label={gt`PR & issue check interval`}
              >
                <SelectValue>
                  {m(FORGE_CHECK_INTERVAL_LABELS[settings.maxPowerForgeCheckInterval])}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {FORGE_CHECK_INTERVALS.map((value) => (
                  <SelectItem key={value} hideIndicator value={value}>
                    {m(FORGE_CHECK_INTERVAL_LABELS[value])}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>

      <SettledThreadCleanupSection />
    </SettingsPageContainer>
  );
}
