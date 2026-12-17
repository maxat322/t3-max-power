import {
  DEFAULT_UNIFIED_SETTINGS,
  MAX_POWER_CUSTOM_ACTIONS_LIMIT,
  MAX_POWER_CUSTOM_ACTION_LIST_ITEMS_LIMIT,
  type MaxPowerCustomAction,
  type MaxPowerCustomActionIcon,
  type MaxPowerCustomActionItem,
} from "@t3tools/contracts";
import { Plural, T, useGT, Var } from "gt-react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  PencilIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";

import { cn } from "../../lib/utils";
import { CustomActionIcon } from "../chat/CustomActionIcon";
import {
  areMaxPowerCustomActionsEqual,
  createCustomActionId,
  moveArrayItem,
  resolveSelectedListItem,
} from "../chat/customActions.logic";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Textarea } from "../ui/textarea";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { CustomActionIconPicker } from "./CustomActionIconPicker";
import { SettingResetButton, SettingsRow, useSettingsControlLock } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

const DEFAULT_ICON: MaxPowerCustomActionIcon = { kind: "lucide", name: "zap" };

interface DraftItem {
  readonly id: string;
  readonly label: string;
  readonly icon: MaxPowerCustomActionIcon;
  readonly prompt: string;
  readonly sendImmediately: boolean;
}

function createEmptyItem(): DraftItem {
  return {
    id: createCustomActionId("item"),
    label: "",
    icon: DEFAULT_ICON,
    prompt: "",
    sendImmediately: true,
  };
}

function CustomActionEditorDialog({
  initialAction,
  open,
  onOpenChange,
  onSave,
}: {
  readonly initialAction: MaxPowerCustomAction | null;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSave: (action: MaxPowerCustomAction) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full sm:w-[36rem]">
        {/* Mounts fresh per open so draft state initializes directly from initialAction. */}
        <CustomActionEditorBody
          initialAction={initialAction}
          onClose={() => onOpenChange(false)}
          onSave={onSave}
        />
      </DialogPopup>
    </Dialog>
  );
}

