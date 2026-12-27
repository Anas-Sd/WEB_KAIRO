"use client";

import React, { useState, useRef } from "react";
import { motion } from "framer-motion";
import {
  Check,
  MoreVertical,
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
  CornerDownRight,
  ChevronDown,
  ListTree,
  PanelRight,
  Lock,
  Unlock,
  Share2,
} from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { GotoTarget, ListItem } from "@/types";
import { renderListIcon } from "./ListIconPicker";
import { CopyButton } from "./CopyButton";
import { GotoQuickButton } from "./GotoQuickButton";
import { useAuthStore } from "@/store/useAuthStore";
import { useListStore } from "@/store/useListStore";
import { processImageFiles } from "@/lib/imageUtils";

export interface ParentListItemCardProps {
  item: ListItem;
  totalSubtasks: number;
  completedSubtasks: number;
  directSubtasks?: number;
  breadcrumbPath?: string[] | null;
  onNavigateToLocation?: () => void;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: () => void;
  isExpanded?: boolean;
  onToggleExpand?: (itemId: string) => void;
  onToggleSublistStyle?: (item: ListItem) => void;
  isLocked?: boolean;
  hasPin?: boolean;
  onLockAction?: (item: ListItem, action: "SET_PIN" | "UNLOCK" | "LOCK_NOW" | "REMOVE_PIN") => void;
  onShareItem?: (item: ListItem) => void;
  renderInlineChildren?: () => React.ReactNode;
  onToggleCompletion: (itemId: string) => void;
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
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}

