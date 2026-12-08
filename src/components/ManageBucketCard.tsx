"use client";

import React, { useState, useMemo } from "react";
import { motion } from "framer-motion";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  Check,
  X,
  GripVertical,
  MoreVertical,
  Info,
  Edit2,
  PlusCircle,
  FolderTree,
  Trash2,
  ChevronRight,
  ChevronDown,
  ArrowDownToLine,
} from "lucide-react";
import { ListItem, TaskList } from "@/types";
import { ManageBucket, ManageStagedItem } from "@/store/useManageStore";
import { renderListIcon } from "./ListIconPicker";

export interface UnifiedBucketRow {
  id: string;
  isStaged: boolean;
  staged?: ManageStagedItem;
  existing?: ListItem;
  title: string;
  iconName: string;
  isCompleted: boolean;
  notes: string | null;
  targetDate: string | null;
  subtaskCount: number;
}

interface ManageBucketCardProps {
  bucket: ManageBucket;
  listObj?: TaskList;
  targetItemObj?: ListItem;
  breadcrumb?: string;
  allListItems: ListItem[];
  hasSelectedInboxChip: boolean;
  selectedInboxTitle?: string;
  dragPayloadType: "inbox" | "staged" | "row" | "manage_task" | null;
  isSaving?: boolean;
  onTapDropHere: () => void;
  onDropInboxItem: (inboxId: string, insertIndex?: number) => void;
  onDropStagedFromOtherBucket: (stagedId: string, fromBucketId: string, insertIndex?: number) => void;
  onDropStagedTaskFromTasksZone?: (stagedTaskId: string, insertIndex?: number) => void;
  onReorderRows: (orderedIds: string[]) => void;
  onSaveBucket: (existingDirectChildren: ListItem[]) => void;
  onDiscardBucket: () => void;
  // Item 3-dots callbacks (work for both staged & existing items inside this bucket)
  onToggleCompletion: (row: UnifiedBucketRow) => void;
  onShowDetails: (row: UnifiedBucketRow) => void;
  onEditRow: (row: UnifiedBucketRow) => void;
  onAddSubtasksToRow: (row: UnifiedBucketRow) => void;
  onAdjustParentRow: (row: UnifiedBucketRow) => void;
  onDeleteRow: (row: UnifiedBucketRow) => void;
  onDragStagedStart: (stagedId: string, bucketId: string) => void;
  onDragEnd: () => void;
}