function CustomActionEditorBody({
  initialAction,
  onClose,
  onSave,
}: {
  readonly initialAction: MaxPowerCustomAction | null;
  readonly onClose: () => void;
  readonly onSave: (action: MaxPowerCustomAction) => void;
}) {
  const gt = useGT();
  const isEditing = initialAction !== null;
  const initialSingle = initialAction?.kind === "single" ? initialAction : null;
  const initialList = initialAction?.kind === "list" ? initialAction : null;

  const [kind, setKind] = useState<MaxPowerCustomAction["kind"]>(initialAction?.kind ?? "single");
  const [singleLabel, setSingleLabel] = useState(initialSingle?.label ?? "");
  const [singleIcon, setSingleIcon] = useState<MaxPowerCustomActionIcon>(
    initialSingle?.icon ?? DEFAULT_ICON,
  );
  const [singlePrompt, setSinglePrompt] = useState(initialSingle?.prompt ?? "");
  const [singleSendImmediately, setSingleSendImmediately] = useState(
    initialSingle?.sendImmediately ?? true,
  );

  const [listLabel, setListLabel] = useState(initialList?.label ?? "");
  const [listItems, setListItems] = useState<DraftItem[]>(() =>
    initialList && initialList.items.length > 0
      ? initialList.items.map((item) => ({ ...item }))
      : [createEmptyItem()],
  );
  const [selectedItemId, setSelectedItemId] = useState<string>(
    initialList?.selectedItemId ?? initialList?.items[0]?.id ?? "",
  );

  const switchKind = (nextKind: MaxPowerCustomAction["kind"]) => {
    if (nextKind === kind) return;
    if (nextKind === "list") {
      const hasAnyFilledListItem = listItems.some(
        (item) => item.label.trim().length > 0 || item.prompt.trim().length > 0,
      );
      if (
        !hasAnyFilledListItem &&
        (singleLabel.trim().length > 0 || singlePrompt.trim().length > 0)
      ) {
        const seeded: DraftItem = {
          id: listItems[0]?.id ?? createCustomActionId("item"),
          label: singleLabel,
          icon: singleIcon,
          prompt: singlePrompt,
          sendImmediately: singleSendImmediately,
        };
        setListItems([seeded]);
        setSelectedItemId(seeded.id);
        if (!listLabel.trim()) {
          setListLabel(singleLabel);
        }
      }
    } else {
      const activeItem = listItems.find((item) => item.id === selectedItemId) ?? listItems[0];
      if (!singleLabel.trim() && !singlePrompt.trim() && activeItem) {
        setSingleLabel(activeItem.label);
        setSingleIcon(activeItem.icon);
        setSinglePrompt(activeItem.prompt);
        setSingleSendImmediately(activeItem.sendImmediately);
      }
    }
    setKind(nextKind);
  };

  const updateListItem = (id: string, patch: Partial<DraftItem>) => {
    setListItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const addListItem = () => {
    if (listItems.length >= MAX_POWER_CUSTOM_ACTION_LIST_ITEMS_LIMIT) return;
    const nextItem = createEmptyItem();
    setListItems((current) => [...current, nextItem]);
    if (!selectedItemId) {
      setSelectedItemId(nextItem.id);
    }
  };

  const removeListItem = (id: string) => {
    setListItems((current) => {
      if (current.length <= 1) return current;
      const next = current.filter((item) => item.id !== id);
      if (selectedItemId === id) {
        setSelectedItemId(next[0]?.id ?? "");
      }
      return next;
    });
  };

  const moveListItem = (index: number, delta: -1 | 1) => {
    setListItems((current) => moveArrayItem(current, index, index + delta));
  };

  const isSingleValid = singleLabel.trim().length > 0 && singlePrompt.trim().length > 0;
  const isListValid =
    listItems.length > 0 &&
    listItems.every((item) => item.label.trim().length > 0 && item.prompt.trim().length > 0);
  const canSave = kind === "single" ? isSingleValid : isListValid;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSave) return;
    const actionId = initialAction?.id ?? createCustomActionId("action");
    if (kind === "single") {
      onSave({
        kind: "single",
        id: actionId,
        label: singleLabel.trim(),
        icon: singleIcon,
        prompt: singlePrompt.trim(),
        sendImmediately: singleSendImmediately,
      });
      onClose();
      return;
    }

    const sanitizedItems: MaxPowerCustomActionItem[] = listItems.map((item) => ({
      id: item.id,
      label: item.label.trim(),
      icon: item.icon,
      prompt: item.prompt.trim(),
      sendImmediately: item.sendImmediately,
    }));
    const resolvedDefault =
      sanitizedItems.find((item) => item.id === selectedItemId) ?? sanitizedItems[0];
    const resolvedLabel = listLabel.trim() || resolvedDefault?.label || gt`Action list`;
    onSave({
      kind: "list",
      id: actionId,
      label: resolvedLabel,
      icon: resolvedDefault?.icon ?? DEFAULT_ICON,
      ...(resolvedDefault ? { selectedItemId: resolvedDefault.id } : {}),
      items: sanitizedItems,
    });
    onClose();
  };

  const formId = "custom-action-editor-form";
  const effectiveSelectedItemId = listItems.some((item) => item.id === selectedItemId)
    ? selectedItemId
    : (listItems[0]?.id ?? "");

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {isEditing ? <T>Edit action button</T> : <T>Add action button</T>}
        </DialogTitle>
        <DialogDescription>
          <T>Configure a single prompt button or a dropdown list for the thread actions panel.</T>
        </DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex min-h-0 flex-col">
        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>
              <T>Button type</T>
            </Label>
            <ToggleGroup
              aria-label={gt`Button type`}
              variant="segmented"
              value={[kind]}
              onValueChange={(next) => {
                const value = next[0];
                if (value === "single" || value === "list") {
                  switchKind(value);
                }
              }}
            >
              <Toggle value="single">
                <T>Single button</T>
              </Toggle>
              <Toggle value="list">
                <T>Dropdown list</T>
              </Toggle>
            </ToggleGroup>
          </div>

          {kind === "single" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="custom-action-label">
                  <T>Label and icon</T>
                </Label>
                <div className="flex items-center gap-2">
                  <CustomActionIconPicker
                    value={singleIcon}
                    onChange={setSingleIcon}
                    ariaLabel={gt`Choose button icon`}
                  />
                  <Input
                    id="custom-action-label"
                    value={singleLabel}
                    maxLength={80}
                    placeholder={gt`e.g. Review changes`}
                    onChange={(event) => setSingleLabel(event.currentTarget.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custom-action-prompt">
                  <T>Prompt for agent</T>
                </Label>
                <Textarea
                  id="custom-action-prompt"
                  rows={4}
                  maxLength={8000}
                  value={singlePrompt}
                  placeholder={gt`Write the prompt to send to the agent...`}
                  onChange={(event) => setSinglePrompt(event.currentTarget.value)}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5">
                <Checkbox
                  checked={singleSendImmediately}
                  onCheckedChange={(checked) => setSingleSendImmediately(Boolean(checked))}
                />
                <span className="space-y-0.5 text-sm leading-tight">
                  <span className="block font-medium text-foreground">
                    <T>Send immediately</T>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    <T>When unchecked, inserts the prompt into the message box without sending.</T>
                  </span>
                </span>
              </label>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="custom-action-list-label">
                  <T>List name</T>
                </Label>
                <Input
                  id="custom-action-list-label"
                  value={listLabel}
                  maxLength={80}
                  placeholder={gt`e.g. Commit actions`}
                  onChange={(event) => setListLabel(event.currentTarget.value)}
                />
                <p className="text-xs text-muted-foreground">
                  <T>
                    Shown in settings and as the dropdown tooltip. The button shows the selected
                    option.
                  </T>
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Label>
                    <T>List options</T>
                  </Label>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={listItems.length >= MAX_POWER_CUSTOM_ACTION_LIST_ITEMS_LIMIT}
                    onClick={addListItem}
                  >
                    <PlusIcon aria-hidden />
                    <T>Add option</T>
                  </Button>
                </div>

                <div className="space-y-2.5">
                  {listItems.map((item, index) => {
                    const isDefault = item.id === effectiveSelectedItemId;
                    return (
                      <div
                        key={item.id}
                        className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-2.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <CustomActionIconPicker
                            size="sm"
                            value={item.icon}
                            onChange={(icon) => updateListItem(item.id, { icon })}
                            ariaLabel={gt`Choose option icon`}
                          />
                          <Input
                            size="sm"
                            value={item.label}
                            maxLength={80}
                            aria-label={gt`Option label`}
                            placeholder={gt`Option label`}
                            onChange={(event) =>
                              updateListItem(item.id, { label: event.currentTarget.value })
                            }
                          />
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost-muted"
                            disabled={index === 0}
                            aria-label={gt`Move option up`}
                            onClick={() => moveListItem(index, -1)}
                          >
                            <ChevronUpIcon aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost-muted"
                            disabled={index === listItems.length - 1}
                            aria-label={gt`Move option down`}
                            onClick={() => moveListItem(index, 1)}
                          >
                            <ChevronDownIcon aria-hidden />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost-destructive"
                            disabled={listItems.length <= 1}
                            aria-label={gt`Remove option`}
                            onClick={() => removeListItem(item.id)}
                          >
                            <Trash2Icon aria-hidden />
                          </Button>
                        </div>

                        <Textarea
                          size="sm"
                          rows={2}
                          maxLength={8000}
                          value={item.prompt}
                          aria-label={gt`Prompt for agent`}
                          placeholder={gt`Prompt for the agent...`}
                          onChange={(event) =>
                            updateListItem(item.id, { prompt: event.currentTarget.value })
                          }
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                            <Checkbox
                              checked={item.sendImmediately}
                              onCheckedChange={(checked) =>
                                updateListItem(item.id, { sendImmediately: Boolean(checked) })
                              }
                            />
                            <T>Send immediately</T>
                          </label>
                          <Button
                            type="button"
                            size="xs"
                            variant={isDefault ? "secondary" : "ghost-muted"}
                            onClick={() => setSelectedItemId(item.id)}
                          >
                            {isDefault ? <T>Default option</T> : <T>Set as default</T>}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </form>
      </DialogPanel>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          <T>Cancel</T>
        </Button>
        <Button type="submit" form={formId} disabled={!canSave}>
          {isEditing ? <T>Save changes</T> : <T>Add button</T>}
        </Button>
      </DialogFooter>
    </>
  );
}

export function MaxPowerCustomActionsSection() {
  const gt = useGT();
  const setting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const { writable } = useSettingsControlLock({ devicePreference: true });

  const [editorState, setEditorState] = useState<{
    readonly open: boolean;
    readonly action: MaxPowerCustomAction | null;
  }>({ open: false, action: null });

  const actions = settings.maxPowerCustomActions;
  const isCustomized = !areMaxPowerCustomActionsEqual(
    actions,
    DEFAULT_UNIFIED_SETTINGS.maxPowerCustomActions,
  );

  const handleSaveAction = (saved: MaxPowerCustomAction) => {
    const exists = actions.some((candidate) => candidate.id === saved.id);
    const next = exists
      ? actions.map((candidate) => (candidate.id === saved.id ? saved : candidate))
      : [...actions, saved];
    updateSettings({ maxPowerCustomActions: next });
  };

  const handleDeleteAction = (id: string) => {
    updateSettings({
      maxPowerCustomActions: actions.filter((candidate) => candidate.id !== id),
    });
  };

  const handleMoveAction = (index: number, delta: -1 | 1) => {
    updateSettings({
      maxPowerCustomActions: moveArrayItem(actions, index, index + delta),
    });
  };

  return (
    <>
      <SettingsRow
        devicePreference
        {...setting("max-power-custom-actions")}
        description={gt`Add, edit, and reorder single buttons or dropdown lists for the custom actions panel.`}
        resetAction={
          isCustomized ? (
            <SettingResetButton
              ariaLabel={gt`Reset custom action buttons to default`}
              onClick={() =>
                updateSettings({
                  maxPowerCustomActions: DEFAULT_UNIFIED_SETTINGS.maxPowerCustomActions,
                })
              }
            />
          ) : null
        }
        control={
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!writable || actions.length >= MAX_POWER_CUSTOM_ACTIONS_LIMIT}
            onClick={() => setEditorState({ open: true, action: null })}
          >
            <PlusIcon aria-hidden />
            <T>Add button</T>
          </Button>
        }
      >
        <div className="pt-2 pb-2">
          {actions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/70 px-4 py-5 text-center text-xs text-muted-foreground">
              <T>No custom buttons configured. Add a button to show the panel on threads.</T>
            </div>
          ) : (
            <div className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60 bg-background/40">
              {actions.map((action, index) => {
                const selectedItem =
                  action.kind === "list" ? resolveSelectedListItem(action) : null;
                const displayIcon = selectedItem?.icon ?? action.icon;
                const displaySubtitle =
                  action.kind === "single"
                    ? action.prompt
                    : action.items.map((item) => item.label).join(", ");

                return (
                  <div
                    key={action.id}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-2.5",
                      !writable && "pointer-events-none opacity-60",
                    )}
                  >
                    <div className="flex flex-col">
                      <Button
                        type="button"
                        size="icon-tiny"
                        variant="ghost-muted"
                        disabled={!writable || index === 0}
                        aria-label={gt`Move ${{ name: action.label }} up`}
                        onClick={() => handleMoveAction(index, -1)}
                      >
                        <ChevronUpIcon aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        size="icon-tiny"
                        variant="ghost-muted"
                        disabled={!writable || index === actions.length - 1}
                        aria-label={gt`Move ${{ name: action.label }} down`}
                        onClick={() => handleMoveAction(index, 1)}
                      >
                        <ChevronDownIcon aria-hidden />
                      </Button>
                    </div>

                    <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-muted/40 text-foreground">
                      <CustomActionIcon icon={displayIcon} className="size-3.5" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {action.label}
                        </span>
                        {action.kind === "single" ? (
                          <>
                            <Badge variant="secondary" size="sm">
                              <T>Single</T>
                            </Badge>
                            {action.sendImmediately ? (
                              <Badge variant="outline" size="sm">
                                <SendIcon aria-hidden />
                                <T>Auto-send</T>
                              </Badge>
                            ) : (
                              <Badge variant="outline" size="sm">
                                <T>Insert</T>
                              </Badge>
                            )}
                          </>
                        ) : (
                          <Badge variant="secondary" size="sm">
                            <T>
                              List ·{" "}
                              <Plural
                                n={action.items.length}
                                one={
                                  <>
                                    <Var>{action.items.length}</Var> option
                                  </>
                                }
                              >
                                <Var>{action.items.length}</Var> options
                              </Plural>
                            </T>
                          </Badge>
                        )}
                      </div>
                      {displaySubtitle ? (
                        <p className="truncate text-xs text-muted-foreground">{displaySubtitle}</p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost-muted"
                        disabled={!writable}
                        aria-label={gt`Edit ${{ name: action.label }}`}
                        onClick={() => setEditorState({ open: true, action })}
                      >
                        <PencilIcon aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost-destructive"
                        disabled={!writable}
                        aria-label={gt`Delete ${{ name: action.label }}`}
                        onClick={() => handleDeleteAction(action.id)}
                      >
                        <Trash2Icon aria-hidden />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SettingsRow>

      <CustomActionEditorDialog
        initialAction={editorState.action}
        open={editorState.open}
        onOpenChange={(open) => setEditorState((current) => ({ ...current, open }))}
        onSave={handleSaveAction}
      />
    </>
  );
}
