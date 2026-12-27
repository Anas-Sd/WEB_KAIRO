"use client";

import React, { useState, useMemo, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, CornerUpRight, Search, Check, Lock, FolderTree } from "lucide-react";
import { GotoTarget, ListItem, TaskList } from "@/types";
import { renderListIcon } from "./ListIconPicker";
import { resolveGotoLabel } from "./GotoQuickButton";

interface GotoManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ListItem | null;
  allLists: TaskList[];
  allItems: ListItem[];
  isListLocked?: (listId: string) => boolean;
  isItemOrAncestorLocked?: (itemId: string) => boolean;
  onSave: (gotos: GotoTarget[]) => Promise<void>;
}

export function GotoManagerDialog({
  open,
  onOpenChange,
  item,
  allLists,
  allItems,
  isListLocked,
  isItemOrAncestorLocked,
  onSave,
}: GotoManagerDialogProps) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<GotoTarget[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && item) {
      setSearch("");
      setSelected(item.gotos ? [...item.gotos] : []);
    }
  }, [open, item]);

  const listMap = useMemo(() => new Map(allLists.map((l) => [l.id, l])), [allLists]);
  const itemsByList = useMemo(() => {
    const map = new Map<string, Map<string, ListItem>>();
    for (const it of allItems) {
      if (!map.has(it.listId)) map.set(it.listId, new Map());
      map.get(it.listId)!.set(it.id, it);
    }
    return map;
  }, [allItems]);

  const getPathString = (it: ListItem) => {
    const listName = listMap.get(it.listId)?.name || "List";
    const byId = itemsByList.get(it.listId);
    const chain: string[] = [];
    let curr = it.parentId;
    const visited = new Set<string>();
    while (curr && !visited.has(curr)) {
      visited.add(curr);
      const p = byId?.get(curr);
      if (!p) break;
      chain.unshift(p.title);
      curr = p.parentId;
    }
    return [listName, ...chain].join(" › ");
  };

  const q = search.trim().toLowerCase();

  const filteredLists = useMemo(() => {
    if (!q) return allLists;
    return allLists.filter((l) => l.name.toLowerCase().includes(q));
  }, [allLists, q]);

  const filteredItems = useMemo(() => {
    const candidates = allItems.filter((i) => !item || i.id !== item.id);
    if (!q) return candidates.slice(0, 60);
    return candidates
      .filter((i) => {
        const path = getPathString(i).toLowerCase();
        return i.title.toLowerCase().includes(q) || path.includes(q);
      })
      .slice(0, 80);
  }, [allItems, item, q, listMap, itemsByList]);

  const isSelected = (type: "LIST" | "ITEM", targetId: string) =>
    selected.some((g) => g.type === type && g.targetId === targetId);

  const toggleTarget = (type: "LIST" | "ITEM", targetId: string, listId: string) => {
    setSelected((prev) => {
      const exists = prev.some((g) => g.type === type && g.targetId === targetId);
      if (exists) {
        return prev.filter((g) => !(g.type === type && g.targetId === targetId));
      }
      return [
        ...prev,
        {
          id: crypto.randomUUID(),
          type,
          targetId,
          listId,
        },
      ];
    });
  };

  const handleConfirm = async () => {
    setSaving(true);
    try {
      await onSave(selected);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  if (!item) return null;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm animate-in fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-5 shadow-2xl focus:outline-none max-h-[85vh] flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[#38BDF8] shrink-0">
                <CornerUpRight className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <Dialog.Title className="text-sm font-bold text-white">
                  Goto Locations
                </Dialog.Title>
                <p className="text-[11px] text-[#918EA2] truncate">
                  For &ldquo;{item.title}&rdquo;
                </p>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1.5 rounded-lg text-[#918EA2] hover:text-white hover:bg-[#161619]"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          {selected.length > 0 && (
            <div className="mt-3 p-2.5 rounded-xl bg-[#111114] border border-[#1C1C20] space-y-1.5 shrink-0 max-h-32 overflow-y-auto">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                Selected ({selected.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selected.map((g) => {
                  const info = resolveGotoLabel(g, allLists, allItems);
                  return (
                    <span
                      key={`${g.type}_${g.targetId}`}
                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#38BDF8]/15 border border-[#38BDF8]/30 text-[11px] text-[#E3E1EC] max-w-full"
                    >
                      <span className="truncate max-w-[200px]">
                        {info.subtitle ? `${info.subtitle} › ${info.title}` : info.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleTarget(g.type, g.targetId, g.listId)}
                        className="text-[#918EA2] hover:text-white shrink-0"
                        title="Remove"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search box */}
          <div className="relative mt-3 shrink-0">
            <Search className="w-3.5 h-3.5 text-[#918EA2] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search lists or items..."
              className="w-full bg-[#111114] border border-[#1C1C20] focus:border-[#38BDF8] rounded-xl pl-8 pr-8 py-2 text-xs text-[#E3E1EC] placeholder-[#918EA2] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#918EA2] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Scrollable picker */}
          <div className="mt-3 flex-1 overflow-y-auto space-y-3 pr-1">
            {filteredLists.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#918EA2] px-1">
                  Lists ({filteredLists.length})
                </div>
                {filteredLists.map((list) => {
                  const checked = isSelected("LIST", list.id);
                  const locked = isListLocked?.(list.id) ?? false;
                  return (
                    <button
                      key={`goto_list_${list.id}`}
                      type="button"
                      onClick={() => toggleTarget("LIST", list.id, list.id)}
                      className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                        checked
                          ? "bg-[#38BDF8]/10 border-[#38BDF8]/50 text-white"
                          : "bg-[#111114] border-[#1C1C20] hover:border-[#474556]/60 text-[#E3E1EC]"
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                          checked
                            ? "bg-[#38BDF8] border-[#38BDF8] text-[#09090B]"
                            : "border-[#474556]"
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <div className="text-[#C5C0FF] shrink-0">
                        {renderListIcon(list.iconName || "list", "w-4 h-4")}
                      </div>
                      <span className="flex-1 text-xs font-medium truncate">{list.name}</span>
                      {locked && <Lock className="w-3 h-3 text-[#FFB77D] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}

            {filteredItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#918EA2] px-1">
                  Items ({filteredItems.length})
                </div>
                {filteredItems.map((cand) => {
                  const checked = isSelected("ITEM", cand.id);
                  const locked = isItemOrAncestorLocked?.(cand.id) ?? false;
                  const path = getPathString(cand);
                  return (
                    <button
                      key={`goto_item_${cand.id}`}
                      type="button"
                      onClick={() => toggleTarget("ITEM", cand.id, cand.listId)}
                      className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                        checked
                          ? "bg-[#38BDF8]/10 border-[#38BDF8]/50 text-white"
                          : "bg-[#111114] border-[#1C1C20] hover:border-[#474556]/60 text-[#E3E1EC]"
                      }`}
                    >
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                          checked
                            ? "bg-[#38BDF8] border-[#38BDF8] text-[#09090B]"
                            : "border-[#474556]"
                        }`}
                      >
                        {checked && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium truncate">{cand.title}</span>
                          {locked && <Lock className="w-3 h-3 text-[#FFB77D] shrink-0" />}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-[#918EA2] truncate mt-0.5">
                          <FolderTree className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{path}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredLists.length === 0 && filteredItems.length === 0 && (
              <div className="py-8 text-center text-xs text-[#918EA2]">
                No matching lists or items
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 mt-3 border-t border-[#1C1C20] shrink-0">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-3.5 py-2 text-xs text-[#918EA2] hover:text-white rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirm}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#38BDF8] hover:bg-[#38BDF8]/90 text-[#09090B] transition-colors cursor-pointer"
            >
              {saving ? "Saving..." : `Save (${selected.length})`}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