export function ManageBucketCard({
  bucket,
  listObj,
  targetItemObj,
  breadcrumb,
  allListItems,
  hasSelectedInboxChip,
  selectedInboxTitle,
  dragPayloadType,
  isSaving = false,
  onTapDropHere,
  onDropInboxItem,
  onDropStagedFromOtherBucket,
  onDropStagedTaskFromTasksZone,
  onReorderRows,
  onSaveBucket,
  onDiscardBucket,
  onToggleCompletion,
  onShowDetails,
  onEditRow,
  onAddSubtasksToRow,
  onAdjustParentRow,
  onDeleteRow,
  onDragStagedStart,
  onDragEnd,
}: ManageBucketCardProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set());

  const rootParentId = bucket.targetType === "item" ? bucket.targetId : null;

  // Direct existing children of this bucket
  const existingDirectChildren = useMemo(() => {
    return allListItems
      .filter((i) => i.listId === bucket.listId && (i.parentId || null) === rootParentId)
      .sort((a, b) => a.position - b.position);
  }, [allListItems, bucket.listId, rootParentId]);

  // Subtask counts across BOTH existing and staged children
  const getChildrenForRow = (rowId: string): UnifiedBucketRow[] => {
    const exChildren = allListItems
      .filter((i) => i.parentId === rowId)
      .sort((a, b) => a.position - b.position)
      .map<UnifiedBucketRow>((e) => ({
        id: e.id,
        isStaged: false,
        existing: e,
        title: e.title,
        iconName: e.iconName || "list",
        isCompleted: e.isCompleted,
        notes: e.notes,
        targetDate: e.targetDate,
        subtaskCount: allListItems.filter((c) => c.parentId === e.id).length +
          bucket.stagedItems.filter((s) => s.parentId === e.id).length,
      }));
    const stChildren = bucket.stagedItems
      .filter((s) => s.parentId === rowId)
      .map<UnifiedBucketRow>((s) => ({
        id: s.id,
        isStaged: true,
        staged: s,
        title: s.title,
        iconName: s.iconName || "list",
        isCompleted: s.isCompleted,
        notes: s.notes,
        targetDate: s.targetDate,
        subtaskCount: bucket.stagedItems.filter((c) => c.parentId === s.id).length,
      }));
    return [...stChildren, ...exChildren];
  };

  // Unified ordered direct children (existing + staged)
  const orderedRows = useMemo<UnifiedBucketRow[]>(() => {
    const byId = new Map<string, UnifiedBucketRow>();

    for (const s of bucket.stagedItems) {
      if (s.parentId !== null) continue;
      const subs = bucket.stagedItems.filter((c) => c.parentId === s.id).length;
      byId.set(s.id, {
        id: s.id,
        isStaged: true,
        staged: s,
        title: s.title,
        iconName: s.iconName || "list",
        isCompleted: s.isCompleted,
        notes: s.notes,
        targetDate: s.targetDate,
        subtaskCount: subs,
      });
    }

    for (const e of existingDirectChildren) {
      const subs =
        allListItems.filter((c) => c.parentId === e.id).length +
        bucket.stagedItems.filter((s) => s.parentId === e.id).length;
      byId.set(e.id, {
        id: e.id,
        isStaged: false,
        existing: e,
        title: e.title,
        iconName: e.iconName || "list",
        isCompleted: e.isCompleted,
        notes: e.notes,
        targetDate: e.targetDate,
        subtaskCount: subs,
      });
    }

    const result: UnifiedBucketRow[] = [];
    const seen = new Set<string>();
    for (const id of bucket.orderedItemIds) {
      const row = byId.get(id);
      if (row) {
        result.push(row);
        seen.add(id);
      }
    }
    // Append any staged items not in orderedItemIds first, then remaining existing items
    for (const row of byId.values()) {
      if (!seen.has(row.id) && row.isStaged) {
        result.push(row);
        seen.add(row.id);
      }
    }
    for (const row of byId.values()) {
      if (!seen.has(row.id)) {
        result.push(row);
        seen.add(row.id);
      }
    }
    return result;
  }, [bucket.stagedItems, bucket.orderedItemIds, existingDirectChildren, allListItems]);

  const cardTitle =
    bucket.targetType === "item"
      ? targetItemObj?.title || "Parent Item"
      : listObj?.name || "List";
  const cardIcon =
    bucket.targetType === "item"
      ? targetItemObj?.iconName || "list"
      : listObj?.iconName || "list";

  const handleCardDrop = (e: React.DragEvent, insertIndex?: number) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (isSaving) return;

    const payloadRaw = e.dataTransfer.getData("application/kairo-manage");
    if (!payloadRaw) return;
    try {
      const payload = JSON.parse(payloadRaw) as {
        kind: "inbox" | "staged" | "manage_task";
        id: string;
        bucketId?: string;
        isStaged?: boolean;
      };
      if (payload.kind === "inbox") {
        onDropInboxItem(payload.id, insertIndex);
      } else if (payload.kind === "manage_task" && payload.isStaged) {
        onDropStagedTaskFromTasksZone?.(payload.id, insertIndex);
      } else if (payload.kind === "staged" && payload.bucketId) {
        if (payload.bucketId === bucket.bucketId) {
          // Reorder inside same bucket
          const ids = orderedRows.map((r) => r.id);
          const oldIdx = ids.indexOf(payload.id);
          if (oldIdx !== -1 && insertIndex !== undefined && oldIdx !== insertIndex) {
            const copy = [...ids];
            const [moved] = copy.splice(oldIdx, 1);
            const targetIdx = insertIndex > oldIdx ? insertIndex - 1 : insertIndex;
            copy.splice(targetIdx, 0, moved);
            onReorderRows(copy);
          }
        } else {
          onDropStagedFromOtherBucket(payload.id, payload.bucketId, insertIndex);
        }
      }
    } catch {
      // ignore invalid drag payload
    }
    setDraggingRowId(null);
    onDragEnd();
  };

  const renderItemRow = (row: UnifiedBucketRow, index: number, isNestedChild = false) => {
    const isParent = row.subtaskCount > 0;
    const isExpanded = expandedParents.has(row.id);
    const childRows = isParent ? getChildrenForRow(row.id) : [];

    return (
      <div key={row.id} className="space-y-1">
        <div
          draggable={!isNestedChild}
          onDragStart={(e) => {
            if (!row.isStaged) {
              // Existing direct items reorder in-bucket via local id drag
              setDraggingRowId(row.id);
              e.dataTransfer.setData(
                "application/kairo-manage",
                JSON.stringify({ kind: "existing", id: row.id, bucketId: bucket.bucketId })
              );
              return;
            }
            setDraggingRowId(row.id);
            e.dataTransfer.setData(
              "application/kairo-manage",
              JSON.stringify({ kind: "staged", id: row.id, bucketId: bucket.bucketId })
            );
            onDragStagedStart(row.id, bucket.bucketId);
          }}
          onDragEnd={() => {
            setDraggingRowId(null);
            onDragEnd();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const payloadRaw = e.dataTransfer.getData("application/kairo-manage");
            if (!payloadRaw) return;
            try {
              const payload = JSON.parse(payloadRaw) as {
                kind: "inbox" | "staged" | "existing";
                id: string;
                bucketId?: string;
              };
              if (payload.kind === "existing" && payload.bucketId === bucket.bucketId) {
                const ids = orderedRows.map((r) => r.id);
                const oldIdx = ids.indexOf(payload.id);
                if (oldIdx !== -1 && oldIdx !== index) {
                  const copy = [...ids];
                  const [moved] = copy.splice(oldIdx, 1);
                  copy.splice(index, 0, moved);
                  onReorderRows(copy);
                }
                setDraggingRowId(null);
                return;
              }
            } catch {
              // fall through
            }
            handleCardDrop(e, index);
          }}
          className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-all ${
            draggingRowId === row.id
              ? "opacity-50 border-[#C5C0FF]"
              : row.isStaged
              ? "bg-[#16161F] border-[#5A45FF]/35 hover:border-[#C5C0FF]/50"
              : "bg-[#111114] border-[#1C1C20] hover:border-[#474556]/60"
          } ${isNestedChild ? "ml-4" : ""}`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {!isNestedChild && (
              <span
                className="cursor-grab active:cursor-grabbing text-[#918EA2]/70 hover:text-white shrink-0"
                title={row.isStaged ? "Drag to reorder or move to another list" : "Drag to reorder"}
              >
                <GripVertical className="w-3.5 h-3.5" />
              </span>
            )}

            {/* Checkbox */}
            <button
              type="button"
              onClick={() => onToggleCompletion(row)}
              className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                row.isCompleted
                  ? "bg-[#5A45FF] border-[#5A45FF] text-white"
                  : "border-white/40 hover:border-white/80"
              }`}
            >
              {row.isCompleted && <Check className="w-3 h-3 stroke-[2.5]" />}
            </button>

            {/* Parent icon badge if it has subtasks */}
            {isParent && (
              <button
                type="button"
                onClick={() =>
                  setExpandedParents((prev) => {
                    const next = new Set(prev);
                    if (next.has(row.id)) next.delete(row.id);
                    else next.add(row.id);
                    return next;
                  })
                }
                className="flex items-center gap-1 text-[#C5C0FF] shrink-0"
                title="Expand/Collapse subtasks"
              >
                <div className="w-6 h-6 rounded-md bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center">
                  {renderListIcon(row.iconName, "w-3.5 h-3.5")}
                </div>
              </button>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-xs font-medium truncate ${
                    row.isCompleted ? "line-through text-[#918EA2]/60" : "text-[#E3E1EC]"
                  }`}
                >
                  {row.title}
                </span>
                {row.isStaged && (
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30 shrink-0">
                    New
                  </span>
                )}
              </div>
              {(isParent || row.notes) && (
                <div className="flex items-center gap-2 text-[10px] text-[#918EA2] truncate">
                  {isParent && (
                    <span className="text-[#C5C0FF]">
                      {row.subtaskCount} subtask{row.subtaskCount !== 1 ? "s" : ""}
                    </span>
                  )}
                  {row.notes && <span className="truncate">{row.notes}</span>}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {isParent && (
              <button
                type="button"
                onClick={() =>
                  setExpandedParents((prev) => {
                    const next = new Set(prev);
                    if (next.has(row.id)) next.delete(row.id);
                    else next.add(row.id);
                    return next;
                  })
                }
                className="p-1 rounded-md text-[#918EA2] hover:text-white"
              >
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            {/* Item/Parent 3-dots Menu matching Lists Tab */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="p-1 rounded-md text-[#918EA2] hover:text-white hover:bg-[#252529] transition-colors"
                  title="Item options"
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={4}
                  className="z-50 min-w-[155px] bg-[#1C1C20] border border-[#474556]/40 rounded-xl p-1 shadow-2xl text-xs"
                >
                  <DropdownMenu.Item
                    onClick={() => onShowDetails(row)}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                  >
                    <Info className="w-3.5 h-3.5 text-[#C5C0FF]" />
                    <span>Details</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onClick={() => onEditRow(row)}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-[#68DBA9]" />
                    <span>Edit</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onClick={() => onAddSubtasksToRow(row)}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-[#FFB77D]" />
                    <span>Add Subtask</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onClick={() => onAdjustParentRow(row)}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                  >
                    <FolderTree className="w-3.5 h-3.5 text-[#918EA2]" />
                    <span>Adjust Parent</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="h-px bg-[#252529] my-1" />
                  <DropdownMenu.Item
                    onClick={() => onDeleteRow(row)}
                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#FFB4AB] hover:bg-[#93000A]/30 rounded-lg cursor-pointer outline-none"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#FFB4AB]" />
                    <span>Delete</span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </div>

        {isParent && isExpanded && childRows.length > 0 && (
          <div className="space-y-1">
            {childRows.map((c, cIdx) => renderItemRow(c, cIdx, true))}
          </div>
        )}
      </div>
    );
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.94, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.85, width: 0, marginRight: 0 }}
      transition={{ duration: 0.22 }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => handleCardDrop(e)}
      className={`w-[300px] sm:w-[325px] shrink-0 flex flex-col rounded-2xl border bg-[#0C0C0F] transition-colors max-h-[460px] ${
        isDragOver || (dragPayloadType && dragPayloadType !== "row")
          ? "border-[#5A45FF] bg-[#131320] shadow-lg shadow-[#5A45FF]/15"
          : "border-[#1C1C20]"
      }`}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-[#1C1C20] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
            {renderListIcon(cardIcon, "w-4 h-4")}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-xs font-bold text-white truncate">{cardTitle}</h3>
            <p className="text-[10px] text-[#918EA2] truncate">
              {breadcrumb ? `${breadcrumb} • ` : ""}
              {bucket.stagedItems.length} staged · {existingDirectChildren.length} existing
            </p>
          </div>
        </div>

        {/* Save & X (Discard) */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => onSaveBucket(existingDirectChildren)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#68DBA9]/15 hover:bg-[#68DBA9]/25 border border-[#68DBA9]/40 text-[#68DBA9] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Save changes to Lists tab & close card"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{isSaving ? "Saving..." : "Save"}</span>
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={onDiscardBucket}
            className="p-1.5 rounded-lg bg-[#93000A]/25 hover:bg-[#93000A]/45 border border-[#93000A]/40 text-[#FFB4AB] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            title="Discard staged adjustments (returns staged items to top tray)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tap-to-assign helper bar when a top chip is selected */}
      {hasSelectedInboxChip && (
        <button
          type="button"
          onClick={onTapDropHere}
          className="mx-3 mt-2.5 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5A45FF]/20 hover:bg-[#5A45FF]/30 border border-[#5A45FF]/50 text-[#C5C0FF] text-[11px] font-semibold transition-colors cursor-pointer"
        >
          <ArrowDownToLine className="w-3.5 h-3.5" />
          <span className="truncate">Drop &quot;{selectedInboxTitle}&quot; here</span>
        </button>
      )}

      {/* Items Body (Independent Vertical Scroll) */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-[160px]">
        {orderedRows.length === 0 ? (
          <div className="h-36 flex flex-col items-center justify-center text-center border border-dashed border-[#27272E] rounded-xl px-4">
            <p className="text-xs text-[#918EA2]">
              Drag tasks here from the top tray
            </p>
            <p className="text-[10px] text-[#918EA2]/60 mt-1">
              or tap a top chip then tap here
            </p>
          </div>
        ) : (
          orderedRows.map((row, idx) => renderItemRow(row, idx))
        )}
      </div>
    </motion.div>
  );
}
