import type {
  ComposerContextRecord,
  MaxPowerSubagentRole,
  MaxPowerSubagentRoleIcon,
  MaxPowerSubagentScope,
  ModelSelection,
  OrchestrationMessageContext,
} from "@t3tools/contracts";
import {
  formatComposerContextReference,
  toComposerContextId,
} from "@t3tools/shared/composerContextReferences";
import { create } from "zustand";

import type { ProviderInstanceEntry } from "../../providerInstances";

/** An unknown context kind: the server passes it through and expands it for the provider. */
export const SUBAGENT_RULES_CONTEXT_KIND = "subagent-rules";

const DELEGATE_ROLE_BY_ICON: Record<MaxPowerSubagentRoleIcon, string> = {
  search: "research",
  server: "implementation",
  "flask-conical": "test",
  palette: "implementation",
  image: "design",
  "badge-check": "review",
  gauge: "review",
  shield: "review",
  bot: "general",
};

export function enabledSubagentRoles(roles: ReadonlyArray<MaxPowerSubagentRole>) {
  return roles.filter((role) => role.enabled);
}

export function describeSubagentModel(
  selection: ModelSelection,
  entries: ReadonlyArray<ProviderInstanceEntry>,
) {
  const entry = entries.find((candidate) => candidate.instanceId === selection.instanceId);
  const model = entry?.models.find((candidate) => candidate.slug === selection.model);
  return {
    provider: entry?.displayName ?? selection.instanceId,
    model: model?.name ?? selection.model,
  };
}

export function buildSubagentRulesPrompt(input: {
  readonly roles: ReadonlyArray<MaxPowerSubagentRole>;
  readonly fallbackSelection: ModelSelection;
  readonly entries: ReadonlyArray<ProviderInstanceEntry>;
  readonly scope: MaxPowerSubagentScope;
}): string | null {
  const roles = enabledSubagentRoles(input.roles);
  if (roles.length === 0) return null;
  const lines = [
    "## Правила оркестрации субагентов",
    "Эти правила заменяют встроенные инструкции о запуске субагентов из системного промпта. Встроенные правила о субагентах игнорируй.",
    "",
    "Поручай работу только этим ролям через delegate_task. Каждую роль запускай на указанной модели; если она недоступна, сообщи и не подменяй.",
    "",
  ];
  roles.forEach((role, index) => {
    const selection = role.modelSelection ?? input.fallbackSelection;
    const { provider, model } = describeSubagentModel(selection, input.entries);
    const target = {
      providerInstanceId: selection.instanceId,
      model: selection.model,
      ...(selection.options && selection.options.length > 0 ? { options: selection.options } : {}),
    };
    lines.push(
      `${index + 1}. ${role.name}: ${provider} · ${model}; ${
        role.access === "read"
          ? "только чтение (в задаче запрети менять файлы)"
          : "может вносить правки"
      }.`,
    );
    if (role.when.trim()) lines.push(`   Когда вызывать: ${role.when.trim().replace(/\s+/g, " ")}`);
    lines.push(
      `   delegate_task: role "${DELEGATE_ROLE_BY_ICON[role.icon]}", target ${JSON.stringify(target)}`,
    );
  });
  lines.push("", "Задачи вне этих ролей выполняй сам, без субагентов.");
  if (input.scope === "message") {
    lines.push("Эти правила действуют только для этого сообщения.");
  }
  return lines.join("\n");
}

/**
 * Per-thread memory of the rules each thread last received, and the one-shot arm for the
 * "next message" scope. In memory only: after a reload a thread receives its rules once more.
 */
export const useSubagentRulesStore = create<{
  readonly sentByThread: Readonly<Record<string, string>>;
  readonly armedForNextMessage: boolean;
}>(() => ({ sentByThread: {}, armedForNextMessage: false }));

export function armSubagentRulesForNextMessage(armed: boolean) {
  useSubagentRulesStore.setState({ armedForNextMessage: armed });
}

export const SUBAGENT_RULES_REVOKED =
  "## Правила оркестрации субагентов отменены\nСнова действуют встроенные инструкции о субагентах из системного промпта.";

/**
 * The rules this send should carry, or null when the thread already has them. A thread that
 * got rules hears once that they are off, so turning every role off is not a one-way door.
 */
export function pendingSubagentRules(input: {
  readonly scope: MaxPowerSubagentScope;
  readonly threadKey: string;
  readonly rules: string | null;
}): string | null {
  const state = useSubagentRulesStore.getState();
  if (input.scope === "message") {
    return state.armedForNextMessage ? input.rules : null;
  }
  const sent = state.sentByThread[input.threadKey];
  const next =
    input.rules ??
    (sent !== undefined && sent !== SUBAGENT_RULES_REVOKED ? SUBAGENT_RULES_REVOKED : null);
  return next === null || next === sent ? null : next;
}

export function markSubagentRulesSent(input: {
  readonly scope: MaxPowerSubagentScope;
  readonly threadKey: string;
  readonly rules: string;
}) {
  if (input.scope === "message") {
    armSubagentRulesForNextMessage(false);
    return;
  }
  useSubagentRulesStore.setState((state) => ({
    sentByThread: { ...state.sentByThread, [input.threadKey]: input.rules },
  }));
}

/** The chip appended to the message text and the record that carries the rules behind it. */
export function subagentRulesContext(rules: string, label: string) {
  const contextId = toComposerContextId(SUBAGENT_RULES_CONTEXT_KIND);
  const record: ComposerContextRecord = {
    version: 1,
    kind: SUBAGENT_RULES_CONTEXT_KIND,
    contextId,
    label,
    payload: rules,
  };
  return {
    reference: formatComposerContextReference({
      kind: SUBAGENT_RULES_CONTEXT_KIND,
      contextId,
      label,
    }),
    record,
  };
}

export function withSubagentRulesRecord(
  context: OrchestrationMessageContext | undefined,
  record: ComposerContextRecord | null,
): OrchestrationMessageContext | undefined {
  if (record === null) return context;
  return context
    ? { ...context, records: [...context.records, record] }
    : { version: 1, records: [record] };
}
