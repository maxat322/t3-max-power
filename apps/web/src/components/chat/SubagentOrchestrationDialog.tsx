import {
  DEFAULT_MAX_POWER_SUBAGENT_ROLES,
  MAX_POWER_SUBAGENT_ROLES_LIMIT,
  type EnvironmentId,
  type MaxPowerSubagentRole,
  type MaxPowerSubagentRoleIcon,
  type MaxPowerSubagentScope,
  type ModelSelection,
  type ProviderInstanceId,
  type ResolvedKeybindingsConfig,
} from "@t3tools/contracts";
import type { EffortDisplay } from "@t3tools/contracts/settings";
import { createModelSelection, pickModelSelection } from "@t3tools/shared/model";
import { T, useGT, useMessages } from "gt-react";
import {
  BadgeCheckIcon,
  BotIcon,
  ChevronDownIcon,
  EyeIcon,
  FlaskConicalIcon,
  GaugeIcon,
  ImageIcon,
  PaletteIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  ServerIcon,
  ShieldIcon,
  Trash2Icon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { updateClientSettings, useClientSettings } from "../../hooks/useSettings";
import { cn, randomUUID } from "../../lib/utils";
import type { AppModelOption } from "../../modelSelection";
import type { ProviderInstanceEntry } from "../../providerInstances";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { ComposerEffortColumn, describeComposerEffort } from "./ComposerModelEffort";
import { ProviderModelPicker } from "./ProviderModelPicker";
import {
  armSubagentRulesForNextMessage,
  buildSubagentRulesPrompt,
  enabledSubagentRoles,
  useSubagentRulesStore,
} from "./subagentOrchestration";
import type { TraitsSelectionInput } from "./TraitsPicker";

const ROLE_ICONS: Record<MaxPowerSubagentRoleIcon, ReactNode> = {
  search: <SearchIcon />,
  server: <ServerIcon />,
  "flask-conical": <FlaskConicalIcon />,
  palette: <PaletteIcon />,
  image: <ImageIcon />,
  "badge-check": <BadgeCheckIcon />,
  gauge: <GaugeIcon />,
  shield: <ShieldIcon />,
  bot: <BotIcon />,
};

const PRESET_ROLE_IDS = new Set(DEFAULT_MAX_POWER_SUBAGENT_ROLES.map((role) => role.id));

interface SubagentPickerContext {
  readonly environmentId: EnvironmentId;
  readonly instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<AppModelOption>>;
  readonly keybindings: ResolvedKeybindingsConfig;
  readonly effortDisplay: EffortDisplay;
  readonly fallbackSelection: ModelSelection;
  readonly getModelDisabledReason: (instanceId: ProviderInstanceId, model: string) => string | null;
}

/** The composer's bot button: opens the subagent roles and shows how many are active. */
export function SubagentOrchestrationButton(props: SubagentPickerContext) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const roles = useClientSettings((settings) => settings.maxPowerSubagentRoles);
  const scope = useClientSettings((settings) => settings.maxPowerSubagentScope);
  const armed = useSubagentRulesStore((state) => state.armedForNextMessage);
  const activeCount = scope === "thread" || armed ? enabledSubagentRoles(roles).length : 0;
  return (
    <>
      <SharedTooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="relative"
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => setOpen(true)}
            aria-label={gt`Subagent orchestration`}
          />
        }
        label={
          <>
            <T>Subagent orchestration</T>
          </>
        }
      >
        <BotIcon />
        {activeCount > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 flex min-w-3.5 items-center justify-center rounded-full bg-primary px-0.5 font-medium text-4xs text-primary-foreground leading-3.5 tabular-nums">
            {activeCount}
          </span>
        ) : null}
      </SharedTooltipTrigger>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="max-w-2xl">
          {/* Mounts per open, so the draft starts from the saved roles. */}
          {open ? (
            <SubagentOrchestrationBody
              {...props}
              roles={roles}
              scope={scope}
              onClose={() => setOpen(false)}
            />
          ) : null}
        </DialogPopup>
      </Dialog>
    </>
  );
}

