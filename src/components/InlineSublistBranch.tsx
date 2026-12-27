"use client";

import React, { useMemo, useState } from "react";
import { Plus, CheckCircle2, ChevronDown, Check } from "lucide-react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { GotoTarget, ListItem } from "@/types";
import { ListItemRow } from "./ListItemTree";
import { SortableListItemRow } from "./SortableListItemRow";

export interface InlineSublistBranchProps {
  parentItem: ListItem;
  allListItems: ListItem[];
  subtaskStatsMap: Map<string, { total: number; completed: number; directTotal: number }>;
  isSelectionMode: boolean;
  selectedItemIds: Set<string>;
  expandedInlineIds: Set<string>;
  expandedInlineCompletedIds: Set<string>;
  onToggleInlineExpand: (itemId: string) => void;
  onToggleInlineCompleted: (parentId: string) => void;
  onToggleSublistStyle: (item: ListItem) => void;
  isItemDirectlyLocked?: (itemId: string) => boolean;
  hasItemPin?: (itemId: string) => boolean;
  onLockItemAction?: (item: ListItem, action: "SET_PIN" | "UNLOCK" | "LOCK_NOW" | "REMOVE_PIN") => void;
  onShareItem?: (item: ListItem) => void;
  onToggleSelect: (itemId: string) => void;
  onToggleSelectGroup?: (itemIds: string[]) => void;
  onToggleCompletion: (itemId: string) => void;
  onQuickAdd: (parentId: string, title: string) => Promise<void>;
  onReorderSiblings: (reordered: ListItem[]) => Promise<void>;
  onDrillDown: (item: ListItem) => void;
  onShowDetails: (item: ListItem) => void;
  onEditItem: (item: ListItem) => void;
  onAddSubtasks: (item: ListItem) => void;
  onAdjustParent: (item: ListItem) => void;
  onCopyItem?: (item: ListItem) => void;
  onDuplicateItem?: (item: ListItem) => void;
  onOpenGoto?: (item: ListItem) => void;
  onJumpGoto?: (goto: GotoTarget) => void;
  onDeleteItem: (item: ListItem) => void;
}

