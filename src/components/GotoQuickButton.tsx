"use client";

import React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { CornerUpRight, Lock, Settings2, FolderTree } from "lucide-react";
import { GotoTarget, ListItem, TaskList } from "@/types";
import { useListStore } from "@/store/useListStore";
import { renderListIcon } from "./ListIconPicker";

export function resolveGotoLabel(
  goto: GotoTarget,
  lists: TaskList[],
  items: ListItem[]
): { title: string; subtitle: string | null; iconName: string; exists: boolean } {
  const targetList = lists.find((l) => l.id === goto.listId);
  if (goto.type === "LIST") {
    return {
      title: targetList?.name || "Deleted List",
      subtitle: null,
      iconName: targetList?.iconName || "list",
      exists: Boolean(targetList),
    };
  }
  const targetItem = items.find((i) => i.id === goto.targetId);
  if (!targetItem) {
    return {
      title: "Deleted Item",
      subtitle: targetList?.name || null,
      iconName: "list",
      exists: false,
    };
  }
  const itemMap = new Map(items.filter((i) => i.listId === targetItem.listId).map((i) => [i.id, i]));
  const chain: string[] = [];
  let curr = targetItem.parentId;
  const visited = new Set<string>();
  while (curr && !visited.has(curr)) {
    visited.add(curr);
    const parent = itemMap.get(curr);
    if (!parent) break;
    chain.unshift(parent.title);
    curr = parent.parentId;
  }
  const pathParts = [targetList?.name, ...chain].filter(Boolean) as string[];
  return {
    title: targetItem.title,
    subtitle: pathParts.length > 0 ? pathParts.join(" › ") : null,
    iconName: targetItem.iconName || "list",
    exists: true,
  };
}

interface GotoQuickButtonProps {
  gotos?: GotoTarget[];
  onJump: (goto: GotoTarget) => void;
  onManage?: () => void;
}

export function GotoQuickButton({ gotos, onJump, onManage }: GotoQuickButtonProps) {
  const { lists, items, isListLocked, isItemOrAncestorLocked } = useListStore();

  if (!gotos || gotos.length === 0) return null;

  if (gotos.length === 1) {
    const info = resolveGotoLabel(gotos[0], lists, items);
    const tooltip = info.subtitle
      ? `Goto: ${info.subtitle} › ${info.title}`
      : `Goto: ${info.title}`;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onJump(gotos[0]);
        }}
        className="p-1.5 rounded-lg text-[#38BDF8] hover:text-white hover:bg-[#38BDF8]/15 transition-colors cursor-pointer shrink-0"
        title={tooltip}
      >
        <CornerUpRight className="w-3.5 h-3.5" />
      </button>
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className="relative p-1.5 rounded-lg text-[#38BDF8] hover:text-white hover:bg-[#38BDF8]/15 transition-colors cursor-pointer shrink-0"
          title={`Goto (${gotos.length} destinations)`}
        >
          <CornerUpRight className="w-3.5 h-3.5" />
          <span className="absolute -top-0.5 -right-0.5 min-w-[13px] h-[13px] px-0.5 rounded-full bg-[#38BDF8] text-[#09090B] text-[9px] font-bold flex items-center justify-center leading-none">
            {gotos.length}
          </span>
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          onClick={(e) => e.stopPropagation()}
          className="z-50 min-w-[220px] max-w-[300px] bg-[#1C1C20] border border-[#474556]/40 rounded-xl p-1 shadow-2xl text-xs"
        >
          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#918EA2]">
            Goto Locations ({gotos.length})
          </div>
          {gotos.map((g) => {
            const info = resolveGotoLabel(g, lists, items);
            const locked =
              g.type === "LIST"
                ? isListLocked(g.targetId)
                : isItemOrAncestorLocked(g.targetId);
            return (
              <DropdownMenu.Item
                key={`${g.type}_${g.targetId}`}
                onClick={() => onJump(g)}
                className="flex items-start gap-2 px-2.5 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <div className="mt-0.5 text-[#38BDF8] shrink-0">
                  {renderListIcon(info.iconName, "w-3.5 h-3.5")}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium truncate">{info.title}</span>
                    {locked && <Lock className="w-3 h-3 text-[#FFB77D] shrink-0" />}
                  </div>
                  {info.subtitle && (
                    <div className="flex items-center gap-1 text-[10px] text-[#918EA2] truncate mt-0.5">
                      <FolderTree className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{info.subtitle}</span>
                    </div>
                  )}
                </div>
              </DropdownMenu.Item>
            );
          })}
          {onManage && (
            <>
              <DropdownMenu.Separator className="h-px bg-[#252529] my-1" />
              <DropdownMenu.Item
                onClick={onManage}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[#918EA2] hover:text-white hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span>Manage Goto Links...</span>
              </DropdownMenu.Item>
            </>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
