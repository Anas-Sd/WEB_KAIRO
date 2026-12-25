"use client";

import React from "react";
import { MoreVertical, Edit2, Trash2, Info, GripVertical, Check, FolderTree, Lock, Unlock, CornerDownRight, Share2 } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { TaskList } from "@/types";
import { renderListIcon } from "./ListIconPicker";
import { CopyButton } from "./CopyButton";

interface ListCardProps {
  list: TaskList;
  totalItems: number;
  completedItems: number;
  directSubtasks?: number;
  isLocked?: boolean;
  onClick: () => void;
  onEdit: () => void;
  onAdjustParent?: () => void;
  onDelete: () => void;
  onShowDetails: () => void;
  onToggleLock: () => void;
  onShare?: () => void;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: () => void;
  dragHandleProps?: React.HTMLAttributes<HTMLButtonElement>;
}

export function ListCard({
  list,
  totalItems,
  completedItems,
  directSubtasks = 0,
  isLocked = false,
  onClick,
  onEdit,
  onAdjustParent,
  onDelete,
  onShowDetails,
  onToggleLock,
  onShare,
  isSelectionMode = false,
  isSelected = false,
  onToggleSelect,
  dragHandleProps,
}: ListCardProps) {
  const percent = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  return (
    <div
      onClick={onClick}
      className={`relative flex flex-col justify-between p-4 rounded-2xl bg-[#161619] border transition-all duration-200 cursor-pointer ${
        isSelected
          ? "border-[#C5C0FF] bg-[#1C1C20]"
          : isLocked
          ? "border-[#5A45FF]/30 hover:border-[#5A45FF]/60 hover:bg-[#1A1A1E]"
          : "border-[#474556]/20 hover:border-[#474556]/50 hover:bg-[#1A1A1E]"
      }`}
    >
      {/* Top row: Icon, Name, and Menu */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Selection Checkbox or Drag Handle */}
          {isSelectionMode ? (
            <div
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect?.();
              }}
              className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors shrink-0 ${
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
                className="cursor-grab active:cursor-grabbing text-[#918EA2] hover:text-white p-0.5 opacity-60 hover:opacity-100 transition-opacity"
                title="Drag to reorder"
              >
                <GripVertical className="w-4 h-4" />
              </button>
              {directSubtasks > 0 && (
                <div
                  className="flex items-center gap-0.5 text-[10px] font-bold text-[#C5C0FF] leading-none select-none"
                  title={`${directSubtasks} direct item${directSubtasks === 1 ? "" : "s"}`}
                >
                  <CornerDownRight className="w-2.5 h-2.5 shrink-0" />
                  <span>{directSubtasks}</span>
                </div>
              )}
            </div>
          )}

          {/* Icon badge */}
          <div className="relative w-9 h-9 rounded-xl bg-[#252529] border border-[#474556]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
            {renderListIcon(list.iconName, "w-4 h-4")}
            {isLocked && (
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#5A45FF] flex items-center justify-center text-white shadow">
                <Lock className="w-2.5 h-2.5" />
              </span>
            )}
          </div>

          <div className="truncate">
            <div className="flex items-center gap-1.5 truncate">
              <h3 className="text-sm font-bold text-white truncate">{list.name}</h3>
              {isLocked && <Lock className="w-3 h-3 text-[#C5C0FF] shrink-0" />}
            </div>
            <span className="text-[11px] text-[#918EA2]">
              {isLocked
                ? "Locked with PIN"
                : totalItems === 0
                ? "No items yet"
                : `${completedItems}/${totalItems} completed · ${percent}%`}
            </span>
          </div>
        </div>

        {/* Copy Button + 3-dots Menu */}
        <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
          <CopyButton text={list.name} label="Copy list name" />
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                onClick={(e) => e.stopPropagation()}
                className="p-1 rounded-lg text-[#918EA2] hover:text-white hover:bg-[#252529] transition-colors"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
            </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={4}
              onClick={(e) => e.stopPropagation()}
              className="z-50 min-w-[150px] bg-[#1C1C20] border border-[#474556]/40 rounded-xl p-1 shadow-2xl"
            >
              <DropdownMenu.Item
                onClick={onShowDetails}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <Info className="w-3.5 h-3.5 text-[#918EA2]" />
                <span>Details</span>
              </DropdownMenu.Item>

              <DropdownMenu.Item
                onClick={onToggleLock}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                {isLocked ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-[#68DBA9]" />
                    <span>Unlock List</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[#C5C0FF]" />
                    <span>Lock List</span>
                  </>
                )}
              </DropdownMenu.Item>

              {onShare && (
                <DropdownMenu.Item
                  onClick={onShare}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#68DBA9] rounded-lg cursor-pointer outline-none"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#68DBA9]" />
                  <span>Share Link</span>
                </DropdownMenu.Item>
              )}

              <DropdownMenu.Item
                onClick={onEdit}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <Edit2 className="w-3.5 h-3.5 text-[#918EA2]" />
                <span>Edit List</span>
              </DropdownMenu.Item>
              {onAdjustParent && (
                <DropdownMenu.Item
                  onClick={onAdjustParent}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                >
                  <FolderTree className="w-3.5 h-3.5 text-[#C5C0FF]" />
                  <span>Adjust Parent</span>
                </DropdownMenu.Item>
              )}
              {!isLocked && (
                <>
                  <DropdownMenu.Separator className="h-px bg-[#252529] my-1" />
                  <DropdownMenu.Item
                    onClick={onDelete}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#FFB4AB] hover:bg-[#93000A]/30 rounded-lg cursor-pointer outline-none font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#FFB4AB]" />
                    <span>Delete List</span>
                  </DropdownMenu.Item>
                </>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        </div>
      </div>

    </div>
  );
}
