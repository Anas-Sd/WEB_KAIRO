"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { addDays, startOfDay } from "date-fns";
import {
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit2,
  FolderTree,
  GripVertical,
  Info,
  MoreVertical,
  PlusCircle,
  Sun,
  Sunrise,
  Trash2,
  ArrowUpToLine,
  X,
} from "lucide-react";
import { Task } from "@/types";
import { categorizeTask } from "@/lib/dateUtils";
import {
  ManageStagedTask,
  ManageTaskMove,
  ManageTaskSection,
} from "@/store/useManageStore";
import { ScheduleTaskResult } from "./ScheduleManageTaskDialog";

export interface UnifiedManageTaskRow {
  id: string;
  isStaged: boolean;
  staged?: ManageStagedTask;
  existing?: Task;
  title: string;
  notes: string | null;
  dueDate: string;
  dueDateMillis: number | null;
  dueTime: string | null;
  section: ManageTaskSection;
  isCompleted: boolean;
  subtaskCount: number;
}

export interface DropToTaskBoxPayload {
  kind: "inbox" | "staged" | "manage_task";
  id: string;
  bucketId?: string;
  isStaged?: boolean;
  currentSection?: ManageTaskSection;
  currentTime?: string | null;
  title?: string;
}

interface ManageTaskZoneProps {
  allTasks: Task[];
  stagedTasks: ManageStagedTask[];
  stagedTaskMoves: ManageTaskMove[];
  openedTaskSections: ManageTaskSection[];
  expandedTaskSection: ManageTaskSection | null;
  savingTaskSections: ManageTaskSection[];
  hasSelectedInboxChip: boolean;
  selectedInboxTitle?: string;
  dragPayloadType: "inbox" | "staged" | "row" | "manage_task" | null;
  onTapDropBox: () => void;
  onDropOnTaskDropBox: (payload: DropToTaskBoxPayload) => void;
  onDropOnSectionTarget: (
    targetSection: ManageTaskSection,
    payload: DropToTaskBoxPayload
  ) => void;
  onToggleSection: (section: ManageTaskSection) => void;
  onSaveSection: (section: ManageTaskSection) => void;
  onDiscardSection: (section: ManageTaskSection) => void;
  onToggleCompletion: (row: UnifiedManageTaskRow) => void;
  onQuickScheduleRow: (row: UnifiedManageTaskRow) => void;
  onShowDetails: (row: UnifiedManageTaskRow) => void;
  onEditRow: (row: UnifiedManageTaskRow) => void;
  onAddSubtaskRow: (row: UnifiedManageTaskRow) => void;
  onAdjustParentRow: (row: UnifiedManageTaskRow) => void;
  onReturnStagedToInbox: (stagedTaskId: string) => void;
  onDeleteRow: (row: UnifiedManageTaskRow) => void;
  onDragManageTaskStart: () => void;
  onDragEnd: () => void;
}

const SECTION_META: Record<
  ManageTaskSection,
  { label: string; color: string; bg: string; border: string }
> = {
  TODAY: {
    label: "Today",
    color: "text-[#68DBA9]",
    bg: "bg-[#68DBA9]/15",
    border: "border-[#68DBA9]/35",
  },
  TOMORROW: {
    label: "Tomorrow",
    color: "text-[#38BDF8]",
    bg: "bg-[#38BDF8]/15",
    border: "border-[#38BDF8]/35",
  },
  UPCOMING: {
    label: "Upcoming",
    color: "text-[#C5C0FF]",
    bg: "bg-[#5A45FF]/15",
    border: "border-[#5A45FF]/35",
  },
};

