"use client";

import React, { useState, useMemo, useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Plus,
  Search,
  X,
  Edit2,
  Trash2,
  GripVertical,
  CheckCircle2,
  FolderTree,
  Layers,
  ArrowUpToLine,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AppHeader } from "@/components/AppHeader";
import { useAuthStore } from "@/store/useAuthStore";
import { useListStore } from "@/store/useListStore";
import { ManageInboxItem, useManageStore } from "@/store/useManageStore";
import {
  AddMultipleItemsDialog,
  EditItemDialog,
  ItemDetailsDialog,
} from "@/components/ListItemDialogs";
import { AddSubtasksToLeafDialog } from "@/components/AddSubtasksToLeafDialog";
import { AdjustItemParentDialog } from "@/components/AdjustItemParentDialog";
import { AddListToManageDialog } from "@/components/AddListToManageDialog";
import { ManageBucketCard, UnifiedBucketRow } from "@/components/ManageBucketCard";
import { ListItem } from "@/types";

export default function ManagePage() {
  const { user } = useAuthStore();
  const userCode = user?.code || "";

  const {
    lists,
    items: listItems,
    createList,
    createItem,
    updateItem,
    toggleItemCompletion,
    convertLeafToParentWithSubtasks,
    moveItemsToParent,
    convertItemToStandaloneList,
    deleteItem,
  } = useListStore();

  const {
    inboxItems,
    buckets,
    savingBucketIds,
    initManageState,
    addInboxItems,
    updateInboxItem,
    deleteInboxItem,
    openBucket,
    transferInboxToBucket,
    moveStagedBetweenBuckets,
    returnStagedToInbox,
    reorderBucketItems,
    updateStagedItem,
    promoteStagedItemWithSubtasks,
    addSubtasksToStagedParent,
    addStagedSubtaskToExistingParent,
    deleteStagedItem,
    saveBucket,
    discardBucket,
  } = useManageStore();

  useEffect(() => {
    if (userCode) {
      initManageState(userCode);
    }
  }, [userCode, initManageState]);

  const [addInboxOpen, setAddInboxOpen] = useState(false);
  const [editingInboxItem, setEditingInboxItem] = useState<ManageInboxItem | null>(null);
  const [editInboxTitle, setEditInboxTitle] = useState("");
  const [editInboxNotes, setEditInboxNotes] = useState("");
  const [selectedInboxId, setSelectedInboxId] = useState<string | null>(null);

  const [addBucketOpen, setAddBucketOpen] = useState(false);
  const [bucketSearchQuery, setBucketSearchQuery] = useState("");
  const [showBucketSearch, setShowBucketSearch] = useState(false);

  const [dragPayloadType, setDragPayloadType] = useState<"inbox" | "staged" | "row" | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dialog states for items inside bottom Manage bucket cards
  const [detailsRow, setDetailsRow] = useState<{ bucketId: string; row: UnifiedBucketRow } | null>(
    null
  );
  const [editRowModal, setEditRowModal] = useState<{ bucketId: string; row: UnifiedBucketRow } | null>(
    null
  );
  const [addSubtasksRow, setAddSubtasksRow] = useState<{
    bucketId: string;
    row: UnifiedBucketRow;
  } | null>(null);
  const [addMultipleStagedParent, setAddMultipleStagedParent] = useState<{
    bucketId: string;
    row: UnifiedBucketRow;
  } | null>(null);
  const [adjustExistingRow, setAdjustExistingRow] = useState<ListItem | null>(null);
  const [adjustStagedRow, setAdjustStagedRow] = useState<{
    bucketId: string;
    row: UnifiedBucketRow;
  } | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const listById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);
  const itemById = useMemo(() => new Map(listItems.map((i) => [i.id, i])), [listItems]);

  const alreadyOpenKeys = useMemo(() => {
    return new Set(buckets.map((b) => `${b.targetType}:${b.targetId}`));
  }, [buckets]);

  const getItemBreadcrumb = (it: ListItem | undefined): string | undefined => {
    if (!it) return undefined;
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
    const joined = [...parts, ...ancestors].join(" › ");
    return joined || undefined;
  };

  const filteredBuckets = useMemo(() => {
    const q = bucketSearchQuery.toLowerCase().trim();
    if (!q) return buckets;
    return buckets.filter((b) => {
      const title =
        b.targetType === "item"
          ? itemById.get(b.targetId)?.title || ""
          : listById.get(b.targetId)?.name || "";
      if (title.toLowerCase().includes(q)) return true;
      return b.stagedItems.some((s) => s.title.toLowerCase().includes(q));
    });
  }, [buckets, bucketSearchQuery, itemById, listById]);

  const selectedInboxItem = useMemo(
    () => inboxItems.find((i) => i.id === selectedInboxId) || null,
    [inboxItems, selectedInboxId]
  );

  // Convert UnifiedBucketRow to synthetic ListItem for shared dialogs
  const toSyntheticListItem = (bucketId: string, row: UnifiedBucketRow): ListItem => {
    const bucket = buckets.find((b) => b.bucketId === bucketId);
    if (row.existing) return row.existing;
    return {
      id: row.id,
      userCode,
      listId: bucket?.listId || "",
      parentId: row.staged?.parentId || null,
      title: row.title,
      iconName: row.iconName || "list",
      notes: row.notes,
      targetDate: row.targetDate,
      targetDateMillis: row.staged?.targetDateMillis || null,
      isCompleted: row.isCompleted,
      position: 0,
      completedAt: null,
      createdAt: row.staged?.createdAt || Date.now(),
      updatedAt: row.staged?.updatedAt || Date.now(),
    };
  };

  return (
    <AppShell>
      <div className="flex-1 flex flex-col w-full max-w-6xl mx-auto px-4 sm:px-6">
          <AppHeader />

          {/* Save / Toast Notification */}
          {toastMessage && (
            <div className="fixed bottom-24 lg:bottom-8 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16161F] border border-[#68DBA9]/50 text-[#68DBA9] text-xs font-semibold shadow-2xl animate-in slide-in-from-bottom-4">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{toastMessage}</span>
            </div>
          )}

          <div className="flex-1 flex flex-col gap-4 py-3 min-h-0">
            {/* ======================================================= */}
            {/* TOP SECTION: BRAIN DUMP / 2-ROW HORIZONTAL SCROLL TRAY  */}
            {/* ======================================================= */}
            <section className="rounded-2xl bg-[#0C0C0F] border border-[#1C1C20] p-3.5 shrink-0">
              <div className="flex items-center justify-between gap-3 mb-2.5">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold text-white tracking-wide">
                    Brain Dump
                  </h1>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#5A45FF]/15 border border-[#5A45FF]/30 text-[#C5C0FF]">
                    {inboxItems.length}
                  </span>
                  {selectedInboxItem && (
                    <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/30 px-2.5 py-0.5 rounded-full">
                      <span>Tap any list below to drop &quot;{selectedInboxItem.title}&quot;</span>
                      <button
                        type="button"
                        onClick={() => setSelectedInboxId(null)}
                        className="hover:text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setAddInboxOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 text-white text-xs font-semibold shadow-sm shadow-[#5A45FF]/25 transition-all cursor-pointer shrink-0"
                  title="Add thoughts / tasks to top scratchpad"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Tasks</span>
                </button>
              </div>

              {/* Independent Left-Right Scrollable 2-Row Grid */}
              <div className="overflow-x-auto pb-1.5">
                {inboxItems.length === 0 ? (
                  <div className="h-[88px] flex items-center justify-center rounded-xl border border-dashed border-[#27272E] text-xs text-[#918EA2] px-4 text-center">
                    Click <strong className="text-[#C5C0FF] mx-1">+ Add Tasks</strong> to dump
                    everything on your mind, then drag or tap into lists below.
                  </div>
                ) : (
                  <div className="grid grid-rows-2 grid-flow-col auto-cols-max gap-2 min-h-[88px]">
                    {inboxItems.map((chip) => {
                      const isPicked = selectedInboxId === chip.id;
                      return (
                        <div
                          key={chip.id}
                          draggable
                          onDragStart={(e) => {
                            setDragPayloadType("inbox");
                            e.dataTransfer.setData(
                              "application/kairo-manage",
                              JSON.stringify({ kind: "inbox", id: chip.id })
                            );
                          }}
                          onDragEnd={() => setDragPayloadType(null)}
                          onClick={() =>
                            setSelectedInboxId((prev) => (prev === chip.id ? null : chip.id))
                          }
                          className={`group flex items-center gap-2 px-3 py-2 rounded-xl border transition-all select-none cursor-grab active:cursor-grabbing max-w-[230px] ${
                            isPicked
                              ? "bg-[#5A45FF]/25 border-[#C5C0FF] text-white shadow-md shadow-[#5A45FF]/20"
                              : "bg-[#161619] hover:bg-[#1C1C22] border-[#27272E] hover:border-[#474556] text-[#E3E1EC]"
                          }`}
                        >
                          <GripVertical className="w-3.5 h-3.5 text-[#918EA2] shrink-0" />
                          <span className="text-xs font-medium truncate flex-1">
                            {chip.title}
                          </span>
                          <div
                            className="flex items-center gap-0.5 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setEditingInboxItem(chip);
                                setEditInboxTitle(chip.title);
                                setEditInboxNotes(chip.notes || "");
                              }}
                              className="p-1 rounded-md text-[#918EA2] hover:text-[#C5C0FF] hover:bg-[#252529] transition-colors"
                              title="Edit thought"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (selectedInboxId === chip.id) setSelectedInboxId(null);
                                deleteInboxItem(userCode, chip.id);
                              }}
                              className="p-1 rounded-md text-[#918EA2] hover:text-[#FFB4AB] hover:bg-[#93000A]/30 transition-colors"
                              title="Delete thought"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* ======================================================= */}
            {/* BOTTOM SECTION: TARGET LISTS HORIZONTAL WORKSPACE       */}
            {/* ======================================================= */}
            <section className="flex-1 flex flex-col rounded-2xl bg-[#0C0C0F]/60 border border-[#1C1C20] p-3.5 min-h-[340px]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#C5C0FF]" />
                  <h2 className="text-sm font-bold text-white">Target Lists</h2>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#161619] border border-[#1C1C20] text-[#918EA2]">
                    {buckets.length}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {showBucketSearch && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#918EA2] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={bucketSearchQuery}
                        onChange={(e) => setBucketSearchQuery(e.target.value)}
                        placeholder="Filter open lists..."
                        className="w-40 sm:w-52 bg-[#161619] border border-[#474556]/50 focus:border-[#C5C0FF] rounded-xl pl-8 pr-7 py-1.5 text-xs text-white focus:outline-none"
                        autoFocus
                      />
                      {bucketSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setBucketSearchQuery("")}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#918EA2] hover:text-white"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowBucketSearch((v) => !v);
                      if (showBucketSearch) setBucketSearchQuery("");
                    }}
                    className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                      showBucketSearch
                        ? "bg-[#5A45FF]/20 border-[#5A45FF] text-[#C5C0FF]"
                        : "bg-[#161619] border-[#1C1C20] text-[#918EA2] hover:text-white"
                    }`}
                    title="Search opened lists"
                  >
                    <Search className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setAddBucketOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#161619] hover:bg-[#1C1C24] border border-[#5A45FF]/40 text-[#C5C0FF] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add List</span>
                  </button>
                </div>
              </div>

              {/* Independent Left-Right Scrollable Bottom Buckets */}
              <div className="flex-1 overflow-x-auto pb-2">
                {filteredBuckets.length === 0 ? (
                  <div className="h-64 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#27272E] text-center px-6">
                    <FolderTree className="w-7 h-7 text-[#C5C0FF]/60 mb-2" />
                    <p className="text-xs font-semibold text-white">
                      {buckets.length === 0
                        ? "No target lists opened yet"
                        : "No opened lists match your search"}
                    </p>
                    <p className="text-[11px] text-[#918EA2] mt-1 max-w-sm">
                      Click <strong className="text-[#C5C0FF]">+ Add List</strong> to pick existing
                      lists from the Lists tab or create new ones right here.
                    </p>
                  </div>
                ) : (
                  <div className="flex gap-3.5 items-stretch">
                    <AnimatePresence mode="popLayout">
                      {filteredBuckets.map((bucket) => {
                        const listObj = listById.get(bucket.listId);
                        const targetItemObj =
                          bucket.targetType === "item"
                            ? itemById.get(bucket.targetId)
                            : undefined;
                        const breadcrumb = getItemBreadcrumb(targetItemObj);

                        return (
                          <ManageBucketCard
                            key={bucket.bucketId}
                            bucket={bucket}
                            listObj={listObj}
                            targetItemObj={targetItemObj}
                            breadcrumb={breadcrumb}
                            allListItems={listItems}
                            hasSelectedInboxChip={!!selectedInboxItem}
                            selectedInboxTitle={selectedInboxItem?.title}
                            dragPayloadType={dragPayloadType}
                            isSaving={savingBucketIds.includes(bucket.bucketId)}
                            onTapDropHere={() => {
                              if (selectedInboxItem) {
                                transferInboxToBucket(
                                  userCode,
                                  selectedInboxItem.id,
                                  bucket.bucketId
                                );
                                setSelectedInboxId(null);
                              }
                            }}
                            onDropInboxItem={(inboxId, insertIndex) => {
                              transferInboxToBucket(
                                userCode,
                                inboxId,
                                bucket.bucketId,
                                null,
                                insertIndex
                              );
                              if (selectedInboxId === inboxId) setSelectedInboxId(null);
                            }}
                            onDropStagedFromOtherBucket={(stagedId, fromBucketId, insertIndex) => {
                              moveStagedBetweenBuckets(
                                userCode,
                                stagedId,
                                fromBucketId,
                                bucket.bucketId,
                                null,
                                insertIndex
                              );
                            }}
                            onReorderRows={(orderedIds) =>
                              reorderBucketItems(userCode, bucket.bucketId, orderedIds)
                            }
                            onSaveBucket={async (existingDirectChildren) => {
                              const label =
                                bucket.targetType === "item"
                                  ? targetItemObj?.title || "Parent"
                                  : listObj?.name || "List";
                              const ok = await saveBucket(
                                userCode,
                                bucket.bucketId,
                                existingDirectChildren
                              );
                              if (ok) showToast(`Saved "${label}" to Lists tab`);
                            }}
                            onDiscardBucket={async () => {
                              await discardBucket(userCode, bucket.bucketId);
                              showToast("Discarded card & returned staged tasks to Brain Dump");
                            }}
                            onToggleCompletion={(row) => {
                              if (row.isStaged) {
                                updateStagedItem(userCode, bucket.bucketId, row.id, {
                                  isCompleted: !row.isCompleted,
                                });
                              } else {
                                toggleItemCompletion(userCode, row.id);
                              }
                            }}
                            onShowDetails={(row) =>
                              setDetailsRow({ bucketId: bucket.bucketId, row })
                            }
                            onEditRow={(row) =>
                              setEditRowModal({ bucketId: bucket.bucketId, row })
                            }
                            onAddSubtasksToRow={(row) => {
                              if (row.subtaskCount === 0 && (row.isStaged || row.existing)) {
                                setAddSubtasksRow({ bucketId: bucket.bucketId, row });
                              } else {
                                setAddMultipleStagedParent({ bucketId: bucket.bucketId, row });
                              }
                            }}
                            onAdjustParentRow={(row) => {
                              if (row.isStaged) {
                                setAdjustStagedRow({ bucketId: bucket.bucketId, row });
                              } else if (row.existing) {
                                setAdjustExistingRow(row.existing);
                              }
                            }}
                            onDeleteRow={(row) => {
                              if (row.isStaged) {
                                deleteStagedItem(userCode, bucket.bucketId, row.id);
                              } else {
                                deleteItem(userCode, row.id, true);
                              }
                            }}
                            onDragStagedStart={() => setDragPayloadType("staged")}
                            onDragEnd={() => setDragPayloadType(null)}
                          />
                        );
                      })}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* ======================================================= */}
          {/* MODALS & DIALOGS                                        */}
          {/* ======================================================= */}

          {/* 1. Top Brain Dump Multi-Add Dialog */}
          <AddMultipleItemsDialog
            open={addInboxOpen}
            onOpenChange={setAddInboxOpen}
            parentId={null}
            parentTitle={null}
            onAdd={async (titles) => {
              addInboxItems(userCode, titles);
            }}
          />

          {/* 2. Edit Top Chip Modal */}
          <Dialog.Root
            open={!!editingInboxItem}
            onOpenChange={(open) => !open && setEditingInboxItem(null)}
          >
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
              <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20]">
                  <Dialog.Title className="text-base font-bold text-white">
                    Edit Brain Dump Item
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button type="button" className="p-1 text-[#918EA2] hover:text-white">
                      <X className="w-5 h-5" />
                    </button>
                  </Dialog.Close>
                </div>
                <div className="space-y-4 my-4">
                  <div>
                    <label className="text-xs font-semibold text-[#918EA2] block mb-1.5 uppercase">
                      Title
                    </label>
                    <input
                      type="text"
                      value={editInboxTitle}
                      onChange={(e) => setEditInboxTitle(e.target.value)}
                      className="w-full bg-[#161619] border border-[#474556]/40 focus:border-[#C5C0FF] rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#918EA2] block mb-1.5 uppercase">
                      Notes (Optional)
                    </label>
                    <textarea
                      value={editInboxNotes}
                      onChange={(e) => setEditInboxNotes(e.target.value)}
                      rows={3}
                      className="w-full bg-[#161619] border border-[#474556]/40 focus:border-[#C5C0FF] rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none resize-none"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-[#1C1C20]">
                  <button
                    type="button"
                    onClick={() => setEditingInboxItem(null)}
                    className="px-3.5 py-1.5 text-xs text-[#918EA2] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!editInboxTitle.trim()}
                    onClick={() => {
                      if (editingInboxItem) {
                        updateInboxItem(
                          userCode,
                          editingInboxItem.id,
                          editInboxTitle,
                          editInboxNotes.trim() || null
                        );
                      }
                      setEditingInboxItem(null);
                    }}
                    className="px-4 py-1.5 rounded-xl bg-[#5A45FF] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          {/* 3. Add Existing or New List to Manage Bottom Tray */}
          <AddListToManageDialog
            open={addBucketOpen}
            onOpenChange={setAddBucketOpen}
            lists={lists}
            items={listItems}
            alreadyOpenKeys={alreadyOpenKeys}
            onPickExisting={(target) => {
              openBucket(userCode, { ...target, isNewlyCreated: false });
            }}
            onCreateNew={async ({ name, iconName, placement, parentListId, parentItemId }) => {
              if (placement === "root") {
                const createdList = await createList(userCode, name, iconName);
                if (createdList) {
                  openBucket(userCode, {
                    targetType: "list",
                    targetId: createdList.id,
                    listId: createdList.id,
                    isNewlyCreated: true,
                  });
                }
              } else if (parentListId) {
                const createdItem = await createItem(
                  userCode,
                  parentListId,
                  name,
                  parentItemId ?? null,
                  null,
                  null,
                  null,
                  iconName
                );
                if (createdItem) {
                  openBucket(userCode, {
                    targetType: "item",
                    targetId: createdItem.id,
                    listId: parentListId,
                    isNewlyCreated: true,
                  });
                }
              }
            }}
          />

          {/* 4. Item Details inside Bucket */}
          <ItemDetailsDialog
            open={!!detailsRow}
            onOpenChange={(open) => !open && setDetailsRow(null)}
            item={
              detailsRow ? toSyntheticListItem(detailsRow.bucketId, detailsRow.row) : null
            }
          />

          {/* 5. Edit Item / Parent inside Bucket (with Icon Picker if parent!) */}
          <EditItemDialog
            open={!!editRowModal}
            onOpenChange={(open) => !open && setEditRowModal(null)}
            item={
              editRowModal
                ? toSyntheticListItem(editRowModal.bucketId, editRowModal.row)
                : null
            }
            hasSubtasks={editRowModal ? editRowModal.row.subtaskCount > 0 : false}
            onSave={async (patch) => {
              if (!editRowModal) return;
              if (editRowModal.row.isStaged) {
                updateStagedItem(
                  userCode,
                  editRowModal.bucketId,
                  editRowModal.row.id,
                  patch
                );
              } else {
                await updateItem(userCode, editRowModal.row.id, patch);
              }
            }}
          />

          {/* 6. Promote Leaf Item to Parent inside Bucket */}
          <AddSubtasksToLeafDialog
            open={!!addSubtasksRow}
            onOpenChange={(open) => !open && setAddSubtasksRow(null)}
            leafItem={
              addSubtasksRow
                ? toSyntheticListItem(addSubtasksRow.bucketId, addSubtasksRow.row)
                : null
            }
            onConfirm={async (updatedTitle, updatedIconName, subtasks) => {
              if (!addSubtasksRow) return;
              if (addSubtasksRow.row.isStaged) {
                promoteStagedItemWithSubtasks(
                  userCode,
                  addSubtasksRow.bucketId,
                  addSubtasksRow.row.id,
                  updatedTitle,
                  updatedIconName,
                  subtasks
                );
              } else {
                await convertLeafToParentWithSubtasks(
                  userCode,
                  addSubtasksRow.row.id,
                  updatedTitle,
                  updatedIconName,
                  subtasks
                );
              }
              setAddSubtasksRow(null);
            }}
          />

          {/* 7. Add Multiple Subtasks to Existing/Staged Parent inside Bucket */}
          <AddMultipleItemsDialog
            open={!!addMultipleStagedParent}
            onOpenChange={(open) => !open && setAddMultipleStagedParent(null)}
            parentId={addMultipleStagedParent?.row.id || null}
            parentTitle={addMultipleStagedParent?.row.title || null}
            onAdd={async (titles) => {
              if (!addMultipleStagedParent) return;
              if (addMultipleStagedParent.row.isStaged) {
                addSubtasksToStagedParent(
                  userCode,
                  addMultipleStagedParent.bucketId,
                  addMultipleStagedParent.row.id,
                  titles
                );
              } else {
                addStagedSubtaskToExistingParent(
                  userCode,
                  addMultipleStagedParent.bucketId,
                  addMultipleStagedParent.row.id,
                  titles
                );
              }
              setAddMultipleStagedParent(null);
            }}
          />

          {/* 8. Adjust Parent for Existing Item inside Bucket */}
          <AdjustItemParentDialog
            open={!!adjustExistingRow}
            onOpenChange={(open) => !open && setAdjustExistingRow(null)}
            item={adjustExistingRow}
            allLists={lists}
            allItems={listItems}
            currentListId={adjustExistingRow?.listId || ""}
            onConfirmMove={async (targetListId, newParentId, moveSubtasks) => {
              if (adjustExistingRow) {
                await moveItemsToParent(
                  userCode,
                  [adjustExistingRow.id],
                  targetListId,
                  newParentId,
                  moveSubtasks
                );
              }
              setAdjustExistingRow(null);
            }}
            onConvertToStandalone={async (itemId) => {
              await convertItemToStandaloneList(userCode, itemId);
              setAdjustExistingRow(null);
            }}
          />

          {/* 9. Adjust Parent / Move Staged Item (Return to Brain Dump or Another Open Bucket) */}
          <Dialog.Root
            open={!!adjustStagedRow}
            onOpenChange={(open) => !open && setAdjustStagedRow(null)}
          >
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
              <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-sm bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-5 shadow-2xl">
                <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20]">
                  <Dialog.Title className="text-sm font-bold text-white">
                    Move &quot;{adjustStagedRow?.row.title}&quot;
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button type="button" className="p-1 text-[#918EA2] hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  </Dialog.Close>
                </div>
                <div className="space-y-1.5 my-3 max-h-64 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => {
                      if (adjustStagedRow) {
                        returnStagedToInbox(
                          userCode,
                          adjustStagedRow.bucketId,
                          adjustStagedRow.row.id
                        );
                      }
                      setAdjustStagedRow(null);
                    }}
                    className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-[#161619] border border-[#1C1C20] hover:border-[#38BDF8] text-left text-xs text-[#38BDF8] font-semibold"
                  >
                    <ArrowUpToLine className="w-4 h-4 shrink-0" />
                    <span>Return to Brain Dump (Top Tray)</span>
                  </button>
                  {buckets
                    .filter((b) => b.bucketId !== adjustStagedRow?.bucketId)
                    .map((b) => {
                      const title =
                        b.targetType === "item"
                          ? itemById.get(b.targetId)?.title || "Parent"
                          : listById.get(b.targetId)?.name || "List";
                      return (
                        <button
                          key={b.bucketId}
                          type="button"
                          onClick={() => {
                            if (adjustStagedRow) {
                              moveStagedBetweenBuckets(
                                userCode,
                                adjustStagedRow.row.id,
                                adjustStagedRow.bucketId,
                                b.bucketId
                              );
                            }
                            setAdjustStagedRow(null);
                          }}
                          className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-[#161619] border border-[#1C1C20] hover:border-[#C5C0FF] text-left text-xs text-white font-medium"
                        >
                          <FolderTree className="w-4 h-4 text-[#C5C0FF] shrink-0" />
                          <span className="truncate">Move to {title}</span>
                        </button>
                      );
                    })}
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </AppShell>
  );
}
