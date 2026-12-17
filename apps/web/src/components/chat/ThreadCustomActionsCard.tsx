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
import type { MaxPowerCustomListAction } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { ChevronDownIcon, GripVerticalIcon } from "lucide-react";
import { memo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { updateClientSettings, useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { Menu, MenuItem, MenuItemLabel, MenuPopup, MenuTrigger } from "../ui/menu";
import { usePortalContainer } from "../ui/portal-container";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { CustomActionIcon } from "./CustomActionIcon";
import { resolveSelectedListItem } from "./customActions.logic";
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

const ActionGrip = memo(function ActionGrip(props: {
  readonly id: string;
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

function CustomListActionRow(props: {
  readonly action: MaxPowerCustomListAction;
  readonly disabled: boolean;
  readonly onSelectItem: (actionId: string, itemId: string) => void;
  readonly onRunPrompt: (prompt: string, sendImmediately: boolean) => void;
}) {
  const splitAnchorRef = useRef<HTMLDivElement | null>(null);
  const selectedItem = resolveSelectedListItem(props.action);
  const primaryLabel = selectedItem?.label ?? props.action.label;
  const primaryIcon = selectedItem?.icon ?? props.action.icon;
  const primaryDisabled =
    props.disabled || selectedItem === null || selectedItem.prompt.trim().length === 0;
  const menuDisabled = props.disabled || props.action.items.length === 0;

  return (
    <div
      data-thread-details-block-id={props.action.id}
      className="group/block relative has-[>button[data-dragging]]:opacity-40"
    >
      <ActionGrip id={props.action.id} label={primaryLabel} />
      <div ref={splitAnchorRef} className={cn("shrink-0", THREAD_DETAILS_PANEL_SPLIT_GROUP_CLASS)}>
        <SharedTooltipTrigger
          render={
            <ThreadDetailsControl
              data-toolbar-control=""
              variant="ghost"
              size="xs"
              part="primary"
              panel
              disabled={primaryDisabled}
              onClick={() => {
                if (!selectedItem) return;
                props.onRunPrompt(selectedItem.prompt, selectedItem.sendImmediately);
              }}
            />
          }
          label={primaryLabel}
        >
          <CustomActionIcon icon={primaryIcon} className={THREAD_DETAILS_PANEL_ICON_CLASS} />
          <span className={cn("truncate", THREAD_DETAILS_PANEL_LABEL_CLASS)}>{primaryLabel}</span>
        </SharedTooltipTrigger>
        <span aria-hidden="true" className={THREAD_DETAILS_PANEL_SPLIT_SEPARATOR_CLASS} />
        <Menu>
          <SharedTooltipTrigger
            render={
              <MenuTrigger
                render={
                  <ThreadDetailsControl
                    aria-label={props.action.label}
                    data-toolbar-control=""
                    size="sm"
                    variant="ghost"
                    part="secondary"
                    panel
                  />
                }
                disabled={menuDisabled}
              />
            }
            label={props.action.label}
          >
            <ChevronDownIcon aria-hidden="true" className={THREAD_DETAILS_PANEL_CHEVRON_CLASS} />
          </SharedTooltipTrigger>
          <MenuPopup align="end" anchor={splitAnchorRef} className="w-(--anchor-width)">
            {props.action.items.map((option) => (
              <MenuItem
                key={option.id}
                disabled={props.disabled || option.prompt.trim().length === 0}
                onClick={() => {
                  props.onSelectItem(props.action.id, option.id);
                  props.onRunPrompt(option.prompt, option.sendImmediately);
                }}
              >
                <CustomActionIcon icon={option.icon} className="size-3.5" />
                <MenuItemLabel>{option.label}</MenuItemLabel>
              </MenuItem>
            ))}
          </MenuPopup>
        </Menu>
      </div>
    </div>
  );
}

export function ThreadCustomActionsCard(props: {
  readonly onSendAgentPrompt?:
    | ((text: string, options?: { readonly sendImmediately?: boolean }) => Promise<void>)
    | undefined;
}) {
  const gt = useGT();
  const portalContainer = usePortalContainer();
  const actions = useClientSettings((settings) => settings.maxPowerCustomActions);
  const [isSending, setIsSending] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (actions.length === 0) {
    return null;
  }

  const canRun = props.onSendAgentPrompt !== undefined;

  const runPrompt = async (prompt: string, sendImmediately: boolean) => {
    if (!props.onSendAgentPrompt || isSending || prompt.trim().length === 0) return;
    if (!sendImmediately) {
      await props.onSendAgentPrompt(prompt, { sendImmediately: false });
      return;
    }
    setIsSending(true);
    await props.onSendAgentPrompt(prompt, { sendImmediately: true });
    setIsSending(false);
  };

  const selectListItem = (actionId: string, itemId: string) => {
    const next = actions.map((action) =>
      action.kind === "list" && action.id === actionId
        ? { ...action, selectedItemId: itemId }
        : action,
    );
    void updateClientSettings({ maxPowerCustomActions: next });
  };

  const labelForRow = (id: string): string => {
    const action = actions.find((candidate) => candidate.id === id);
    if (!action) return id;
    if (action.kind === "list") {
      return resolveSelectedListItem(action)?.label ?? action.label;
    }
    return action.label;
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggedId(null);
    if (event.over === null || event.active.id === event.over.id) return;
    const oldIndex = actions.findIndex((action) => action.id === event.active.id);
    const newIndex = actions.findIndex((action) => action.id === event.over!.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const next = arrayMove([...actions], oldIndex, newIndex);
    void updateClientSettings({ maxPowerCustomActions: next });
  };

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
          setDraggedId(String(event.active.id));
        }}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggedId(null)}
      >
        <SortableContext items={actions.map((action) => action.id)} strategy={() => null}>
          <ThreadDetailsSection
            headingId="thread-custom-actions-heading"
            title={gt`Custom actions`}
            showHeading={false}
            separated={false}
          >
            <div className="flex flex-col">
              {actions.map((action) => {
                if (action.kind === "list") {
                  return (
                    <CustomListActionRow
                      key={action.id}
                      action={action}
                      disabled={!canRun || isSending}
                      onSelectItem={selectListItem}
                      onRunPrompt={(prompt, sendImmediately) =>
                        void runPrompt(prompt, sendImmediately)
                      }
                    />
                  );
                }

                const disabled = !canRun || isSending || action.prompt.trim().length === 0;
                return (
                  <div
                    key={action.id}
                    data-thread-details-block-id={action.id}
                    className="group/block relative has-[>button[data-dragging]]:opacity-40"
                  >
                    <ActionGrip id={action.id} label={action.label} />
                    <SharedTooltipTrigger
                      render={
                        <ThreadDetailsControl
                          data-toolbar-control=""
                          variant="ghost"
                          size="xs"
                          part="row"
                          panel
                          disabled={disabled}
                          onClick={() => void runPrompt(action.prompt, action.sendImmediately)}
                        />
                      }
                      label={action.label}
                    >
                      <CustomActionIcon
                        icon={action.icon}
                        className={THREAD_DETAILS_PANEL_ICON_CLASS}
                      />
                      <span className={cn("truncate", THREAD_DETAILS_PANEL_LABEL_CLASS)}>
                        {action.label}
                      </span>
                    </SharedTooltipTrigger>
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