export function InlineSublistBranch({
  parentItem,
  allListItems,
  subtaskStatsMap,
  isSelectionMode,
  selectedItemIds,
  expandedInlineIds,
  expandedInlineCompletedIds,
  onToggleInlineExpand,
  onToggleInlineCompleted,
  onToggleSublistStyle,
  isItemDirectlyLocked,
  hasItemPin,
  onLockItemAction,
  onShareItem,
  onToggleSelect,
  onToggleSelectGroup,
  onToggleCompletion,
  onQuickAdd,
  onReorderSiblings,
  onDrillDown,
  onShowDetails,
  onEditItem,
  onAddSubtasks,
  onAdjustParent,
  onCopyItem,
  onDuplicateItem,
  onOpenGoto,
  onJumpGoto,
  onDeleteItem,
}: InlineSublistBranchProps) {
  const [quickTitle, setQuickTitle] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const { activeChildren, completedChildren } = useMemo(() => {
    const direct = allListItems.filter((i) => i.parentId === parentItem.id);
    return {
      activeChildren: direct
        .filter((i) => !i.isCompleted)
        .sort((a, b) => a.position - b.position),
      completedChildren: direct
        .filter((i) => i.isCompleted)
        .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0)),
    };
  }, [allListItems, parentItem.id]);

  const completedExpanded = expandedInlineCompletedIds.has(parentItem.id);

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    setQuickTitle("");
    await onQuickAdd(parentItem.id, trimmed);
  };

  const handleChildDragEnd = async (event: DragEndEvent) => {
    document.body.classList.remove("is-dragging");
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = activeChildren.findIndex((i) => i.id === active.id);
    const newIdx = activeChildren.findIndex((i) => i.id === over.id);
    if (oldIdx !== -1 && newIdx !== -1) {
      const reordered = arrayMove(activeChildren, oldIdx, newIdx);
      await onReorderSiblings(reordered);
    }
  };

  const renderNestedChildren = (nestedParent: ListItem) => (
    <InlineSublistBranch
      parentItem={nestedParent}
      allListItems={allListItems}
      subtaskStatsMap={subtaskStatsMap}
      isSelectionMode={isSelectionMode}
      selectedItemIds={selectedItemIds}
      expandedInlineIds={expandedInlineIds}
      expandedInlineCompletedIds={expandedInlineCompletedIds}
      onToggleInlineExpand={onToggleInlineExpand}
      onToggleInlineCompleted={onToggleInlineCompleted}
      onToggleSublistStyle={onToggleSublistStyle}
      isItemDirectlyLocked={isItemDirectlyLocked}
      hasItemPin={hasItemPin}
      onLockItemAction={onLockItemAction}
      onShareItem={onShareItem}
      onToggleSelect={onToggleSelect}
      onToggleSelectGroup={onToggleSelectGroup}
      onToggleCompletion={onToggleCompletion}
      onQuickAdd={onQuickAdd}
      onReorderSiblings={onReorderSiblings}
      onDrillDown={onDrillDown}
      onShowDetails={onShowDetails}
      onEditItem={onEditItem}
      onAddSubtasks={onAddSubtasks}
      onAdjustParent={onAdjustParent}
      onCopyItem={onCopyItem}
      onDuplicateItem={onDuplicateItem}
      onOpenGoto={onOpenGoto}
      onJumpGoto={onJumpGoto}
      onDeleteItem={onDeleteItem}
    />
  );

  return (
    <div className="space-y-2.5">
      {/* Inline Quick Add Bar */}
      <form onSubmit={handleQuickSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder={`Add subtask under "${parentItem.title}"...`}
          className="flex-1 bg-[#111114] border border-[#474556]/40 focus:border-[#C5C0FF] rounded-xl px-3 py-1.5 text-xs text-[#E3E1EC] placeholder-[#918EA2] focus:outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={!quickTitle.trim()}
          className="p-1.5 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 disabled:opacity-40 text-white font-semibold flex items-center justify-center transition-colors shrink-0"
          title="Add subtask"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>

      {activeChildren.length === 0 && completedChildren.length === 0 ? (
        <p className="text-[11px] text-[#918EA2] italic py-1">
          No subtasks under &quot;{parentItem.title}&quot; yet.
        </p>
      ) : (
        <>
          {activeChildren.length > 0 && (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={() => document.body.classList.add("is-dragging")}
              onDragEnd={handleChildDragEnd}
              onDragCancel={() => document.body.classList.remove("is-dragging")}
            >
              <SortableContext
                items={activeChildren.map((i) => i.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2">
                  {activeChildren.map((child) => (
                    <SortableListItemRow
                      key={child.id}
                      item={child}
                      subtaskStats={subtaskStatsMap.get(child.id)}
                      parentTitle={parentItem.title}
                      isSelectionMode={isSelectionMode}
                      isSelected={selectedItemIds.has(child.id)}
                      onToggleSelect={() => onToggleSelect(child.id)}
                      expandedInlineIds={expandedInlineIds}
                      onToggleInlineExpand={onToggleInlineExpand}
                      onToggleSublistStyle={onToggleSublistStyle}
                      isItemDirectlyLocked={isItemDirectlyLocked}
                      hasItemPin={hasItemPin}
                      onLockItemAction={onLockItemAction}
                      onShareItem={onShareItem}
                      renderInlineChildren={renderNestedChildren}
                      onToggleCompletion={onToggleCompletion}
                      onDrillDown={onDrillDown}
                      onShowDetails={onShowDetails}
                      onEditItem={onEditItem}
                      onAddSubtasks={onAddSubtasks}
                      onAdjustParent={onAdjustParent}
                      onCopyItem={onCopyItem}
                      onDuplicateItem={onDuplicateItem}
                      onOpenGoto={onOpenGoto}
                      onJumpGoto={onJumpGoto}
                      onDeleteItem={onDeleteItem}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {completedChildren.length > 0 && (() => {
            const completedIds = completedChildren.map((c) => c.id);
            const allCompletedSelected =
              completedIds.length > 0 && completedIds.every((id) => selectedItemIds.has(id));
            return (
              <div className="pt-1.5 border-t border-[#1C1C20]/80">
                <div
                  onClick={() => onToggleInlineCompleted(parentItem.id)}
                  className="w-full flex items-center justify-between py-1 text-[11px] font-semibold text-[#918EA2] hover:text-[#E3E1EC] uppercase tracking-wider cursor-pointer"
                >
                  <div className="flex items-center gap-1.5">
                    {isSelectionMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSelectGroup?.(completedIds);
                        }}
                        className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                          allCompletedSelected
                            ? "bg-[#5A45FF] border-[#5A45FF] text-white"
                            : "border-[#918EA2] bg-transparent hover:border-[#C5C0FF]"
                        }`}
                        title={allCompletedSelected ? "Unselect all completed" : "Select all completed"}
                      >
                        {allCompletedSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </button>
                    )}
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#68DBA9]" />
                    <span>Completed ({completedChildren.length})</span>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      completedExpanded ? "rotate-180" : ""
                    }`}
                  />
                </div>

                {completedExpanded && (
                  <div className="space-y-2 mt-1.5">
                    {completedChildren.map((child) => (
                      <ListItemRow
                        key={child.id}
                        item={child}
                        subtaskStats={subtaskStatsMap.get(child.id)}
                        parentTitle={parentItem.title}
                        isSelectionMode={isSelectionMode}
                        isSelected={selectedItemIds.has(child.id)}
                        onToggleSelect={() => onToggleSelect(child.id)}
                        expandedInlineIds={expandedInlineIds}
                        onToggleInlineExpand={onToggleInlineExpand}
                        onToggleSublistStyle={onToggleSublistStyle}
                        isItemDirectlyLocked={isItemDirectlyLocked}
                        hasItemPin={hasItemPin}
                        onLockItemAction={onLockItemAction}
                        onShareItem={onShareItem}
                        renderInlineChildren={renderNestedChildren}
                        onToggleCompletion={onToggleCompletion}
                        onDrillDown={onDrillDown}
                        onShowDetails={onShowDetails}
                        onEditItem={onEditItem}
                        onAddSubtasks={onAddSubtasks}
                        onAdjustParent={onAdjustParent}
                        onCopyItem={onCopyItem}
                        onDuplicateItem={onDuplicateItem}
                        onOpenGoto={onOpenGoto}
                        onJumpGoto={onJumpGoto}
                        onDeleteItem={onDeleteItem}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}