export function ParentListItemCard({
  item,
  totalSubtasks,
  completedSubtasks,
  directSubtasks,
  breadcrumbPath,
  onNavigateToLocation,
  isSelectionMode = false,
  isSelected = false,
  onToggleSelect,
  isExpanded = false,
  onToggleExpand,
  onToggleSublistStyle,
  isLocked = false,
  hasPin = false,
  onLockAction,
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
}: ParentListItemCardProps) {
  const [isAnimating, setIsAnimating] = useState(false);
  const [localCompleted, setLocalCompleted] = useState(item.isCompleted);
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

  React.useEffect(() => {
    setLocalCompleted(item.isCompleted);
  }, [item.isCompleted]);

  const percentage =
    totalSubtasks > 0 ? Math.round((completedSubtasks * 100) / totalSubtasks) : 0;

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

  const isInlineStyle = (item.sublistStyle || "PAGE") === "INLINE";

  const handleCardClick = () => {
    if (isSelectionMode && onToggleSelect) {
      onToggleSelect();
      return;
    }
    if (isLocked && onLockAction) {
      onLockAction(item, "UNLOCK");
      return;
    }
    if (isInlineStyle && !breadcrumbPath && onToggleExpand) {
      onToggleExpand(item.id);
      return;
    }
    onDrillDown(item);
  };

  return (
    <div
      onClick={handleCardClick}
      className={`group relative p-3.5 rounded-2xl transition-all duration-150 select-none cursor-pointer ${
        isSelected
          ? "bg-[#1C1C20] border border-[#C5C0FF] shadow-lg shadow-[#C5C0FF]/5"
          : isLocked
          ? "bg-[#161619] hover:bg-[#1A1A1E] border border-[#5A45FF]/35 hover:border-[#5A45FF]/70 shadow-sm"
          : "bg-[#161619] hover:bg-[#1A1A1E] border border-[#1C1C20] hover:border-[#474556]/50 shadow-sm"
      }`}
    >
      {/* Top Header Row: Drag Handle, Checkbox, Icon Box, Title & Counts, 3-dots Menu */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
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
            <div className="flex flex-col items-center gap-0.5 shrink-0">
              <button
                type="button"
                {...dragHandleProps}
                onClick={(e) => e.stopPropagation()}
                style={{ touchAction: "none" }}
                className="cursor-grab active:cursor-grabbing text-[#918EA2] hover:text-white p-0.5 opacity-50 hover:opacity-100 transition-opacity"
                title="Drag to reorder"
              >
                <GripVertical className="w-4 h-4" />
              </button>
              {(directSubtasks ?? totalSubtasks) > 0 && (
                <div
                  className="flex items-center gap-0.5 text-[10px] font-bold text-[#C5C0FF] leading-none select-none"
                  title={`${directSubtasks ?? totalSubtasks} direct subtask${(directSubtasks ?? totalSubtasks) === 1 ? "" : "s"}`}
                >
                  <CornerDownRight className="w-2.5 h-2.5 shrink-0" />
                  <span>{directSubtasks ?? totalSubtasks}</span>
                </div>
              )}
            </div>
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

          {/* 40x40 Icon in Squircle */}
          <div className="relative w-10 h-10 rounded-xl bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] text-xl shrink-0 shadow-inner">
            {renderListIcon(item.iconName || "list", "w-5 h-5")}
            {isLocked && (
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#5A45FF] flex items-center justify-center text-white shadow">
                <Lock className="w-2.5 h-2.5" />
              </span>
            )}
          </div>

          {/* Title & Subtasks completed count */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h3
                className={`text-sm font-bold tracking-wide truncate transition-all duration-200 ${
                  localCompleted
                    ? "line-through text-[#918EA2]/60"
                    : "text-[#E3E1EC] group-hover:text-white"
                }`}
              >
                {item.title}
              </h3>
              {isLocked && <Lock className="w-3 h-3 text-[#C5C0FF] shrink-0" />}
            </div>
            <p className="text-xs text-[#918EA2] mt-0.5 font-normal flex items-center gap-1.5 flex-wrap">
              {isLocked ? (
                <span className="text-[#C5C0FF] font-medium">Locked with PIN</span>
              ) : (
                <>
                  <span>
                    {completedSubtasks}/{totalSubtasks} completed · {percentage}%
                  </span>
                  {isInlineStyle && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#5A45FF]/15 border border-[#5A45FF]/25 text-[10px] font-semibold text-[#C5C0FF]">
                      <ListTree className="w-2.5 h-2.5" />
                      Inline
                    </span>
                  )}
                </>
              )}
            </p>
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
          </div>
        </div>

        {/* Inline Expand Toggle + Copy + 3-dots Menu Button */}
        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          {isInlineStyle && !isLocked && !breadcrumbPath && onToggleExpand && (
            <button
              type="button"
              onClick={() => onToggleExpand(item.id)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isExpanded
                  ? "text-[#C5C0FF] bg-[#5A45FF]/15"
                  : "text-[#918EA2] hover:text-white hover:bg-[#252529]"
              }`}
              title={isExpanded ? "Collapse inline items" : "Expand inline items"}
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  isExpanded ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
          <CopyButton text={item.title} label="Copy item title" />
          {!isLocked && onJumpGoto && (
            <GotoQuickButton
              gotos={item.gotos}
              onJump={onJumpGoto}
              onManage={onOpenGoto ? () => onOpenGoto(item) : undefined}
            />
          )}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={handleAttachImages}
            className="hidden"
          />

          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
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
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none transition-colors"
                >
                  <Info className="w-3.5 h-3.5 text-[#C5C0FF]" />
                  <span>Details</span>
                </DropdownMenu.Item>
                {onShareItem && (
                  <DropdownMenu.Item
                    onClick={() => onShareItem(item)}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#68DBA9] rounded-lg cursor-pointer outline-none transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#68DBA9]" />
                    <span>Share Link</span>
                  </DropdownMenu.Item>
                )}
                {onLockAction && (
                  isLocked ? (
                    <DropdownMenu.Item
                      onClick={() => onLockAction(item, "UNLOCK")}
                      className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#68DBA9] rounded-lg cursor-pointer outline-none transition-colors"
                    >
                      <Unlock className="w-3.5 h-3.5 text-[#68DBA9]" />
                      <span>Unlock Folder</span>
                    </DropdownMenu.Item>
                  ) : hasPin ? (
                    <>
                      <DropdownMenu.Item
                        onClick={() => onLockAction(item, "LOCK_NOW")}
                        className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#FFB77D] rounded-lg cursor-pointer outline-none transition-colors"
                      >
                        <Lock className="w-3.5 h-3.5 text-[#FFB77D]" />
                        <span>Lock Now</span>
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        onClick={() => onLockAction(item, "REMOVE_PIN")}
                        className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#FFB4AB] rounded-lg cursor-pointer outline-none transition-colors"
                      >
                        <Unlock className="w-3.5 h-3.5 text-[#FFB4AB]" />
                        <span>Unlock Permanently</span>
                      </DropdownMenu.Item>
                    </>
                  ) : (
                    <DropdownMenu.Item
                      onClick={() => onLockAction(item, "SET_PIN")}
                      className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#C5C0FF]" />
                      <span>Lock Folder</span>
                    </DropdownMenu.Item>
                  )
                )}
                {!isLocked && (
                  <>
                    <DropdownMenu.Item
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none transition-colors"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#C5C0FF]" />
                      <span>Attach Images</span>
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      onClick={() => onAddSubtasks(item)}
                      className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#68DBA9] rounded-lg cursor-pointer outline-none transition-colors"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-[#68DBA9]" />
                      <span>Add Subtask</span>
                    </DropdownMenu.Item>
                  </>
                )}
                <DropdownMenu.Item
                  onClick={() => onAdjustParent(item)}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#FFB77D] rounded-lg cursor-pointer outline-none transition-colors"
                >
                  <FolderTree className="w-3.5 h-3.5 text-[#FFB77D]" />
                  <span>Adjust Parent</span>
                </DropdownMenu.Item>
                {onCopyItem && !isLocked && (
                  <DropdownMenu.Item
                    onClick={() => onCopyItem(item)}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#38BDF8] rounded-lg cursor-pointer outline-none transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Copy to...</span>
                  </DropdownMenu.Item>
                )}
                {onDuplicateItem && !isLocked && (
                  <DropdownMenu.Item
                    onClick={() => onDuplicateItem(item)}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#A78BFA] rounded-lg cursor-pointer outline-none transition-colors"
                  >
                    <CopyPlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>Duplicate</span>
                  </DropdownMenu.Item>
                )}
                {onOpenGoto && !isLocked && (
                  <DropdownMenu.Item
                    onClick={() => onOpenGoto(item)}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#38BDF8] rounded-lg cursor-pointer outline-none transition-colors"
                  >
                    <CornerUpRight className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Goto{item.gotos && item.gotos.length > 0 ? ` (${item.gotos.length})` : ""}</span>
                  </DropdownMenu.Item>
                )}
                <DropdownMenu.Item
                  onClick={() => onEditItem(item)}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                >
                  <Edit2 className="w-3.5 h-3.5 text-[#C5C0FF]" />
                  <span>Edit Item</span>
                </DropdownMenu.Item>
                {onToggleSublistStyle && !isLocked && (
                  <DropdownMenu.Item
                    onClick={() => onToggleSublistStyle(item)}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                  >
                    {isInlineStyle ? (
                      <>
                        <PanelRight className="w-3.5 h-3.5 text-[#C5C0FF]" />
                        <span>Switch to Page View</span>
                      </>
                    ) : (
                      <>
                        <ListTree className="w-3.5 h-3.5 text-[#C5C0FF]" />
                        <span>Switch to Inline Expand</span>
                      </>
                    )}
                  </DropdownMenu.Item>
                )}
                {!isLocked && (
                  <>
                    <DropdownMenu.Separator className="h-px bg-[#252529] my-1" />
                    <DropdownMenu.Item
                      onClick={() => onDeleteItem(item)}
                      className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#FFB4AB] hover:bg-[#93000A]/30 rounded-lg cursor-pointer outline-none transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#FFB4AB]" />
                      <span>Delete</span>
                    </DropdownMenu.Item>
                  </>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      {isInlineStyle && isExpanded && !isLocked && !breadcrumbPath && renderInlineChildren && (
        <div
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="mt-3 pt-3 border-t border-[#252529]/80 pl-3 sm:pl-4 border-l-2 border-l-[#5A45FF]/40 cursor-default"
        >
          {renderInlineChildren()}
        </div>
      )}
    </div>
  );
}
