import {
  closestCenter,
  DndContext,
  DragOverlay,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToFirstScrollableAncestor, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { msg, useGT, useMessages } from "gt-react";
import {
  ArchiveIcon,
  ChevronDownIcon,
  GitCommitIcon,
  GripVerticalIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  ZapIcon,
} from "lucide-react";
import { memo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { MaxPowerCommitAction } from "@t3tools/contracts";
import { cn } from "../../lib/utils";
import { updateClientSettings, useClientSettings } from "../../hooks/useSettings";
import { Menu, MenuItem, MenuItemLabel, MenuPopup, MenuTrigger } from "../ui/menu";
import { usePortalContainer } from "../ui/portal-container";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import {
  THREAD_DETAILS_PANEL_CHEVRON_CLASS,
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
  THREAD_DETAILS_PANEL_LOCKED_ROW_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS,
  THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS,
} from "./threadDetailsPanelStyles";

export const COMMIT_AGENT_ACTIONS = [
  {
    id: "commit-organize",
    label: msg("Коммит и разобрать"),
    prompt: msg("Закоммить и разбери тред"),
    icon: GitCommitIcon,
  },
  {
    id: "commit-archive",
    label: msg("Коммит и архив"),
    prompt: msg("Закоммить и архивируй тред"),
    icon: ArchiveIcon,
  },
  {
    id: "commit-delete",
    label: msg("Коммит и удалить"),
    prompt: msg("Закоммить и удали тред"),
    icon: Trash2Icon,
  },
] as const;

type CommitAgentAction = (typeof COMMIT_AGENT_ACTIONS)[number];
type CommitAgentActionId = MaxPowerCommitAction;

const COMMIT_ACTION_BY_ID = new Map<CommitAgentActionId, CommitAgentAction>(
  COMMIT_AGENT_ACTIONS.map((action) => [action.id, action]),
);

const CUSTOM_ACTIONS = [
  { id: "action-1", label: msg("Коммит и разобрать"), icon: GitCommitIcon },
  { id: "action-2", label: msg("Кнопка 2"), icon: ZapIcon },
  { id: "action-3", label: msg("Кнопка 3"), icon: SlidersHorizontalIcon },
] as const;

type CustomAction = (typeof CUSTOM_ACTIONS)[number];
type CustomActionId = CustomAction["id"];

const CUSTOM_ACTIONS_ORDER_STORAGE_KEY = "t3code.customActionsOrder.v1";
const DEFAULT_ACTION_ORDER: CustomActionId[] = CUSTOM_ACTIONS.map((action) => action.id);
const ACTION_BY_ID = new Map<CustomActionId, CustomAction>(
  CUSTOM_ACTIONS.map((action) => [action.id, action]),
);

function loadActionOrder(): CustomActionId[] {
  try {
    const raw = globalThis.localStorage?.getItem(CUSTOM_ACTIONS_ORDER_STORAGE_KEY);
    if (!raw) return DEFAULT_ACTION_ORDER;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_ACTION_ORDER;
    const valid = parsed.filter(
      (id): id is CustomActionId =>
        typeof id === "string" && ACTION_BY_ID.has(id as CustomActionId),
    );
    const missing = DEFAULT_ACTION_ORDER.filter((id) => !valid.includes(id));
    return [...valid, ...missing];
  } catch {
    return DEFAULT_ACTION_ORDER;
  }
}

function saveActionOrder(order: readonly CustomActionId[]) {
  try {
    globalThis.localStorage?.setItem(CUSTOM_ACTIONS_ORDER_STORAGE_KEY, JSON.stringify(order));
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

const ActionGrip = memo(function ActionGrip(props: {
  readonly id: CustomActionId;
  readonly label: string;
}) {
  const gt = useGT();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    isDragging,
    isOver,
    index,
    activeIndex,
  } = useSortable({ id: props.id });

  return (
    <>
      {isOver && !isDragging ? (
        <div
          data-thread-details-drop-line
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-2 z-10 h-0.5 rounded-full bg-primary",
            activeIndex < index ? "-bottom-px" : "-top-px",
          )}
        />
      ) : null}
      <button
        type="button"
        ref={(node) => {
          setActivatorNodeRef(node);
          setNodeRef(node?.parentElement ?? null);
        }}
        data-dragging={isDragging || undefined}
        style={{ position: "absolute" }}
        {...attributes}
        {...listeners}
        aria-label={gt`Move ${{ name: props.label }}`}
        className={cn(
          "z-10 -start-2 top-0 flex h-8 w-2.5 cursor-grab touch-none items-center justify-center rounded-sm text-muted-foreground/70 opacity-0 outline-none hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring group-hover/block:opacity-100 active:cursor-grabbing pointer-coarse:hidden",
          isDragging && "opacity-100",
        )}
      >
        <GripVerticalIcon className="size-3" aria-hidden />
      </button>
    </>
  );
});

export function ThreadCustomActionsCard(props: {
  readonly isServerThread: boolean;
  readonly onSendAgentPrompt?: ((text: string) => Promise<void>) | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const portalContainer = usePortalContainer();
  const splitAnchorRef = useRef<HTMLDivElement | null>(null);
  const [order, setOrder] = useState<CustomActionId[]>(loadActionOrder);
  const selectedCommitActionId = useClientSettings(
    (settings) => settings.maxPowerDefaultCommitAction,
  );
  const [isSending, setIsSending] = useState(false);
  const [draggedId, setDraggedId] = useState<CustomActionId | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const selectedCommitAction =
    COMMIT_ACTION_BY_ID.get(selectedCommitActionId) ?? COMMIT_AGENT_ACTIONS[0];
  const canSendPrompt = props.isServerThread && props.onSendAgentPrompt !== undefined;

  const sendCommitAction = async (option: CommitAgentAction) => {
    if (!props.onSendAgentPrompt || isSending) return;
    setIsSending(true);
    await props.onSendAgentPrompt(m(option.prompt));
    setIsSending(false);
  };

  const labelForRow = (id: CustomActionId): string => {
    if (id === "action-1") return m(selectedCommitAction.label);
    const action = ACTION_BY_ID.get(id);
    return action ? m(action.label) : id;
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggedId(null);
    if (event.over === null || event.active.id === event.over.id) return;
    setOrder((current) => {
      const oldIndex = current.indexOf(event.active.id as CustomActionId);
      const newIndex = current.indexOf(event.over!.id as CustomActionId);
      if (oldIndex === -1 || newIndex === -1) return current;
      const next = arrayMove(current, oldIndex, newIndex);
      saveActionOrder(next);
      return next;
    });
  };

  const SelectedCommitIcon = selectedCommitAction.icon;

  return (
    <div
      className="dropdown-glass isolate contain-paint shrink-0 overflow-hidden rounded-2xl"
      data-thread-custom-actions-card
    >
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToFirstScrollableAncestor]}
        onDragStart={(event) => {
          setDraggedId(event.active.id as CustomActionId);
        }}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggedId(null)}
      >
        <SortableContext items={order} strategy={() => null}>
          <ThreadDetailsSection
            headingId="thread-custom-actions-heading"
            title={gt`Пользовательские действия`}
            showHeading={false}
            separated={false}
          >
            <div className="flex flex-col">
              {order.map((id) => {
                const action = ACTION_BY_ID.get(id);
                if (!action) return null;
                const rowLabel = labelForRow(id);

                if (id === "action-1") {
                  return (
                    <div
                      key={id}
                      data-thread-details-block-id={id}
                      className="group/block relative has-[>button[data-dragging]]:opacity-40"
                    >
                      <ActionGrip id={id} label={rowLabel} />
                      <div
                        ref={splitAnchorRef}
                        className={cn("shrink-0", THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS)}
                      >
                        <SharedTooltipTrigger
                          render={
                            <ThreadDetailsControl
                              data-toolbar-control=""
                              variant="ghost"
                              size="xs"
                              part="primary"
                              panel
                              disabled={!canSendPrompt || isSending}
                              onClick={() => void sendCommitAction(selectedCommitAction)}
                            />
                          }
                          label={rowLabel}
                        >
                          <SelectedCommitIcon
                            className={THREAD_DETAILS_PANEL_ICON_CLASS}
                            aria-hidden
                          />
                          <span className={cn("truncate", THREAD_DETAILS_PANEL_LABEL_CLASS)}>
                            {rowLabel}
                          </span>
                        </SharedTooltipTrigger>
                        <span
                          aria-hidden="true"
                          className={THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS}
                        />
                        <Menu>
                          <SharedTooltipTrigger
                            render={
                              <MenuTrigger
                                render={
                                  <ThreadDetailsControl
                                    aria-label={gt`Варианты коммита`}
                                    data-toolbar-control=""
                                    size="sm"
                                    variant="ghost"
                                    part="secondary"
                                    panel
                                  />
                                }
                                disabled={!canSendPrompt || isSending}
                              />
                            }
                            label={gt`Варианты коммита`}
                          >
                            <ChevronDownIcon
                              aria-hidden="true"
                              className={THREAD_DETAILS_PANEL_CHEVRON_CLASS}
                            />
                          </SharedTooltipTrigger>
                          <MenuPopup
                            align="end"
                            anchor={splitAnchorRef}
                            className="w-(--anchor-width)"
                          >
                            {COMMIT_AGENT_ACTIONS.map((option) => {
                              const OptionIcon = option.icon;
                              return (
                                <MenuItem
                                  key={option.id}
                                  disabled={!canSendPrompt || isSending}
                                  onClick={() => {
                                    void updateClientSettings({
                                      maxPowerDefaultCommitAction: option.id,
                                    });
                                    void sendCommitAction(option);
                                  }}
                                >
                                  <OptionIcon />
                                  <MenuItemLabel>{m(option.label)}</MenuItemLabel>
                                </MenuItem>
                              );
                            })}
                          </MenuPopup>
                        </Menu>
                      </div>
                    </div>
                  );
                }

                const Icon = action.icon;
                return (
                  <div
                    key={id}
                    data-thread-details-block-id={id}
                    className="group/block relative has-[>button[data-dragging]]:opacity-40"
                  >
                    <ActionGrip id={id} label={rowLabel} />
                    <ThreadDetailsControl onClick={() => undefined}>
                      <Icon className={THREAD_DETAILS_PANEL_ICON_CLASS} aria-hidden />
                      <span className={THREAD_DETAILS_PANEL_LABEL_CLASS}>{rowLabel}</span>
                    </ThreadDetailsControl>
                  </div>
                );
              })}
            </div>
          </ThreadDetailsSection>
        </SortableContext>
        {createPortal(
          <DragOverlay dropAnimation={null} zIndex={100} modifiers={[restrictToVerticalAxis]}>
            {draggedId ? (
              <div
                className={cn(
                  THREAD_DETAILS_PANEL_LOCKED_ROW_CLASS,
                  "flex w-fit items-center border-border/65 bg-popover shadow-md",
                )}
              >
                <GripVerticalIcon className="size-3 text-muted-foreground" aria-hidden />
                {labelForRow(draggedId)}
              </div>
            ) : null}
          </DragOverlay>,
          portalContainer ?? document.body,
        )}
      </DndContext>
    </div>
  );
}
