import { DEFAULT_UNIFIED_SETTINGS, type MaxPowerDraftAsciiBackdrop } from "@t3tools/contracts";
import { useGT, useMessages } from "gt-react";

import { ANIMAL_KEYS } from "../chat/asciiAnimals/animals";
import { ANIMAL_LABELS } from "../chat/asciiAnimals/labels";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import {
  SettingResetButton,
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

type AsciiBackdropScene = Exclude<MaxPowerDraftAsciiBackdrop, "off">;

const ASCII_BACKDROP_SCENES: readonly AsciiBackdropScene[] = ["random", ...ANIMAL_KEYS];

function isAsciiBackdropScene(value: unknown): value is AsciiBackdropScene {
  return typeof value === "string" && ASCII_BACKDROP_SCENES.includes(value as AsciiBackdropScene);
}

export function MaxPowerSettingsPanel() {
  const gt = useGT();
  const m = useMessages();
  const setting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();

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
    </SettingsPageContainer>
  );
}
