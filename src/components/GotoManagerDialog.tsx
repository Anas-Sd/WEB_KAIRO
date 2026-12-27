"use client";

import React, { useState, useMemo, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  CornerUpRight,
  Search,
  Check,
  Lock,
  FolderTree,
  ChevronRight,
  ArrowLeft,
  Plus,
} from "lucide-react";
import { GotoTarget, ListItem, TaskList } from "@/types";
import { renderListIcon } from "./ListIconPicker";
import { resolveGotoLabel } from "./GotoQuickButton";

type BrowseNode =
  | { kind: "LIST"; listId: string; title: string; iconName: string }
  | { kind: "ITEM"; itemId: string; listId: string; title: string; iconName: string };

interface GotoManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ListItem | null;
  allLists: TaskList[];
  allItems: ListItem[];
  isListLocked?: (listId: string) => boolean;
  isItemOrAncestorLocked?: (itemId: string) => boolean;
  onCreateRootList?: (name: string) => Promise<TaskList | null>;
  onCreateItemInScope?: (
    listId: string,
    parentId: string | null,
    title: string
  ) => Promise<ListItem | null>;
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
  onCreateRootList,
  onCreateItemInScope,
  onSave,
}: GotoManagerDialogProps) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<GotoTarget[]>([]);
  const [navStack, setNavStack] = useState<BrowseNode[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && item) {
      setSearch("");
      setNavStack([]);
      setNewTitle("");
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

  const childCountByList = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of allItems) {
      if (!it.parentId && (!item || it.id !== item.id)) {
        counts.set(it.listId, (counts.get(it.listId) || 0) + 1);
      }
    }
    return counts;
  }, [allItems, item]);

  const childCountByItem = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of allItems) {
      if (it.parentId && (!item || it.id !== item.id)) {
        counts.set(it.parentId, (counts.get(it.parentId) || 0) + 1);
      }
    }
    return counts;
  }, [allItems, item]);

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
  const isSearching = q.length > 0;
  const currentScope = navStack[navStack.length - 1] || null;

  // Items currently visible at current browse level (when not searching)
  const scopedItems = useMemo(() => {
    if (!currentScope) return [];
    const targetListId = currentScope.listId;
    const targetParentId = currentScope.kind === "ITEM" ? currentScope.itemId : null;
    return allItems
      .filter(
        (i) =>
          i.listId === targetListId &&
          (i.parentId || null) === targetParentId &&
          (!item || i.id !== item.id)
      )
      .sort((a, b) => (a.position - b.position) || (a.createdAt - b.createdAt));
  }, [allItems, currentScope, item]);

  // Search matches (only computed when search has query)
  const matchedLists = useMemo(() => {
    if (!isSearching) return [];
    return allLists.filter((l) => l.name.toLowerCase().includes(q));
  }, [allLists, isSearching, q]);

  const matchedItems = useMemo(() => {
    if (!isSearching) return [];
    return allItems
      .filter((i) => {
        if (item && i.id === item.id) return false;
        const path = getPathString(i).toLowerCase();
        return i.title.toLowerCase().includes(q) || path.includes(q);
      })
      .slice(0, 80);
  }, [allItems, item, isSearching, q, listMap, itemsByList]);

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

  const drillIntoList = (list: TaskList) => {
    setSearch("");
    setNewTitle("");
    setNavStack([{ kind: "LIST", listId: list.id, title: list.name, iconName: list.iconName || "list" }]);
  };

  const drillIntoItem = (targetItem: ListItem) => {
    const parentList = listMap.get(targetItem.listId);
    const byId = itemsByList.get(targetItem.listId);
    const chain: BrowseNode[] = [];
    if (parentList) {
      chain.push({
        kind: "LIST",
        listId: parentList.id,
        title: parentList.name,
        iconName: parentList.iconName || "list",
      });
    }
    const itemAncestors: BrowseNode[] = [];
    let curr: string | null | undefined = targetItem.parentId;
    const visited = new Set<string>([targetItem.id]);
    while (curr && !visited.has(curr)) {
      visited.add(curr);
      const p: ListItem | undefined = byId?.get(curr);
      if (!p) break;
      itemAncestors.unshift({
        kind: "ITEM",
        itemId: p.id,
        listId: p.listId,
        title: p.title,
        iconName: p.iconName || "list",
      });
      curr = p.parentId;
    }
    chain.push(...itemAncestors);
    chain.push({
      kind: "ITEM",
      itemId: targetItem.id,
      listId: targetItem.listId,
      title: targetItem.title,
      iconName: targetItem.iconName || "list",
    });
    setSearch("");
    setNewTitle("");
    setNavStack(chain);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      if (!currentScope) {
        if (onCreateRootList) {
          const created = await onCreateRootList(trimmed);
          if (created) {
            setNewTitle("");
            setSelected((prev) =>
              prev.some((g) => g.type === "LIST" && g.targetId === created.id)
                ? prev
                : [...prev, { id: crypto.randomUUID(), type: "LIST", targetId: created.id, listId: created.id }]
            );
          }
        }
      } else if (onCreateItemInScope) {
        const parentId = currentScope.kind === "ITEM" ? currentScope.itemId : null;
        const created = await onCreateItemInScope(currentScope.listId, parentId, trimmed);
        if (created) {
          setNewTitle("");
          setSelected((prev) =>
            prev.some((g) => g.type === "ITEM" && g.targetId === created.id)
              ? prev
              : [...prev, { id: crypto.randomUUID(), type: "ITEM", targetId: created.id, listId: created.listId }]
          );
        }
      }
    } finally {
      setCreating(false);
    }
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
          {/* Header */}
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

          {/* Selected locations strip */}
          {selected.length > 0 && (
            <div className="mt-3 p-2.5 rounded-xl bg-[#111114] border border-[#1C1C20] space-y-1.5 shrink-0 max-h-28 overflow-y-auto">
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

          {/* Breadcrumb navigation when inside a root list or parent item */}
          {!isSearching && navStack.length > 0 && (
            <div className="flex items-center gap-1.5 mt-2.5 pb-1 shrink-0 overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  setNewTitle("");
                  setNavStack((prev) => prev.slice(0, -1));
                }}
                className="p-1 rounded-lg bg-[#161619] hover:bg-[#1C1C20] text-[#918EA2] hover:text-white shrink-0 cursor-pointer"
                title="Back"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewTitle("");
                  setNavStack([]);
                }}
                className="text-[11px] font-medium text-[#918EA2] hover:text-white shrink-0 cursor-pointer"
              >
                Root
              </button>
              {navStack.map((node, idx) => {
                const isLast = idx === navStack.length - 1;
                return (
                  <React.Fragment key={node.kind === "LIST" ? node.listId : node.itemId}>
                    <ChevronRight className="w-3 h-3 text-[#474556] shrink-0" />
                    <button
                      type="button"
                      onClick={() => {
                        setNewTitle("");
                        setNavStack(navStack.slice(0, idx + 1));
                      }}
                      className={`text-[11px] truncate max-w-[120px] shrink-0 cursor-pointer ${
                        isLast ? "text-[#38BDF8] font-semibold" : "text-[#918EA2] hover:text-white"
                      }`}
                    >
                      {node.title}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Create new root list / parent / item directly inside current scope */}
          {!isSearching && (currentScope ? onCreateItemInScope : onCreateRootList) && (
            <form onSubmit={handleCreate} className="flex items-center gap-2 mt-2.5 shrink-0">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={
                  currentScope
                    ? `Create item under "${currentScope.title}"...`
                    : "Create new root list..."
                }
                className="flex-1 bg-[#111114] border border-[#1C1C20] focus:border-[#38BDF8] rounded-xl px-3 py-1.5 text-xs text-[#E3E1EC] placeholder-[#918EA2] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newTitle.trim() || creating}
                className="px-2.5 py-1.5 rounded-xl bg-[#161619] hover:bg-[#38BDF8]/20 border border-[#474556]/40 hover:border-[#38BDF8]/50 text-[#38BDF8] disabled:opacity-40 text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                title={currentScope ? "Create item" : "Create root list"}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          )}

          {/* List / Item browser or Search results */}
          <div className="mt-2.5 flex-1 overflow-y-auto space-y-1.5 pr-1">
            {isSearching ? (
              <>
                {matchedLists.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#918EA2] px-1">
                      Lists ({matchedLists.length})
                    </div>
                    {matchedLists.map((list) => {
                      const checked = isSelected("LIST", list.id);
                      const locked = isListLocked?.(list.id) ?? false;
                      const count = childCountByList.get(list.id) || 0;
                      return (
                        <div
                          key={`search_goto_list_${list.id}`}
                          className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                            checked
                              ? "bg-[#38BDF8]/10 border-[#38BDF8]/50 text-white"
                              : "bg-[#111114] border-[#1C1C20] hover:border-[#474556]/60 text-[#E3E1EC]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleTarget("LIST", list.id, list.id)}
                            className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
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
                          <button
                            type="button"
                            onClick={() => drillIntoList(list)}
                            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[#918EA2] hover:text-white hover:bg-[#1C1C20] shrink-0 cursor-pointer"
                            title="Open list items"
                          >
                            {count > 0 && <span>{count}</span>}
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {matchedItems.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#918EA2] px-1">
                      Items ({matchedItems.length})
                    </div>
                    {matchedItems.map((cand) => {
                      const checked = isSelected("ITEM", cand.id);
                      const locked = isItemOrAncestorLocked?.(cand.id) ?? false;
                      const path = getPathString(cand);
                      const count = childCountByItem.get(cand.id) || 0;
                      return (
                        <div
                          key={`search_goto_item_${cand.id}`}
                          className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                            checked
                              ? "bg-[#38BDF8]/10 border-[#38BDF8]/50 text-white"
                              : "bg-[#111114] border-[#1C1C20] hover:border-[#474556]/60 text-[#E3E1EC]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleTarget("ITEM", cand.id, cand.listId)}
                            className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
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
                          <button
                            type="button"
                            onClick={() => drillIntoItem(cand)}
                            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[#918EA2] hover:text-white hover:bg-[#1C1C20] shrink-0 cursor-pointer"
                            title="Open subtasks"
                          >
                            {count > 0 && <span>{count}</span>}
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {matchedLists.length === 0 && matchedItems.length === 0 && (
                  <div className="py-8 text-center text-xs text-[#918EA2]">
                    No matching lists or items
                  </div>
                )}
              </>
            ) : !currentScope ? (
              /* Root Lists level (clean list of roots with checkbox on left & arrow on right) */
              allLists.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#918EA2]">
                  No root lists yet. Create one above.
                </div>
              ) : (
                allLists.map((list) => {
                  const checked = isSelected("LIST", list.id);
                  const locked = isListLocked?.(list.id) ?? false;
                  const count = childCountByList.get(list.id) || 0;
                  return (
                    <div
                      key={`root_goto_${list.id}`}
                      className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                        checked
                          ? "bg-[#38BDF8]/10 border-[#38BDF8]/50 text-white"
                          : "bg-[#111114] border-[#1C1C20] hover:border-[#474556]/60 text-[#E3E1EC]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleTarget("LIST", list.id, list.id)}
                        className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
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
                      <button
                        type="button"
                        onClick={() => drillIntoList(list)}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[#918EA2] hover:text-white hover:bg-[#1C1C20] shrink-0 cursor-pointer"
                        title="Open sub-items"
                      >
                        {count > 0 && <span>{count}</span>}
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              )
            ) : /* Drilled inside a List or Parent Item */
            scopedItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#918EA2]">
                No items under &ldquo;{currentScope.title}&rdquo;. Add one above.
              </div>
            ) : (
              scopedItems.map((child) => {
                const checked = isSelected("ITEM", child.id);
                const locked = isItemOrAncestorLocked?.(child.id) ?? false;
                const count = childCountByItem.get(child.id) || 0;
                return (
                  <div
                    key={`branch_goto_${child.id}`}
                    className={`flex items-center gap-2 p-2 rounded-xl border transition-colors ${
                      checked
                        ? "bg-[#38BDF8]/10 border-[#38BDF8]/50 text-white"
                        : "bg-[#111114] border-[#1C1C20] hover:border-[#474556]/60 text-[#E3E1EC]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTarget("ITEM", child.id, child.listId)}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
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
                        {renderListIcon(child.iconName || "list", "w-3.5 h-3.5")}
                      </div>
                      <span className="flex-1 text-xs font-medium truncate">{child.title}</span>
                      {locked && <Lock className="w-3 h-3 text-[#FFB77D] shrink-0" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewTitle("");
                        setNavStack((prev) => [
                          ...prev,
                          {
                            kind: "ITEM",
                            itemId: child.id,
                            listId: child.listId,
                            title: child.title,
                            iconName: child.iconName || "list",
                          },
                        ]);
                      }}
                      className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] text-[#918EA2] hover:text-white hover:bg-[#1C1C20] shrink-0 cursor-pointer"
                      title="Open sub-items"
                    >
                      {count > 0 && <span>{count}</span>}
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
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
