"use client";

import React, { useState, useRef } from "react";
import { motion } from "framer-motion";
import {
  Check,
  ChevronRight,
  MoreVertical,
  Calendar,
  Info,
  Edit2,
  PlusCircle,
  FolderTree,
  Copy,
  CopyPlus,
  CornerUpRight,
  Trash2,
  GripVertical,
  Image as ImageIcon,
} from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { GotoTarget, ListItem } from "@/types";
import { renderListIcon } from "./ListIconPicker";
import { ParentListItemCard } from "./ParentListItemCard";
import { CopyButton } from "./CopyButton";
import { GotoQuickButton } from "./GotoQuickButton";
import { useAuthStore } from "@/store/useAuthStore";
import { useListStore } from "@/store/useListStore";
import { processImageFiles } from "@/lib/imageUtils";

export interface ListItemRowProps {
  item: ListItem;
  subtaskStats?: { total: number; completed: number; directTotal?: number };
  breadcrumbPath?: string[] | null;
  onNavigateToLocation?: () => void;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  parentTitle?: string | null;
  onToggleSelect?: () => void;
  expandedInlineIds?: Set<string>;
  onToggleInlineExpand?: (itemId: string) => void;
  onToggleSublistStyle?: (item: ListItem) => void;
  isItemDirectlyLocked?: (itemId: string) => boolean;
  hasItemPin?: (itemId: string) => boolean;
  onLockItemAction?: (item: ListItem, action: "SET_PIN" | "UNLOCK" | "LOCK_NOW" | "REMOVE_PIN") => void;
  onShareItem?: (item: ListItem) => void;
  renderInlineChildren?: (parentItem: ListItem) => React.ReactNode;
  onToggleCompletion: (itemId: string) => void;
  onDrillDown?: (item: ListItem) => void;
  onShowDetails: (item: ListItem) => void;
  onEditItem: (item: ListItem) => void;
  onAddSubtasks: (parentItem: ListItem) => void;
  onAdjustParent: (item: ListItem) => void;
  onCopyItem?: (item: ListItem) => void;
  onDuplicateItem?: (item: ListItem) => void;
  onOpenGoto?: (item: ListItem) => void;
  onJumpGoto?: (goto: GotoTarget) => void;
  onDeleteItem: (item: ListItem) => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}