function SubagentOrchestrationBody(
  props: SubagentPickerContext & {
    readonly roles: ReadonlyArray<MaxPowerSubagentRole>;
    readonly scope: MaxPowerSubagentScope;
    readonly onClose: () => void;
  },
) {
  const gt = useGT();
  const [roles, setRoles] = useState(props.roles);
  const [scope, setScope] = useState(props.scope);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const enabledCount = enabledSubagentRoles(roles).length;
  const preview = buildSubagentRulesPrompt({
    roles,
    fallbackSelection: props.fallbackSelection,
    entries: props.instanceEntries,
    scope,
  });

  const updateRole = (id: string, patch: Partial<MaxPowerSubagentRole>) =>
    setRoles((current) => current.map((role) => (role.id === id ? { ...role, ...patch } : role)));
  const addRole = () => {
    const id = `custom-${randomUUID().slice(0, 8)}`;
    setRoles((current) => [
      ...current,
      {
        id,
        name: "",
        icon: "bot",
        enabled: true,
        modelSelection: props.fallbackSelection,
        access: "write",
        when: "",
      },
    ]);
    setExpandedId(id);
  };
  const apply = () => {
    const fallbackName = gt`Custom role`;
    const next = roles.map((role) => ({
      ...role,
      name: role.name.trim() || fallbackName,
      when: role.when.trim(),
    }));
    void updateClientSettings({ maxPowerSubagentRoles: next, maxPowerSubagentScope: scope });
    armSubagentRulesForNextMessage(scope === "message" && enabledSubagentRoles(next).length > 0);
    props.onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <T>Subagent orchestration</T>
        </DialogTitle>
      </DialogHeader>
      <DialogPanel>
        <div className="flex flex-col gap-1">
          {roles.map((role) => (
            <SubagentRoleRow
              key={role.id}
              {...props}
              role={role}
              custom={!PRESET_ROLE_IDS.has(role.id)}
              expanded={expandedId === role.id}
              onToggleExpanded={() =>
                setExpandedId((current) => (current === role.id ? null : role.id))
              }
              onChange={(patch) => updateRole(role.id, patch)}
              onRemove={() => setRoles((current) => current.filter(({ id }) => id !== role.id))}
            />
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start"
            disabled={roles.length >= MAX_POWER_SUBAGENT_ROLES_LIMIT}
            onClick={addRole}
          >
            <PlusIcon />
            <T>Add role</T>
          </Button>
          <div className="mt-2 rounded-lg border border-border/70">
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-muted-foreground text-sm hover:text-foreground"
              aria-expanded={previewOpen}
              onClick={() => setPreviewOpen((current) => !current)}
            >
              <ChevronDownIcon
                className={cn("size-4 transition-transform", !previewOpen && "-rotate-90")}
              />
              <T>What the agent receives</T>
              <span className="ms-auto text-xs tabular-nums">
                {enabledCount === 0 ? <T>Nothing is sent</T> : enabledCount}
              </span>
            </button>
            {previewOpen ? (
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap border-border/70 border-t px-3 py-2 font-mono text-muted-foreground text-xs">
                {preview ?? gt`No role is on, so messages go out without orchestration rules.`}
              </pre>
            ) : null}
          </div>
        </div>
      </DialogPanel>
      <DialogFooter className="items-center sm:justify-between">
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <T context="label before the scope choice: apply the rules to the whole thread or to the next message">
            Apply
          </T>
          <ToggleGroup
            aria-label={gt`Where the rules apply`}
            variant="segmented"
            value={[scope]}
            onValueChange={(next) => {
              const value = next[0];
              if (value === "thread" || value === "message") setScope(value);
            }}
          >
            <Toggle value="thread">
              <T>to the whole thread</T>
            </Toggle>
            <Toggle value="message">
              <T>to the next message</T>
            </Toggle>
          </ToggleGroup>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setRoles(DEFAULT_MAX_POWER_SUBAGENT_ROLES);
              setScope("thread");
            }}
          >
            <T>Reset</T>
          </Button>
          <Button type="button" variant="outline" onClick={props.onClose}>
            <T>Cancel</T>
          </Button>
          <Button type="button" onClick={apply}>
            <T context="button that saves the subagent roles">Apply</T>
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

function SubagentRoleRow(
  props: SubagentPickerContext & {
    readonly role: MaxPowerSubagentRole;
    readonly custom: boolean;
    readonly expanded: boolean;
    readonly onToggleExpanded: () => void;
    readonly onChange: (patch: Partial<MaxPowerSubagentRole>) => void;
    readonly onRemove: () => void;
  },
) {
  const gt = useGT();
  const { role } = props;
  return (
    <div
      className={cn(
        "rounded-lg border border-transparent px-2 py-1.5",
        props.expanded && "border-border/70 bg-muted/30",
      )}
    >
      <div className="flex items-center gap-2">
        <Switch
          size="sm"
          checked={role.enabled}
          onCheckedChange={(enabled) => props.onChange({ enabled })}
          aria-label={role.name || gt`Custom role`}
        />
        <span
          className={cn(
            "flex shrink-0 text-muted-foreground [&_svg]:size-4",
            role.enabled && "text-foreground",
          )}
        >
          {ROLE_ICONS[role.icon]}
        </span>
        {props.custom ? (
          <Input
            size="sm"
            className="min-w-0 flex-1"
            value={role.name}
            maxLength={80}
            placeholder={gt`Role name`}
            onChange={(event) => props.onChange({ name: event.target.value })}
          />
        ) : (
          <span
            className={cn(
              "min-w-0 flex-1 text-sm leading-tight",
              !role.enabled && "text-muted-foreground",
            )}
          >
            {role.name}
          </span>
        )}
        <SubagentModelPicker
          {...props}
          selection={role.modelSelection ?? props.fallbackSelection}
          onSelectionChange={(modelSelection) => props.onChange({ modelSelection })}
        />
        <ToggleGroup
          aria-label={gt`File access`}
          variant="segmented"
          value={[role.access]}
          onValueChange={(next) => {
            const value = next[0];
            if (value === "read" || value === "write") props.onChange({ access: value });
          }}
        >
          <SharedTooltipTrigger
            render={<Toggle value="read" aria-label={gt`Read only`} />}
            label={gt`Read only`}
          >
            <EyeIcon />
          </SharedTooltipTrigger>
          <SharedTooltipTrigger
            render={<Toggle value="write" aria-label={gt`Can edit files`} />}
            label={gt`Can edit files`}
          >
            <PencilIcon />
          </SharedTooltipTrigger>
        </ToggleGroup>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={gt`When to call`}
          aria-expanded={props.expanded}
          onClick={props.onToggleExpanded}
        >
          <ChevronDownIcon className={cn("transition-transform", props.expanded && "rotate-180")} />
        </Button>
      </div>
      {props.expanded ? (
        <div className="mt-2 flex flex-col gap-2 ps-15">
          <Textarea
            value={role.when}
            maxLength={2000}
            rows={2}
            placeholder={gt`When to call this role`}
            aria-label={gt`When to call`}
            onChange={(event) => props.onChange({ when: event.target.value })}
          />
          {props.custom ? (
            <Button
              type="button"
              variant="ghost-destructive"
              size="xs"
              className="self-start"
              onClick={props.onRemove}
            >
              <Trash2Icon />
              <T>Delete role</T>
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function SubagentModelPicker(
  props: SubagentPickerContext & {
    readonly selection: ModelSelection;
    readonly onSelectionChange: (selection: ModelSelection) => void;
  },
) {
  const messages = useMessages();
  const { selection } = props;
  const entry = props.instanceEntries.find(
    (candidate) => candidate.instanceId === selection.instanceId,
  );
  const traits: TraitsSelectionInput | null = entry
    ? {
        provider: entry.driverKind,
        instanceId: entry.instanceId,
        models: entry.models,
        model: selection.model,
        modelOptions: selection.options ?? null,
        // A subagent gets its effort through delegate_task, never through prompt text.
        allowPromptInjectedEffort: false,
        onModelOptionsChange: (options) =>
          props.onSelectionChange(
            createModelSelection(selection.instanceId, selection.model, options ?? null),
          ),
      }
    : null;
  const effort = describeComposerEffort(traits, props.effortDisplay, "sm", messages);
  return (
    <ProviderModelPicker
      environmentId={props.environmentId}
      activeInstanceId={selection.instanceId}
      model={selection.model}
      lockedProvider={null}
      instanceEntries={props.instanceEntries}
      keybindings={props.keybindings}
      modelOptionsByInstance={props.modelOptionsByInstance}
      size="sm"
      popupAlign="end"
      triggerClassName="max-w-56 shrink-0 data-popup-open:bg-accent data-popup-open:text-foreground"
      triggerSuffix={effort.suffix}
      triggerDetail={effort.detail}
      effortColumn={<ComposerEffortColumn traits={traits} />}
      getModelDisabledReason={props.getModelDisabledReason}
      onInstanceModelChange={(instanceId, model) =>
        props.onSelectionChange(pickModelSelection(selection, instanceId, model))
      }
    />
  );
}
