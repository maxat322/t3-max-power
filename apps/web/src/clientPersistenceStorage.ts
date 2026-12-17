import {
  ClientSettingsSchema,
  MaxPowerCommitAction,
  MaxPowerCustomActions,
  MaxPowerDraftAsciiBackdrop,
  MaxPowerForgeCheckInterval,
  MaxPowerSubagentRoles,
  MaxPowerSubagentScope,
  NotificationDuration,
  SettledThreadRetentionDays,
  type ClientSettings,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";

import { getLocalStorageItem, setLocalStorageItem } from "./hooks/useLocalStorage";

const CLIENT_SETTINGS_STORAGE_KEY = "t3code:client-settings:v1";
const MAX_POWER_CLIENT_SETTINGS_FALLBACK_KEY = "t3code:max-power-client-settings:v1";
const LEGACY_CUSTOM_ACTIONS_FALLBACK_KEY = "t3code:max-power-custom-actions:v1";

export const MAX_POWER_CLIENT_SETTINGS_KEYS = [
  "notificationDuration",
  "maxPowerHeaderQuickActionsEnabled",
  "maxPowerCustomActionsCardEnabled",
  "maxPowerDefaultCommitAction",
  "maxPowerCustomActions",
  "maxPowerDraftAsciiBackdropEnabled",
  "maxPowerDraftAsciiBackdrop",
  "maxPowerDraftAsciiPickerVisible",
  "maxPowerAutoArchiveSettledAfterDays",
  "maxPowerAutoDeleteSettledAfterDays",
  "maxPowerForgeCheckInterval",
  "maxPowerSubagentRoles",
  "maxPowerSubagentScope",
] as const;

const MaxPowerClientSettingsFallbackSchema = Schema.Struct({
  notificationDuration: Schema.optionalKey(NotificationDuration),
  maxPowerHeaderQuickActionsEnabled: Schema.optionalKey(Schema.Boolean),
  maxPowerCustomActionsCardEnabled: Schema.optionalKey(Schema.Boolean),
  maxPowerDefaultCommitAction: Schema.optionalKey(MaxPowerCommitAction),
  maxPowerCustomActions: Schema.optionalKey(MaxPowerCustomActions),
  maxPowerDraftAsciiBackdropEnabled: Schema.optionalKey(Schema.Boolean),
  maxPowerDraftAsciiBackdrop: Schema.optionalKey(MaxPowerDraftAsciiBackdrop),
  maxPowerDraftAsciiPickerVisible: Schema.optionalKey(Schema.Boolean),
  maxPowerAutoArchiveSettledAfterDays: Schema.optionalKey(
    Schema.NullOr(SettledThreadRetentionDays),
  ),
  maxPowerAutoDeleteSettledAfterDays: Schema.optionalKey(Schema.NullOr(SettledThreadRetentionDays)),
  maxPowerForgeCheckInterval: Schema.optionalKey(MaxPowerForgeCheckInterval),
  maxPowerSubagentRoles: Schema.optionalKey(MaxPowerSubagentRoles),
  maxPowerSubagentScope: Schema.optionalKey(MaxPowerSubagentScope),
});

export type MaxPowerClientSettingsFallback = typeof MaxPowerClientSettingsFallbackSchema.Type;

function hasWindow(): boolean {
  return typeof window !== "undefined";
}

function hasLocalStorage(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.localStorage?.getItem === "function" &&
      typeof window.localStorage?.setItem === "function"
    );
  } catch {
    return false;
  }
}

export function readMaxPowerClientSettingsFallback(): MaxPowerClientSettingsFallback | null {
  if (!hasLocalStorage()) {
    return null;
  }
  try {
    const stored = getLocalStorageItem(
      MAX_POWER_CLIENT_SETTINGS_FALLBACK_KEY,
      MaxPowerClientSettingsFallbackSchema,
    );
    if (stored !== null) {
      return stored;
    }
    const legacyActions = getLocalStorageItem(
      LEGACY_CUSTOM_ACTIONS_FALLBACK_KEY,
      MaxPowerCustomActions,
    );
    return legacyActions !== null ? { maxPowerCustomActions: legacyActions } : null;
  } catch {
    return null;
  }
}

export function writeMaxPowerClientSettingsFallback(settings: ClientSettings): void {
  if (!hasLocalStorage()) {
    return;
  }
  try {
    const payload: MaxPowerClientSettingsFallback = {
      notificationDuration: settings.notificationDuration,
      maxPowerHeaderQuickActionsEnabled: settings.maxPowerHeaderQuickActionsEnabled,
      maxPowerCustomActionsCardEnabled: settings.maxPowerCustomActionsCardEnabled,
      maxPowerDefaultCommitAction: settings.maxPowerDefaultCommitAction,
      maxPowerCustomActions: settings.maxPowerCustomActions,
      maxPowerDraftAsciiBackdropEnabled: settings.maxPowerDraftAsciiBackdropEnabled,
      maxPowerDraftAsciiBackdrop: settings.maxPowerDraftAsciiBackdrop,
      maxPowerDraftAsciiPickerVisible: settings.maxPowerDraftAsciiPickerVisible,
      maxPowerAutoArchiveSettledAfterDays: settings.maxPowerAutoArchiveSettledAfterDays,
      maxPowerAutoDeleteSettledAfterDays: settings.maxPowerAutoDeleteSettledAfterDays,
      maxPowerForgeCheckInterval: settings.maxPowerForgeCheckInterval,
      maxPowerSubagentRoles: settings.maxPowerSubagentRoles,
      maxPowerSubagentScope: settings.maxPowerSubagentScope,
    };
    setLocalStorageItem(
      MAX_POWER_CLIENT_SETTINGS_FALLBACK_KEY,
      payload,
      MaxPowerClientSettingsFallbackSchema,
    );
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

export function readBrowserClientSettings(): ClientSettings | null {
  if (!hasWindow()) {
    return null;
  }

  return getLocalStorageItem(CLIENT_SETTINGS_STORAGE_KEY, ClientSettingsSchema);
}

export function writeBrowserClientSettings(settings: ClientSettings): void {
  if (!hasWindow()) {
    return;
  }

  setLocalStorageItem(CLIENT_SETTINGS_STORAGE_KEY, settings, ClientSettingsSchema);
}

/** Storage events fire only for other tabs' writes; a null key means storage was cleared. */
export function subscribeBrowserClientSettingsWrites(onChange: () => void): () => void {
  if (!hasWindow()) {
    return () => undefined;
  }
  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === CLIENT_SETTINGS_STORAGE_KEY ||
      event.key === MAX_POWER_CLIENT_SETTINGS_FALLBACK_KEY ||
      event.key === null
    ) {
      onChange();
    }
  };
  const target = window;
  target.addEventListener("storage", handleStorage);
  return () => target.removeEventListener("storage", handleStorage);
}
