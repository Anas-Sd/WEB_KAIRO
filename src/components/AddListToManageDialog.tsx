"use client";

import React, { useState, useMemo } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Search, Plus, FolderTree, Layers, Check } from "lucide-react";
import { ListItem, TaskList } from "@/types";
import { ListIconPicker, renderListIcon } from "./ListIconPicker";

interface ExistingTargetOption {
  targetType: "list" | "item";
  targetId: string;
  listId: string;
  title: string;
  iconName: string;
  breadcrumb?: string;
  itemCount: number;
}

interface AddListToManageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lists: TaskList[];
  items: ListItem[];
  alreadyOpenKeys: Set<string>; // e.g. "list:<id>" or "item:<id>"
  onPickExisting: (target: {
    targetType: "list" | "item";
    targetId: string;
    listId: string;
  }) => void;
  onCreateNew: (params: {
    name: string;
    iconName: string;
    placement: "root" | "under_parent";
    parentListId?: string;
    parentItemId?: string | null;
  }) => Promise<void>;
}

export function AddListToManageDialog({
  open,
  onOpenChange,
  lists,
  items,
  alreadyOpenKeys,
  onPickExisting,
  onCreateNew,
}: AddListToManageDialogProps) {
  const [tab, setTab] = useState<"existing" | "create">("existing");
  const [searchQuery, setSearchQuery] = useState("");

  // Create form state
  const [newName, setNewName] = useState("");
  const [newIcon, setNewIcon] = useState("list");
  const [placement, setPlacement] = useState<"root" | "under_parent">("root");
  const [parentTargetKey, setParentTargetKey] = useState<string>(""); // "list:<id>" or "item:<id>"
  const [parentSearch, setParentSearch] = useState("");
  const [saving, setSaving] = useState(false);

  const listById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const childCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of items) {
      if (it.parentId) counts.set(it.parentId, (counts.get(it.parentId) || 0) + 1);
    }
    return counts;
  }, [items]);

  const listCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const it of items) {
      counts.set(it.listId, (counts.get(it.listId) || 0) + 1);
    }
    return counts;
  }, [items]);

  const getItemBreadcrumb = (it: ListItem): string => {
    const parts: string[] = [];
    const owner = listById.get(it.listId);
    if (owner) parts.push(owner.name);
    const ancestors: string[] = [];
    let curr = it.parentId;
    const seen = new Set<string>([it.id]);
    while (curr && !seen.has(curr)) {
      seen.add(curr);
      const p = itemById.get(curr);
      if (!p) break;
      ancestors.unshift(p.title);
      curr = p.parentId;
    }
    return [...parts, ...ancestors].join(" › ");
  };

  // Existing pickable buckets: all root TaskLists + all nested parent ListItems (items that have children)
  const existingOptions = useMemo<ExistingTargetOption[]>(() => {
    const opts: ExistingTargetOption[] = [];
    for (const l of lists) {
      opts.push({
        targetType: "list",
        targetId: l.id,
        listId: l.id,
        title: l.name,
        iconName: l.iconName || "list",
        itemCount: listCounts.get(l.id) || 0,
      });
    }
    for (const it of items) {
      const subCount = childCounts.get(it.id) || 0;
      if (subCount > 0) {
        opts.push({
          targetType: "item",
          targetId: it.id,
          listId: it.listId,
          title: it.title,
          iconName: it.iconName || "list",
          breadcrumb: getItemBreadcrumb(it),
          itemCount: subCount,
        });
      }
    }
    return opts;
  }, [lists, items, listCounts, childCounts]);

  const filteredExisting = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return existingOptions;
    return existingOptions.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        (o.breadcrumb && o.breadcrumb.toLowerCase().includes(q))
    );
  }, [existingOptions, searchQuery]);

  // Placement candidates for creating under an existing list or parent item
  const placementCandidates = useMemo(() => {
    const q = parentSearch.toLowerCase().trim();
    const out: { key: string; label: string; sub?: string; iconName: string; listId: string; itemId: string | null }[] = [];
    for (const l of lists) {
      out.push({
        key: `list:${l.id}`,
        label: l.name,
        sub: "Root List",
        iconName: l.iconName || "list",
        listId: l.id,
        itemId: null,
      });
    }
    for (const it of items) {
      if ((childCounts.get(it.id) || 0) > 0) {
        out.push({
          key: `item:${it.id}`,
          label: it.title,
          sub: getItemBreadcrumb(it),
          iconName: it.iconName || "list",
          listId: it.listId,
          itemId: it.id,
        });
      }
    }
    if (!q) return out;
    return out.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        (c.sub && c.sub.toLowerCase().includes(q))
    );
  }, [lists, items, childCounts, parentSearch]);

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (placement === "under_parent" && !parentTargetKey) return;

    setSaving(true);
    try {
      if (placement === "root") {
        await onCreateNew({
          name: trimmed,
          iconName: newIcon,
          placement: "root",
        });
      } else {
        const chosen = placementCandidates.find((c) => c.key === parentTargetKey);
        if (!chosen) return;
        await onCreateNew({
          name: trimmed,
          iconName: newIcon,
          placement: "under_parent",
          parentListId: chosen.listId,
          parentItemId: chosen.itemId,
        });
      }
      setNewName("");
      setNewIcon("list");
      setPlacement("root");
      setParentTargetKey("");
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm animate-in fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-lg max-h-[88vh] flex flex-col bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl focus:outline-none">
          <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20] shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF]">
                <Layers className="w-4 h-4" />
              </div>
              <Dialog.Title className="text-base font-bold text-white">
                Add List to Manage
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="p-1.5 rounded-lg text-[#918EA2] hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#161619] border border-[#1C1C20] rounded-xl my-3 shrink-0">
            <button
              type="button"
              onClick={() => setTab("existing")}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === "existing"
                  ? "bg-[#5A45FF] text-white shadow-sm"
                  : "text-[#918EA2] hover:text-white"
              }`}
            >
              Pick Existing List
            </button>
            <button
              type="button"
              onClick={() => setTab("create")}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === "create"
                  ? "bg-[#5A45FF] text-white shadow-sm"
                  : "text-[#918EA2] hover:text-white"
              }`}
            >
              Create New List
            </button>
          </div>

          {tab === "existing" ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="relative mb-3 shrink-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#918EA2]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search lists or nested parent lists..."
                  className="w-full bg-[#161619] border border-[#474556]/40 focus:border-[#C5C0FF] rounded-xl pl-9 pr-3 py-2 text-xs text-[#E3E1EC] focus:outline-none"
                  autoFocus
                />
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[340px]">
                {filteredExisting.length === 0 ? (
                  <div className="text-center py-8 text-xs text-[#918EA2]">
                    No matching lists found. Try &quot;Create New List&quot;.
                  </div>
                ) : (
                  filteredExisting.map((opt) => {
                    const key = `${opt.targetType}:${opt.targetId}`;
                    const isOpen = alreadyOpenKeys.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={isOpen}
                        onClick={() => {
                          onPickExisting({
                            targetType: opt.targetType,
                            targetId: opt.targetId,
                            listId: opt.listId,
                          });
                          onOpenChange(false);
                        }}
                        className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-all ${
                          isOpen
                            ? "bg-[#111114] border-[#1C1C20] opacity-55 cursor-not-allowed"
                            : "bg-[#161619] border-[#1C1C20] hover:border-[#C5C0FF]/50 hover:bg-[#1A1A1E] cursor-pointer"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
                            {renderListIcon(opt.iconName, "w-4 h-4")}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate">
                              {opt.title}
                            </div>
                            <div className="text-[10px] text-[#918EA2] truncate">
                              {opt.breadcrumb ? `${opt.breadcrumb} • ` : "Root List • "}
                              {opt.itemCount} item{opt.itemCount !== 1 ? "s" : ""}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#252529] text-[#C5C0FF] shrink-0 ml-2">
                          {isOpen ? "Added" : "Add"}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
              <div>
                <label className="text-xs font-semibold text-[#918EA2] block mb-1.5 uppercase tracking-wider">
                  List / Parent Name
                </label>
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
                    {renderListIcon(newIcon, "w-5 h-5")}
                  </div>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Week Goals, Errands..."
                    className="flex-1 bg-[#161619] border border-[#474556]/40 focus:border-[#C5C0FF] rounded-xl px-3.5 py-2.5 text-sm text-[#E3E1EC] focus:outline-none"
                    autoFocus
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#918EA2] block mb-2 uppercase tracking-wider">
                  Placement
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPlacement("root")}
                    className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                      placement === "root"
                        ? "bg-[#5A45FF]/20 border-[#5A45FF] text-white"
                        : "bg-[#161619] border-[#1C1C20] text-[#918EA2] hover:text-white"
                    }`}
                  >
                    Root List
                    <span className="block text-[10px] font-normal text-[#918EA2] mt-0.5">
                      Top-level list in Lists tab
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlacement("under_parent")}
                    className={`p-2.5 rounded-xl border text-xs font-semibold text-left transition-all ${
                      placement === "under_parent"
                        ? "bg-[#5A45FF]/20 border-[#5A45FF] text-white"
                        : "bg-[#161619] border-[#1C1C20] text-[#918EA2] hover:text-white"
                    }`}
                  >
                    Under a Parent
                    <span className="block text-[10px] font-normal text-[#918EA2] mt-0.5">
                      Nested inside a list or item
                    </span>
                  </button>
                </div>
              </div>

              {placement === "under_parent" && (
                <div className="space-y-2 p-3 rounded-xl bg-[#111114] border border-[#1C1C20]">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#C5C0FF]">
                    <FolderTree className="w-3.5 h-3.5" />
                    <span>Select Parent Location</span>
                  </div>
                  <input
                    type="text"
                    value={parentSearch}
                    onChange={(e) => setParentSearch(e.target.value)}
                    placeholder="Filter parent lists..."
                    className="w-full bg-[#161619] border border-[#1C1C20] focus:border-[#C5C0FF] rounded-lg px-2.5 py-1.5 text-xs text-[#E3E1EC] focus:outline-none"
                  />
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {placementCandidates.map((cand) => {
                      const selected = parentTargetKey === cand.key;
                      return (
                        <button
                          key={cand.key}
                          type="button"
                          onClick={() => setParentTargetKey(cand.key)}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left text-xs ${
                            selected
                              ? "bg-[#5A45FF]/20 border-[#5A45FF] text-white"
                              : "bg-[#161619] border-[#1C1C20] text-[#E3E1EC]"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {renderListIcon(cand.iconName, "w-3.5 h-3.5")}
                            <div className="min-w-0">
                              <div className="truncate font-medium">{cand.label}</div>
                              {cand.sub && (
                                <div className="text-[10px] text-[#918EA2] truncate">
                                  {cand.sub}
                                </div>
                              )}
                            </div>
                          </div>
                          {selected && <Check className="w-3.5 h-3.5 text-[#C5C0FF] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-[#918EA2] block mb-2 uppercase tracking-wider">
                  Select Icon / Emoji
                </label>
                <div className="p-3 bg-[#161619] rounded-xl border border-[#1C1C20]">
                  <ListIconPicker selectedIcon={newIcon} onSelectIcon={setNewIcon} />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#1C1C20]">
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="px-3.5 py-2 rounded-xl text-xs text-[#918EA2] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    saving ||
                    !newName.trim() ||
                    (placement === "under_parent" && !parentTargetKey)
                  }
                  onClick={handleCreate}
                  className="px-4 py-2 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{saving ? "Creating..." : "Create & Add"}</span>
                </button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