function formatDueTimeLabel(dueTime: string | null): string | null {
  if (!dueTime) return null;
  const parts = dueTime.split(":");
  if (parts.length !== 2) return dueTime;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return dueTime;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function buildSectionScheduleKeepTime(
  section: "TODAY" | "TOMORROW",
  dueTime: string | null
): ScheduleTaskResult {
  const todayStart = startOfDay(new Date());
  if (section === "TODAY") {
    return {
      section: "TODAY",
      dueDate: "Today",
      dueDateMillis: todayStart.getTime(),
      dueTime,
    };
  }
  const tomorrowStart = addDays(todayStart, 1);
  return {
    section: "TOMORROW",
    dueDate: "Tomorrow",
    dueDateMillis: tomorrowStart.getTime(),
    dueTime,
  };
}

export function ManageTaskZone({
  allTasks,
  stagedTasks,
  stagedTaskMoves,
  openedTaskSections,
  expandedTaskSection,
  savingTaskSections,
  hasSelectedInboxChip,
  selectedInboxTitle,
  dragPayloadType,
  onTapDropBox,
  onDropOnTaskDropBox,
  onDropOnSectionTarget,
  onToggleSection,
  onSaveSection,
  onDiscardSection,
  onToggleCompletion,
  onQuickScheduleRow,
  onShowDetails,
  onEditRow,
  onAddSubtaskRow,
  onAdjustParentRow,
  onReturnStagedToInbox,
  onDeleteRow,
  onDragManageTaskStart,
  onDragEnd,
}: ManageTaskZoneProps) {
  const [isDropBoxHovered, setIsDropBoxHovered] = useState(false);
  const [hoveredSection, setHoveredSection] = useState<ManageTaskSection | null>(null);
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);

  const moveByTaskId = useMemo(
    () => new Map(stagedTaskMoves.map((m) => [m.taskId, m])),
    [stagedTaskMoves]
  );

  // Build effective rows grouped by TODAY / TOMORROW / UPCOMING (respecting staged moves!)
  const rowsBySection = useMemo(() => {
    const grouped: Record<ManageTaskSection, UnifiedManageTaskRow[]> = {
      TODAY: [],
      TOMORROW: [],
      UPCOMING: [],
    };
    const now = Date.now();

    // 1. Staged tasks (newly added from Brain Dump)
    for (const s of stagedTasks) {
      if (s.parentId !== null) continue;
      const subCount = stagedTasks.filter((c) => c.parentId === s.id).length;
      grouped[s.section].push({
        id: s.id,
        isStaged: true,
        staged: s,
        title: s.title,
        notes: s.notes,
        dueDate: s.dueDate,
        dueDateMillis: s.dueDateMillis,
        dueTime: s.dueTime,
        section: s.section,
        isCompleted: s.isCompleted,
        subtaskCount: subCount,
      });
    }

    // 2. Existing active top-level tasks from Tasks tab (apply any stagedTaskMoves overrides)
    for (const t of allTasks) {
      if (t.isCompleted || t.parentId !== null) continue;
      const pendingMove = moveByTaskId.get(t.id);
      let effectiveSection: ManageTaskSection | null = null;
      if (pendingMove) {
        effectiveSection = pendingMove.targetSection;
      } else {
        const cat = categorizeTask(t, now);
        if (cat === "TODAY" || cat === "TOMORROW" || cat === "UPCOMING") {
          effectiveSection = cat;
        }
      }
      if (!effectiveSection) continue;

      const subCount =
        allTasks.filter((c) => c.parentId === t.id).length +
        stagedTasks.filter((s) => s.parentId === t.id).length;

      grouped[effectiveSection].push({
        id: t.id,
        isStaged: false,
        existing: t,
        title: t.title,
        notes: t.notes,
        dueDate: pendingMove ? pendingMove.dueDate : t.dueDate,
        dueDateMillis: pendingMove ? pendingMove.dueDateMillis : t.dueDateMillis,
        dueTime: pendingMove ? pendingMove.dueTime : t.dueTime,
        section: effectiveSection,
        isCompleted: t.isCompleted,
        subtaskCount: subCount,
      });
    }

    return grouped;
  }, [allTasks, stagedTasks, moveByTaskId]);

  const parseDropPayload = (e: React.DragEvent): DropToTaskBoxPayload | null => {
    const raw = e.dataTransfer.getData("application/kairo-manage");
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as DropToTaskBoxPayload;
      if (
        parsed &&
        (parsed.kind === "inbox" ||
          parsed.kind === "staged" ||
          parsed.kind === "manage_task")
      ) {
        return parsed;
      }
    } catch {
      // ignore invalid payload
    }
    return null;
  };

  const hasOpenSections =
    openedTaskSections.length > 0 ||
    stagedTasks.length > 0 ||
    stagedTaskMoves.length > 0;

  // Preserve clean canonical order TODAY -> TOMORROW -> UPCOMING for opened sections
  const visibleSections = (["TODAY", "TOMORROW", "UPCOMING"] as ManageTaskSection[]).filter(
    (sec) =>
      openedTaskSections.includes(sec) ||
      stagedTasks.some((s) => s.section === sec) ||
      stagedTaskMoves.some((m) => m.targetSection === sec)
  );

  const isDraggingTask = dragPayloadType === "manage_task";
  const isDraggingAnySchedulable =
    dragPayloadType === "inbox" ||
    dragPayloadType === "staged" ||
    dragPayloadType === "manage_task";

  return (
    <div className="h-full flex flex-col rounded-2xl bg-[#0C0C0F]/60 border border-[#1C1C20] p-3 min-h-[340px]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-2.5 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock className="w-4 h-4 text-[#68DBA9] shrink-0" />
          <h2 className="text-sm font-bold text-white truncate">Tasks Schedule</h2>
        </div>
        {(stagedTasks.length > 0 || stagedTaskMoves.length > 0) && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#5A45FF]/15 border border-[#5A45FF]/35 text-[#C5C0FF] shrink-0">
            {stagedTasks.length + stagedTaskMoves.length} pending
          </span>
        )}
      </div>

      {/* Pinned Drop Box (fills space when no section opened yet; stays pinned compactly at top afterwards) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDropBoxHovered(true);
        }}
        onDragLeave={() => setIsDropBoxHovered(false)}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDropBoxHovered(false);
          const payload = parseDropPayload(e);
          if (payload) onDropOnTaskDropBox(payload);
          setDraggingRowId(null);
          onDragEnd();
        }}
        onClick={() => {
          if (hasSelectedInboxChip) onTapDropBox();
        }}
        className={`rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center text-center px-3 shrink-0 ${
          hasOpenSections ? "py-3 mb-2.5" : "flex-1 min-h-[200px]"
        } ${
          isDropBoxHovered || isDraggingAnySchedulable
            ? "border-[#5A45FF] bg-[#5A45FF]/12 shadow-md shadow-[#5A45FF]/10"
            : hasSelectedInboxChip
            ? "border-[#38BDF8]/70 bg-[#38BDF8]/10 cursor-pointer"
            : "border-[#27272E] bg-[#111114]/60"
        }`}
      >
        <Calendar className="w-5 h-5 text-[#C5C0FF] mb-1.5" />
        <p className="text-xs font-semibold text-white">
          {hasSelectedInboxChip
            ? `Tap to schedule "${selectedInboxTitle}"`
            : "Drop task here"}
        </p>
        <p className="text-[10px] text-[#918EA2] mt-0.5 max-w-[220px]">
          {hasOpenSections
            ? "Pick Date & Time to place in Today, Tomorrow, or Upcoming"
            : "Drag any thought here — asks Date & Time and opens its Tasks section"}
        </p>
      </div>

      {/* While dragging a task, reveal quick cross-section move targets (Today / Tomorrow / Upcoming keeping same time!) */}
      {isDraggingTask && (
        <div className="grid grid-cols-3 gap-1.5 mb-2.5 shrink-0">
          {(["TODAY", "TOMORROW", "UPCOMING"] as ManageTaskSection[]).map((sec) => {
            const meta = SECTION_META[sec];
            const isOver = hoveredSection === sec;
            return (
              <div
                key={`quick_target_${sec}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHoveredSection(sec);
                }}
                onDragLeave={() => setHoveredSection(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setHoveredSection(null);
                  const payload = parseDropPayload(e);
                  if (payload) onDropOnSectionTarget(sec, payload);
                  setDraggingRowId(null);
                  onDragEnd();
                }}
                className={`py-2 px-1.5 rounded-lg border text-center text-[11px] font-bold transition-all ${
                  isOver
                    ? "border-[#5A45FF] bg-[#5A45FF]/25 text-white scale-[1.02]"
                    : `${meta.bg} ${meta.border} ${meta.color}`
                }`}
              >
                {meta.label}
              </div>
            );
          })}
        </div>
      )}

      {/* Opened Section Cards (only triggered sections are shown; expanding one collapses others) */}
      {hasOpenSections && (
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5 min-h-0">
          <AnimatePresence mode="popLayout">
            {visibleSections.map((sec) => {
              const meta = SECTION_META[sec];
              const isExpanded = expandedTaskSection === sec;
              const isSaving = savingTaskSections.includes(sec);
              const rows = rowsBySection[sec];
              const stagedCount = rows.filter((r) => r.isStaged).length;
              const moveCount = rows.filter(
                (r) => !r.isStaged && moveByTaskId.has(r.id)
              ).length;
              const existingCount = rows.length - stagedCount;

              return (
                <motion.div
                  key={sec}
                  layout
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92, height: 0 }}
                  transition={{ duration: 0.2 }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setHoveredSection(sec);
                  }}
                  onDragLeave={() => setHoveredSection(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setHoveredSection(null);
                    if (isSaving) return;
                    const payload = parseDropPayload(e);
                    if (payload) onDropOnSectionTarget(sec, payload);
                    setDraggingRowId(null);
                    onDragEnd();
                  }}
                  className={`rounded-2xl border bg-[#0C0C0F] overflow-hidden transition-colors ${
                    hoveredSection === sec
                      ? "border-[#5A45FF] bg-[#131320]"
                      : "border-[#1C1C20]"
                  }`}
                >
                  {/* Section Card Header */}
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-[#1C1C20]/70">
                    <button
                      type="button"
                      onClick={() => onToggleSection(sec)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${meta.bg} ${meta.border} ${meta.color}`}
                      >
                        {sec === "TODAY" ? (
                          <Sun className="w-3.5 h-3.5" />
                        ) : sec === "TOMORROW" ? (
                          <Sunrise className="w-3.5 h-3.5" />
                        ) : (
                          <Calendar className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white">
                            {meta.label}
                          </span>
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[#918EA2]" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[#918EA2]" />
                          )}
                        </div>
                        <p className="text-[10px] text-[#918EA2] truncate">
                          {stagedCount} new
                          {moveCount > 0 ? ` · ${moveCount} moved` : ""} ·{" "}
                          {existingCount} existing
                        </p>
                      </div>
                    </button>

                    {/* Save & Discard (X) */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => onSaveSection(sec)}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#68DBA9]/15 hover:bg-[#68DBA9]/25 border border-[#68DBA9]/40 text-[#68DBA9] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                        title={`Save ${meta.label} changes to Tasks tab`}
                      >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                        <span>{isSaving ? "Saving..." : "Save"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => onDiscardSection(sec)}
                        className="p-1.5 rounded-lg bg-[#93000A]/25 hover:bg-[#93000A]/45 border border-[#93000A]/40 text-[#FFB4AB] transition-colors cursor-pointer disabled:opacity-50"
                        title={`Discard unsaved ${meta.label} adjustments`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Section Body */}
                  {isExpanded && (
                    <div className="p-2.5 space-y-1.5 max-h-[300px] overflow-y-auto">
                      {rows.length === 0 ? (
                        <div className="py-6 text-center text-[11px] text-[#918EA2] border border-dashed border-[#27272E] rounded-xl">
                          No tasks in {meta.label} yet
                        </div>
                      ) : (
                        rows.map((row) => {
                          const timeLabel = formatDueTimeLabel(row.dueTime);
                          const isPendingMove = !row.isStaged && moveByTaskId.has(row.id);

                          return (
                            <div
                              key={row.id}
                              draggable
                              onDragStart={(e) => {
                                setDraggingRowId(row.id);
                                e.dataTransfer.setData(
                                  "application/kairo-manage",
                                  JSON.stringify({
                                    kind: "manage_task",
                                    id: row.id,
                                    isStaged: row.isStaged,
                                    currentSection: row.section,
                                    currentTime: row.dueTime,
                                    title: row.title,
                                  } satisfies DropToTaskBoxPayload)
                                );
                                onDragManageTaskStart();
                              }}
                              onDragEnd={() => {
                                setDraggingRowId(null);
                                onDragEnd();
                              }}
                              className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-all ${
                                draggingRowId === row.id
                                  ? "opacity-50 border-[#C5C0FF]"
                                  : row.isStaged || isPendingMove
                                  ? "bg-[#16161F] border-[#5A45FF]/35 hover:border-[#C5C0FF]/50"
                                  : "bg-[#111114] border-[#1C1C20] hover:border-[#474556]/60"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span
                                  className="cursor-grab active:cursor-grabbing text-[#918EA2]/70 hover:text-white shrink-0"
                                  title="Drag between Today, Tomorrow, Upcoming, or Lists"
                                >
                                  <GripVertical className="w-3.5 h-3.5" />
                                </span>

                                <button
                                  type="button"
                                  onClick={() => onToggleCompletion(row)}
                                  className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                    row.isCompleted
                                      ? "bg-[#5A45FF] border-[#5A45FF] text-white"
                                      : "border-white/40 hover:border-white/80"
                                  }`}
                                >
                                  {row.isCompleted && (
                                    <Check className="w-3 h-3 stroke-[2.5]" />
                                  )}
                                </button>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`text-xs font-medium truncate ${
                                        row.isCompleted
                                          ? "line-through text-[#918EA2]/60"
                                          : "text-[#E3E1EC]"
                                      }`}
                                    >
                                      {row.title}
                                    </span>
                                    {row.isStaged && (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/30 shrink-0">
                                        New
                                      </span>
                                    )}
                                    {isPendingMove && (
                                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#FFB77D]/15 text-[#FFB77D] border border-[#FFB77D]/30 shrink-0">
                                        Moved
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-[#918EA2]">
                                    <button
                                      type="button"
                                      onClick={() => onQuickScheduleRow(row)}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1C1C22] hover:bg-[#252530] text-[#C5C0FF] transition-colors cursor-pointer"
                                      title="Change Date & Time"
                                    >
                                      <Clock className="w-2.5 h-2.5" />
                                      <span>
                                        {sec === "UPCOMING" && row.dueDate
                                          ? `${row.dueDate}${timeLabel ? ` · ${timeLabel}` : ""}`
                                          : timeLabel || "No time"}
                                      </span>
                                    </button>
                                    {row.subtaskCount > 0 && (
                                      <span className="text-[#68DBA9]">
                                        {row.subtaskCount} sub
                                      </span>
                                    )}
                                    {row.notes && (
                                      <span className="truncate max-w-[120px]">
                                        {row.notes}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Respective 3-dots menu for Task options */}
                              <DropdownMenu.Root>
                                <DropdownMenu.Trigger asChild>
                                  <button
                                    type="button"
                                    className="p-1 rounded-md text-[#918EA2] hover:text-white hover:bg-[#252529] transition-colors shrink-0"
                                    title="Task options"
                                  >
                                    <MoreVertical className="w-3.5 h-3.5" />
                                  </button>
                                </DropdownMenu.Trigger>
                                <DropdownMenu.Portal>
                                  <DropdownMenu.Content
                                    align="end"
                                    sideOffset={4}
                                    className="z-50 min-w-[165px] bg-[#1C1C20] border border-[#474556]/40 rounded-xl p-1 shadow-2xl text-xs"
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
                                      onClick={() => onQuickScheduleRow(row)}
                                      className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                                    >
                                      <Clock className="w-3.5 h-3.5 text-[#38BDF8]" />
                                      <span>Reschedule</span>
                                    </DropdownMenu.Item>
                                    <DropdownMenu.Item
                                      onClick={() => onAddSubtaskRow(row)}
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
                                    {row.isStaged && (
                                      <DropdownMenu.Item
                                        onClick={() => onReturnStagedToInbox(row.id)}
                                        className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#38BDF8] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                                      >
                                        <ArrowUpToLine className="w-3.5 h-3.5 text-[#38BDF8]" />
                                        <span>Return to Brain Dump</span>
                                      </DropdownMenu.Item>
                                    )}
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
                          );
                        })
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