export function ListItemRow({
  item,
  subtaskStats,
  breadcrumbPath,
  onNavigateToLocation,
  isSelectionMode = false,
  isSelected = false,
  parentTitle,
  onToggleSelect,
  expandedInlineIds,
  onToggleInlineExpand,
  onToggleSublistStyle,
  isItemDirectlyLocked,
  hasItemPin,
  onLockItemAction,
  onShareItem,
  renderInlineChildren,
  onToggleCompletion,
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
  dragHandleProps,
}: ListItemRowProps) {
  const [isAnimating, setIsAnimating] = useState(false);
  const [localCompleted, setLocalCompleted] = useState(item.isCompleted);

  React.useEffect(() => {
    setLocalCompleted(item.isCompleted);
  }, [item.isCompleted]);

  const hasSubtasks = !!(subtaskStats && subtaskStats.total > 0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const userCode = useAuthStore((s) => s.user?.code) || item.userCode;
  const { attachImagesToItem } = useListStore();

  const handleAttachImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const newImages = await processImageFiles(files);
    if (newImages.length > 0 && userCode) {
      await attachImagesToItem(userCode, item.id, newImages);
    }
    e.target.value = "";
  };

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSelectionMode && onToggleSelect) {
      onToggleSelect();
      return;
    }
    const next = !localCompleted;
    setLocalCompleted(next);
    setIsAnimating(true);
    setTimeout(() => {
      onToggleCompletion(item.id);
      setIsAnimating(false);
    }, 300);
  };

  const handleTitleClick = () => {
    if (isSelectionMode && onToggleSelect) {
      onToggleSelect();
      return;
    }
    if (hasSubtasks && onDrillDown) {
      onDrillDown(item);
    } else {
      onShowDetails(item);
    }
  };

  if (hasSubtasks) {
    return (
      <ParentListItemCard
        item={item}
        totalSubtasks={subtaskStats?.total || 0}
        completedSubtasks={subtaskStats?.completed || 0}
        directSubtasks={subtaskStats?.directTotal ?? subtaskStats?.total ?? 0}
        breadcrumbPath={breadcrumbPath}
        onNavigateToLocation={onNavigateToLocation}
        isSelectionMode={isSelectionMode}
        isSelected={isSelected}
        onToggleSelect={onToggleSelect}
        isExpanded={expandedInlineIds?.has(item.id) ?? false}
        onToggleExpand={onToggleInlineExpand}
        onToggleSublistStyle={onToggleSublistStyle}
        isLocked={isItemDirectlyLocked?.(item.id) ?? false}
        hasPin={hasItemPin?.(item.id) ?? false}
        onLockAction={onLockItemAction}
        onShareItem={onShareItem}
        renderInlineChildren={
          renderInlineChildren ? () => renderInlineChildren(item) : undefined
        }
        onToggleCompletion={onToggleCompletion}
        onDrillDown={() => onDrillDown?.(item)}
        onShowDetails={onShowDetails}
        onEditItem={onEditItem}
        onAddSubtasks={onAddSubtasks}
        onAdjustParent={onAdjustParent}
        onCopyItem={onCopyItem}
        onDuplicateItem={onDuplicateItem}
        onOpenGoto={onOpenGoto}
        onJumpGoto={onJumpGoto}
        onDeleteItem={onDeleteItem}
        dragHandleProps={dragHandleProps}
      />
    );
  }

  return (
    <div
      className={`group relative flex items-center justify-between p-3 rounded-2xl transition-all duration-150 select-none ${
        isSelected
          ? "bg-[#1C1C20] border border-[#C5C0FF]"
          : "bg-[#161619] hover:bg-[#1A1A1E] border border-[#1C1C20] hover:border-[#474556]/50"
      }`}
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {/* Drag Handle or Selection Checkbox */}
        {isSelectionMode ? (
          <div
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.();
            }}
            className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
              isSelected
                ? "bg-[#5A45FF] border-[#5A45FF] text-white"
                : "border-[#918EA2] bg-transparent"
            }`}
          >
            {isSelected && <Check className="w-3.5 h-3.5" />}
          </div>
        ) : (
          <button
            type="button"
            {...dragHandleProps}
            onClick={(e) => e.stopPropagation()}
            style={{ touchAction: "none" }}
            className="cursor-grab active:cursor-grabbing text-[#918EA2] hover:text-white p-0.5 opacity-50 hover:opacity-100 transition-opacity shrink-0"
            title="Drag to reorder"
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}

        {/* Squircle Checkbox */}
        {!isSelectionMode && (
          <motion.button
            type="button"
            onClick={handleCheckboxClick}
            animate={isAnimating ? { scale: [1, 1.35, 0.9, 1] } : { scale: 1 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className={`w-5 h-5 rounded-[8px] flex items-center justify-center border transition-all shrink-0 cursor-pointer ${
              localCompleted
                ? "bg-[#5A45FF] border-[#5A45FF] shadow-sm shadow-[#5A45FF]/30"
                : "bg-transparent border-white/45 hover:border-white/80"
            }`}
            title={localCompleted ? "Mark incomplete" : "Mark complete"}
          >
            {localCompleted && (
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 25 }}
              >
                <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </motion.div>
            )}
          </motion.button>
        )}

        {/* Title, Notes, Badges */}
        <div onClick={handleTitleClick} className="flex-1 min-w-0 cursor-pointer">
          <div className="flex items-center gap-2">
            <span
              className={`text-sm truncate transition-all duration-200 font-medium ${
                localCompleted
                  ? "line-through text-[#918EA2]/60"
                  : "text-[#E3E1EC] hover:text-white"
              }`}
            >
              {item.title}
            </span>
          </div>

          {/* Breadcrumb path below title */}
          {breadcrumbPath && breadcrumbPath.length > 0 && (
            <div
              onClick={(e) => {
                if (onNavigateToLocation) {
                  e.stopPropagation();
                  onNavigateToLocation();
                }
              }}
              className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-[#C5C0FF] bg-[#C5C0FF]/10 border border-[#C5C0FF]/20 px-2 py-0.5 rounded-md w-fit hover:bg-[#C5C0FF]/20 transition-colors"
              title={breadcrumbPath.join("  ›  ")}
            >
              <FolderTree className="w-3 h-3 text-[#C5C0FF] shrink-0" />
              <span className="truncate max-w-[260px]">
                {breadcrumbPath.join("  ›  ")}
              </span>
            </div>
          )}

          {/* Subtitle row: Notes snippet & Target date & Image attachments */}
          {(item.notes || item.targetDate || (item.images && item.images.length > 0)) && (
            <div className="flex items-center gap-2.5 mt-0.5 text-[11px] text-[#918EA2] truncate">
              {item.notes && (
                <span className="truncate max-w-[240px] text-[#918EA2]/80">
                  {item.notes}
                </span>
              )}
              {item.targetDate && (
                <span className="inline-flex items-center gap-1 text-[#C5C0FF] shrink-0">
                  <Calendar className="w-3 h-3" />
                  {item.targetDate}
                </span>
              )}
              {item.images && item.images.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] text-[#C5C0FF] bg-[#5A45FF]/15 border border-[#5A45FF]/30 px-1.5 py-0.5 rounded-md shrink-0">
                  <ImageIcon className="w-2.5 h-2.5" />
                  <span>{item.images.length}</span>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right controls: Subtask drill-down indicator & 3-dots Menu */}
      <div className="flex items-center gap-1.5 ml-2 shrink-0">
        {/* If has subtasks, show clickable drill-down button */}
        {hasSubtasks && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDrillDown?.(item);
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#252529]/60 hover:bg-[#252529] border border-[#474556]/40 text-[#C5C0FF] text-xs font-semibold transition-colors cursor-pointer"
            title={`View ${subtaskStats?.total} subtasks`}
          >
            <span>
              {subtaskStats?.completed}/{subtaskStats?.total}
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-[#C5C0FF]" />
          </button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*"
          onChange={handleAttachImages}
          className="hidden"
        />

        <CopyButton text={item.title} label="Copy item title" />
        {onJumpGoto && (
          <GotoQuickButton
            gotos={item.gotos}
            onJump={onJumpGoto}
            onManage={onOpenGoto ? () => onOpenGoto(item) : undefined}
          />
        )}

        {/* 3-dots Menu */}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              className="p-1.5 rounded-lg text-[#918EA2] hover:text-white hover:bg-[#252529] transition-colors cursor-pointer"
              title="More options"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={4}
              className="z-50 min-w-[160px] bg-[#1C1C20] border border-[#474556]/40 rounded-xl p-1 shadow-2xl text-xs"
            >
              <DropdownMenu.Item
                onClick={() => onShowDetails(item)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <Info className="w-3.5 h-3.5 text-[#C5C0FF]" />
                <span>Details</span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onClick={() => onEditItem(item)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <Edit2 className="w-3.5 h-3.5 text-[#68DBA9]" />
                <span>Edit</span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#C5C0FF]" />
                <span>Attach Images</span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onClick={() => onAddSubtasks(item)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <PlusCircle className="w-3.5 h-3.5 text-[#FFB77D]" />
                <span>Add Subtasks</span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onClick={() => onAdjustParent(item)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <FolderTree className="w-3.5 h-3.5 text-[#918EA2]" />
                <span>Adjust Parent</span>
              </DropdownMenu.Item>

              {onCopyItem && (
                <DropdownMenu.Item
                  onClick={() => onCopyItem(item)}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#38BDF8] rounded-lg cursor-pointer outline-none"
                >
                  <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Copy to...</span>
                </DropdownMenu.Item>
              )}

              {onDuplicateItem && (
                <DropdownMenu.Item
                  onClick={() => onDuplicateItem(item)}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#A78BFA] rounded-lg cursor-pointer outline-none"
                >
                  <CopyPlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>Duplicate</span>
                </DropdownMenu.Item>
              )}

              {onOpenGoto && (
                <DropdownMenu.Item
                  onClick={() => onOpenGoto(item)}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#38BDF8] rounded-lg cursor-pointer outline-none"
                >
                  <CornerUpRight className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Goto{item.gotos && item.gotos.length > 0 ? ` (${item.gotos.length})` : ""}</span>
                </DropdownMenu.Item>
              )}

              <DropdownMenu.Separator className="h-px bg-[#252529] my-1" />

              <DropdownMenu.Item
                onClick={() => onDeleteItem(item)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#FFB4AB] hover:bg-[#93000A]/30 rounded-lg cursor-pointer outline-none font-medium"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#FFB4AB]" />
                <span>Delete</span>
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </div>
  );
}
