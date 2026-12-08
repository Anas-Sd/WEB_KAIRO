"use client";

import { create } from "zustand";
import { supabase } from "@/lib/supabase";
import { ListItem, Priority, Task } from "@/types";
import { determineTaskSection } from "@/lib/dateUtils";
import { useListStore } from "./useListStore";
import { useTaskStore } from "./useTaskStore";

export type ManageTaskSection = "TODAY" | "TOMORROW" | "UPCOMING";

export interface ManageStagedTask {
  id: string;
  parentId: string | null;
  title: string;
  notes: string | null;
  priority: Priority;
  dueDate: string;
  dueDateMillis: number | null;
  dueTime: string | null;
  section: ManageTaskSection;
  isCompleted: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ManageTaskMove {
  taskId: string;
  targetSection: ManageTaskSection;
  dueDate: string;
  dueDateMillis: number | null;
  dueTime: string | null;
  updatedAt: number;
}

export interface ManageInboxItem {
  id: string;
  title: string;
  notes?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ManageStagedItem {
  id: string;
  parentId: string | null; // null = top-level of this bucket; else id of existing or staged item
  title: string;
  iconName: string;
  notes: string | null;
  targetDate: string | null;
  targetDateMillis: number | null;
  isCompleted: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ManageBucket {
  bucketId: string;
  targetType: "list" | "item";
  targetId: string; // TaskList.id if "list", ListItem.id if "item"
  listId: string;   // Owning TaskList.id
  isNewlyCreated: boolean;
  stagedItems: ManageStagedItem[];
  orderedItemIds: string[]; // Mixed order of direct children (existing + staged) in this bucket
  createdAt: number;
}

interface ManagePersistedSnapshot {
  inboxItems: ManageInboxItem[];
  buckets: ManageBucket[];
  stagedTasks?: ManageStagedTask[];
  stagedTaskMoves?: ManageTaskMove[];
  openedTaskSections?: ManageTaskSection[];
  expandedTaskSection?: ManageTaskSection | null;
  updatedAt: number;
}

interface ManageState {
  userCode: string;
  inboxItems: ManageInboxItem[];
  buckets: ManageBucket[];
  stagedTasks: ManageStagedTask[];
  stagedTaskMoves: ManageTaskMove[];
  openedTaskSections: ManageTaskSection[];
  expandedTaskSection: ManageTaskSection | null;
  updatedAt: number;
  initializedForUser: string | null;
  isSyncingRemote: boolean;
  savingBucketIds: string[];
  savingTaskSections: ManageTaskSection[];

  initManageState: (userCode: string) => Promise<void>;
  addInboxItems: (userCode: string, titles: string[]) => void;
  updateInboxItem: (userCode: string, id: string, title: string, notes?: string | null) => void;
  deleteInboxItem: (userCode: string, id: string) => void;

  openBucket: (
    userCode: string,
    target: {
      targetType: "list" | "item";
      targetId: string;
      listId: string;
      isNewlyCreated?: boolean;
    }
  ) => ManageBucket;

  transferInboxToBucket: (
    userCode: string,
    inboxId: string,
    bucketId: string,
    parentId?: string | null,
    insertIndex?: number
  ) => void;

  moveStagedBetweenBuckets: (
    userCode: string,
    stagedId: string,
    fromBucketId: string,
    toBucketId: string,
    targetParentId?: string | null,
    insertIndex?: number
  ) => void;

  returnStagedToInbox: (userCode: string, bucketId: string, stagedId: string) => void;
  reorderBucketItems: (userCode: string, bucketId: string, orderedIds: string[]) => void;
  updateStagedItem: (
    userCode: string,
    bucketId: string,
    stagedId: string,
    patch: Partial<ManageStagedItem>
  ) => void;
  promoteStagedItemWithSubtasks: (
    userCode: string,
    bucketId: string,
    stagedId: string,
    updatedTitle: string,
    updatedIconName: string,
    subtaskTitles: string[]
  ) => void;
  addSubtasksToStagedParent: (
    userCode: string,
    bucketId: string,
    parentStagedId: string,
    titles: string[]
  ) => void;
  addStagedSubtaskToExistingParent: (
    userCode: string,
    bucketId: string,
    existingParentId: string,
    titles: string[]
  ) => void;
  adjustStagedItemParent: (
    userCode: string,
    bucketId: string,
    stagedId: string,
    newParentId: string | null
  ) => void;
  deleteStagedItem: (userCode: string, bucketId: string, stagedId: string) => void;

  saveBucket: (
    userCode: string,
    bucketId: string,
    existingDirectChildren: ListItem[]
  ) => Promise<boolean>;
  discardBucket: (userCode: string, bucketId: string) => Promise<void>;

  // Tasks zone actions (Bottom-Left pane)
  transferInboxToTaskSection: (
    userCode: string,
    inboxId: string,
    schedule: {
      section: ManageTaskSection;
      dueDate: string;
      dueDateMillis: number | null;
      dueTime: string | null;
    }
  ) => void;
  transferListStagedToTaskSection: (
    userCode: string,
    fromBucketId: string,
    stagedId: string,
    schedule: {
      section: ManageTaskSection;
      dueDate: string;
      dueDateMillis: number | null;
      dueTime: string | null;
    }
  ) => void;
  moveStagedTaskToListBucket: (
    userCode: string,
    stagedTaskId: string,
    toBucketId: string,
    insertIndex?: number
  ) => void;
  moveTaskBetweenManageSections: (
    userCode: string,
    taskId: string,
    isStaged: boolean,
    schedule: {
      section: ManageTaskSection;
      dueDate: string;
      dueDateMillis: number | null;
      dueTime: string | null;
    }
  ) => void;
  toggleExpandedTaskSection: (userCode: string, section: ManageTaskSection) => void;
  updateStagedTask: (
    userCode: string,
    stagedTaskId: string,
    patch: Partial<ManageStagedTask>
  ) => void;
  addSubtaskToStagedTask: (
    userCode: string,
    parentStagedTaskId: string,
    payload: {
      title: string;
      notes?: string | null;
      priority?: Priority;
      dueDate: string;
      dueDateMillis: number | null;
      dueTime: string | null;
      section: ManageTaskSection;
    }
  ) => void;
  returnStagedTaskToInbox: (userCode: string, stagedTaskId: string) => void;
  deleteStagedTask: (userCode: string, stagedTaskId: string) => void;
  saveTaskSection: (userCode: string, section: ManageTaskSection) => Promise<boolean>;
  discardTaskSection: (userCode: string, section: ManageTaskSection) => Promise<void>;
}

const STORAGE_KEY_PREFIX = "kairo_manage_state_";

function readLocalSnapshot(userCode: string): ManagePersistedSnapshot | null {
  if (typeof window === "undefined" || !userCode) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${userCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ManagePersistedSnapshot;
    if (Array.isArray(parsed.inboxItems) && Array.isArray(parsed.buckets)) {
      return parsed;
    }
  } catch {
    // ignore malformed local cache
  }
  return null;
}

let remoteSyncTimer: ReturnType<typeof setTimeout> | null = null;
const activeSaveLocks = new Set<string>();
const activeTaskSectionLocks = new Set<ManageTaskSection>();

function buildFullSnapshot(
  snapshot: ManagePersistedSnapshot,
  state?: Partial<ManageState>
): ManagePersistedSnapshot {
  return {
    inboxItems: snapshot.inboxItems,
    buckets: snapshot.buckets,
    stagedTasks: snapshot.stagedTasks ?? state?.stagedTasks ?? [],
    stagedTaskMoves: snapshot.stagedTaskMoves ?? state?.stagedTaskMoves ?? [],
    openedTaskSections: snapshot.openedTaskSections ?? state?.openedTaskSections ?? [],
    expandedTaskSection:
      snapshot.expandedTaskSection !== undefined
        ? snapshot.expandedTaskSection
        : state?.expandedTaskSection ?? null,
    updatedAt: snapshot.updatedAt,
  };
}

function writeLocalSnapshot(userCode: string, snapshot: ManagePersistedSnapshot) {
  if (typeof window !== "undefined" && userCode) {
    try {
      window.localStorage.setItem(
        `${STORAGE_KEY_PREFIX}${userCode}`,
        JSON.stringify(snapshot)
      );
    } catch {
      // ignore storage quota errors
    }
  }
}

function persistSnapshot(userCode: string, snapshot: ManagePersistedSnapshot) {
  const full = buildFullSnapshot(snapshot, useManageStore.getState());
  writeLocalSnapshot(userCode, full);

  if (!userCode) return;
  if (remoteSyncTimer) clearTimeout(remoteSyncTimer);
  remoteSyncTimer = setTimeout(async () => {
    try {
      await supabase.from("manage_state").upsert({
        user_code: userCode,
        payload: JSON.stringify(full),
        updated_at: full.updatedAt,
      });
    } catch {
      // Optional table fallback: keep local persistence silently working
    }
  }, 450);
}

async function persistSnapshotNow(userCode: string, snapshot: ManagePersistedSnapshot) {
  const full = buildFullSnapshot(snapshot, useManageStore.getState());
  writeLocalSnapshot(userCode, full);
  if (!userCode) return;
  if (remoteSyncTimer) {
    clearTimeout(remoteSyncTimer);
    remoteSyncTimer = null;
  }
  try {
    await supabase.from("manage_state").upsert({
      user_code: userCode,
      payload: JSON.stringify(full),
      updated_at: full.updatedAt,
    });
  } catch {
    // Optional table fallback: keep local persistence silently working
  }
}

function getStagedDescendantIds(rootId: string, staged: ManageStagedItem[]): Set<string> {
  const result = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const s of staged) {
      if (s.parentId === curr && !result.has(s.id)) {
        result.add(s.id);
        queue.push(s.id);
      }
    }
  }
  return result;
}

export const useManageStore = create<ManageState>((set, get) => ({
  userCode: "",
  inboxItems: [],
  buckets: [],
  stagedTasks: [],
  stagedTaskMoves: [],
  openedTaskSections: [],
  expandedTaskSection: null,
  updatedAt: 0,
  initializedForUser: null,
  isSyncingRemote: false,
  savingBucketIds: [],
  savingTaskSections: [],

  initManageState: async (userCode: string) => {
    if (!userCode) return;
    const local = readLocalSnapshot(userCode);
    if (get().initializedForUser !== userCode) {
      set({
        userCode,
        inboxItems: local?.inboxItems || [],
        buckets: local?.buckets || [],
        stagedTasks: local?.stagedTasks || [],
        stagedTaskMoves: local?.stagedTaskMoves || [],
        openedTaskSections: local?.openedTaskSections || [],
        expandedTaskSection: local?.expandedTaskSection ?? null,
        updatedAt: local?.updatedAt || 0,
        initializedForUser: userCode,
      });
    }

    set({ isSyncingRemote: true });
    try {
      const { data, error } = await supabase
        .from("manage_state")
        .select("payload, updated_at")
        .eq("user_code", userCode)
        .maybeSingle();

      if (!error && data?.payload) {
        const remote =
          typeof data.payload === "string"
            ? (JSON.parse(data.payload) as ManagePersistedSnapshot)
            : (data.payload as ManagePersistedSnapshot);
        const remoteUpdated = data.updated_at || remote.updatedAt || 0;
        const currentUpdated = get().updatedAt;
        if (remoteUpdated > currentUpdated && Array.isArray(remote.inboxItems) && Array.isArray(remote.buckets)) {
          const merged: ManagePersistedSnapshot = {
            inboxItems: remote.inboxItems,
            buckets: remote.buckets,
            stagedTasks: remote.stagedTasks || [],
            stagedTaskMoves: remote.stagedTaskMoves || [],
            openedTaskSections: remote.openedTaskSections || [],
            expandedTaskSection: remote.expandedTaskSection ?? null,
            updatedAt: remoteUpdated,
          };
          set({
            userCode,
            ...merged,
          });
          writeLocalSnapshot(userCode, merged);
        }
      }
    } catch {
      // Optional table not yet created; local state remains active
    } finally {
      set({ isSyncingRemote: false });
    }
  },

  addInboxItems: (userCode: string, titles: string[]) => {
    const clean = titles.map((t) => t.trim()).filter(Boolean);
    if (clean.length === 0) return;
    const now = Date.now();
    const newItems: ManageInboxItem[] = clean.map((title, i) => ({
      id: crypto.randomUUID(),
      title,
      notes: null,
      createdAt: now + i,
      updatedAt: now + i,
    }));

    const nextInbox = [...get().inboxItems, ...newItems];
    const snapshot = { inboxItems: nextInbox, buckets: get().buckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  updateInboxItem: (userCode: string, id: string, title: string, notes?: string | null) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const now = Date.now();
    const nextInbox = get().inboxItems.map((it) =>
      it.id === id
        ? { ...it, title: trimmed, notes: notes !== undefined ? notes : it.notes, updatedAt: now }
        : it
    );
    const snapshot = { inboxItems: nextInbox, buckets: get().buckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  deleteInboxItem: (userCode: string, id: string) => {
    const now = Date.now();
    const nextInbox = get().inboxItems.filter((it) => it.id !== id);
    const snapshot = { inboxItems: nextInbox, buckets: get().buckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  openBucket: (userCode, { targetType, targetId, listId, isNewlyCreated = false }) => {
    const existing = get().buckets.find(
      (b) => b.targetType === targetType && b.targetId === targetId
    );
    if (existing) return existing;

    const now = Date.now();
    const bucket: ManageBucket = {
      bucketId: crypto.randomUUID(),
      targetType,
      targetId,
      listId,
      isNewlyCreated,
      stagedItems: [],
      orderedItemIds: [],
      createdAt: now,
    };
    const nextBuckets = [...get().buckets, bucket];
    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
    return bucket;
  },

  transferInboxToBucket: (userCode, inboxId, bucketId, parentId = null, insertIndex) => {
    const inboxItem = get().inboxItems.find((i) => i.id === inboxId);
    const targetBucket = get().buckets.find((b) => b.bucketId === bucketId);
    if (!inboxItem || !targetBucket) return;

    const now = Date.now();
    const staged: ManageStagedItem = {
      id: inboxItem.id,
      parentId,
      title: inboxItem.title,
      iconName: "list",
      notes: inboxItem.notes || null,
      targetDate: null,
      targetDateMillis: null,
      isCompleted: false,
      createdAt: inboxItem.createdAt,
      updatedAt: now,
    };

    const nextInbox = get().inboxItems.filter((i) => i.id !== inboxId);
    const nextBuckets = get().buckets.map((b) => {
      if (b.bucketId !== bucketId) return b;
      const alreadyStaged = b.stagedItems.some((s) => s.id === staged.id);
      const nextStaged = alreadyStaged ? b.stagedItems : [...b.stagedItems, staged];
      let nextOrder = b.orderedItemIds;
      if (parentId === null && !nextOrder.includes(staged.id)) {
        nextOrder = [...b.orderedItemIds];
        if (insertIndex !== undefined && insertIndex >= 0 && insertIndex <= nextOrder.length) {
          nextOrder.splice(insertIndex, 0, staged.id);
        } else {
          nextOrder.push(staged.id);
        }
      }
      return { ...b, stagedItems: nextStaged, orderedItemIds: nextOrder };
    });

    const snapshot = { inboxItems: nextInbox, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  moveStagedBetweenBuckets: (
    userCode,
    stagedId,
    fromBucketId,
    toBucketId,
    targetParentId = null,
    insertIndex
  ) => {
    if (fromBucketId === toBucketId) return;
    const fromBucket = get().buckets.find((b) => b.bucketId === fromBucketId);
    const toBucket = get().buckets.find((b) => b.bucketId === toBucketId);
    if (!fromBucket || !toBucket) return;

    const rootItem = fromBucket.stagedItems.find((s) => s.id === stagedId);
    if (!rootItem) return;

    const descIds = getStagedDescendantIds(stagedId, fromBucket.stagedItems);
    const movingIds = new Set<string>([stagedId, ...descIds]);
    const now = Date.now();

    const movingItems = fromBucket.stagedItems
      .filter((s) => movingIds.has(s.id))
      .map((s) =>
        s.id === stagedId
          ? { ...s, parentId: targetParentId, updatedAt: now }
          : { ...s, updatedAt: now }
      );

    const nextBuckets = get().buckets.map((b) => {
      if (b.bucketId === fromBucketId) {
        return {
          ...b,
          stagedItems: b.stagedItems.filter((s) => !movingIds.has(s.id)),
          orderedItemIds: b.orderedItemIds.filter((id) => !movingIds.has(id)),
        };
      }
      if (b.bucketId === toBucketId) {
        let nextOrder = b.orderedItemIds;
        if (targetParentId === null) {
          nextOrder = [...b.orderedItemIds.filter((id) => id !== stagedId)];
          if (insertIndex !== undefined && insertIndex >= 0 && insertIndex <= nextOrder.length) {
            nextOrder.splice(insertIndex, 0, stagedId);
          } else {
            nextOrder.push(stagedId);
          }
        }
        return {
          ...b,
          stagedItems: [...b.stagedItems.filter((s) => !movingIds.has(s.id)), ...movingItems],
          orderedItemIds: nextOrder,
        };
      }
      return b;
    });

    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  returnStagedToInbox: (userCode, bucketId, stagedId) => {
    const bucket = get().buckets.find((b) => b.bucketId === bucketId);
    if (!bucket) return;
    const item = bucket.stagedItems.find((s) => s.id === stagedId);
    if (!item) return;

    const descIds = getStagedDescendantIds(stagedId, bucket.stagedItems);
    const removingIds = new Set<string>([stagedId, ...descIds]);
    const now = Date.now();

    const returnedItems: ManageInboxItem[] = bucket.stagedItems
      .filter((s) => removingIds.has(s.id))
      .map((s, idx) => ({
        id: s.id,
        title: s.title,
        notes: s.notes,
        createdAt: s.createdAt,
        updatedAt: now + idx,
      }));

    const nextInbox = [...get().inboxItems, ...returnedItems];
    const nextBuckets = get().buckets.map((b) =>
      b.bucketId === bucketId
        ? {
            ...b,
            stagedItems: b.stagedItems.filter((s) => !removingIds.has(s.id)),
            orderedItemIds: b.orderedItemIds.filter((id) => !removingIds.has(id)),
          }
        : b
    );

    const snapshot = { inboxItems: nextInbox, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  reorderBucketItems: (userCode, bucketId, orderedIds) => {
    const now = Date.now();
    const nextBuckets = get().buckets.map((b) =>
      b.bucketId === bucketId ? { ...b, orderedItemIds: orderedIds } : b
    );
    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  updateStagedItem: (userCode, bucketId, stagedId, patch) => {
    const now = Date.now();
    const nextBuckets = get().buckets.map((b) => {
      if (b.bucketId !== bucketId) return b;
      return {
        ...b,
        stagedItems: b.stagedItems.map((s) =>
          s.id === stagedId ? { ...s, ...patch, updatedAt: now } : s
        ),
      };
    });
    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  promoteStagedItemWithSubtasks: (
    userCode,
    bucketId,
    stagedId,
    updatedTitle,
    updatedIconName,
    subtaskTitles
  ) => {
    const cleanSubs = subtaskTitles.map((t) => t.trim()).filter(Boolean);
    if (cleanSubs.length === 0) return;
    const now = Date.now();
    const newChildren: ManageStagedItem[] = cleanSubs.map((t, i) => ({
      id: crypto.randomUUID(),
      parentId: stagedId,
      title: t,
      iconName: "list",
      notes: null,
      targetDate: null,
      targetDateMillis: null,
      isCompleted: false,
      createdAt: now + i,
      updatedAt: now + i,
    }));

    const nextBuckets = get().buckets.map((b) => {
      if (b.bucketId !== bucketId) return b;
      return {
        ...b,
        stagedItems: [
          ...b.stagedItems.map((s) =>
            s.id === stagedId
              ? {
                  ...s,
                  title: updatedTitle.trim() || s.title,
                  iconName: updatedIconName || s.iconName,
                  updatedAt: now,
                }
              : s
          ),
          ...newChildren,
        ],
      };
    });
    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  addSubtasksToStagedParent: (userCode, bucketId, parentStagedId, titles) => {
    const clean = titles.map((t) => t.trim()).filter(Boolean);
    if (clean.length === 0) return;
    const now = Date.now();
    const newChildren: ManageStagedItem[] = clean.map((t, i) => ({
      id: crypto.randomUUID(),
      parentId: parentStagedId,
      title: t,
      iconName: "list",
      notes: null,
      targetDate: null,
      targetDateMillis: null,
      isCompleted: false,
      createdAt: now + i,
      updatedAt: now + i,
    }));

    const nextBuckets = get().buckets.map((b) =>
      b.bucketId === bucketId
        ? { ...b, stagedItems: [...b.stagedItems, ...newChildren] }
        : b
    );
    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  addStagedSubtaskToExistingParent: (userCode, bucketId, existingParentId, titles) => {
    const clean = titles.map((t) => t.trim()).filter(Boolean);
    if (clean.length === 0) return;
    const now = Date.now();
    const newChildren: ManageStagedItem[] = clean.map((t, i) => ({
      id: crypto.randomUUID(),
      parentId: existingParentId,
      title: t,
      iconName: "list",
      notes: null,
      targetDate: null,
      targetDateMillis: null,
      isCompleted: false,
      createdAt: now + i,
      updatedAt: now + i,
    }));

    const nextBuckets = get().buckets.map((b) =>
      b.bucketId === bucketId
        ? { ...b, stagedItems: [...b.stagedItems, ...newChildren] }
        : b
    );
    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  adjustStagedItemParent: (userCode, bucketId, stagedId, newParentId) => {
    const bucket = get().buckets.find((b) => b.bucketId === bucketId);
    if (!bucket) return;
    if (newParentId === stagedId) return;
    const desc = getStagedDescendantIds(stagedId, bucket.stagedItems);
    if (newParentId && desc.has(newParentId)) return;

    const now = Date.now();
    const nextBuckets = get().buckets.map((b) => {
      if (b.bucketId !== bucketId) return b;
      const nextStaged = b.stagedItems.map((s) =>
        s.id === stagedId ? { ...s, parentId: newParentId, updatedAt: now } : s
      );
      let nextOrder = b.orderedItemIds;
      if (newParentId === null && !nextOrder.includes(stagedId)) {
        nextOrder = [...nextOrder, stagedId];
      } else if (newParentId !== null) {
        nextOrder = nextOrder.filter((id) => id !== stagedId);
      }
      return { ...b, stagedItems: nextStaged, orderedItemIds: nextOrder };
    });

    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  deleteStagedItem: (userCode, bucketId, stagedId) => {
    const bucket = get().buckets.find((b) => b.bucketId === bucketId);
    if (!bucket) return;
    const desc = getStagedDescendantIds(stagedId, bucket.stagedItems);
    const removeSet = new Set([stagedId, ...desc]);
    const now = Date.now();

    const nextBuckets = get().buckets.map((b) =>
      b.bucketId === bucketId
        ? {
            ...b,
            stagedItems: b.stagedItems.filter((s) => !removeSet.has(s.id)),
            orderedItemIds: b.orderedItemIds.filter((id) => !removeSet.has(id)),
          }
        : b
    );

    const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    persistSnapshot(userCode, snapshot);
  },

  saveBucket: async (userCode, bucketId, existingDirectChildren) => {
    if (activeSaveLocks.has(bucketId)) return false;
    const bucket = get().buckets.find((b) => b.bucketId === bucketId);
    if (!bucket) return false;

    activeSaveLocks.add(bucketId);
    set((state) => ({
      savingBucketIds: state.savingBucketIds.includes(bucketId)
        ? state.savingBucketIds
        : [...state.savingBucketIds, bucketId],
    }));

    try {
      const listStore = useListStore.getState();
      const rootParentId = bucket.targetType === "item" ? bucket.targetId : null;
      // Defensive deduplication by staged item id so a staged item can never be saved twice
      const staged = Array.from(
        new Map(bucket.stagedItems.map((s) => [s.id, s])).values()
      );
      const now = Date.now();

      // Compute exact final order of direct children (existing + staged top-level items)
      const stagedTop = staged.filter((s) => s.parentId === null);
      const directIdsSet = new Set<string>([
        ...existingDirectChildren.map((e) => e.id),
        ...stagedTop.map((s) => s.id),
      ]);
      const orderedIds = [
        ...bucket.orderedItemIds.filter((id) => directIdsSet.has(id)),
        ...Array.from(directIdsSet).filter((id) => !bucket.orderedItemIds.includes(id)),
      ];
      const posMap = new Map<string, number>();
      orderedIds.forEach((id, idx) => posMap.set(id, idx));

      // Check if existing direct children changed relative order or shifted positions due to staged items before them
      const existingById = new Map(existingDirectChildren.map((e) => [e.id, e]));
      const positionedExisting = orderedIds
        .map((id) => existingById.get(id))
        .filter((x): x is ListItem => !!x)
        .map((itm) => ({ ...itm, position: posMap.get(itm.id) ?? itm.position }));
      const hasExistingPositionChange = positionedExisting.some(
        (itm) => existingById.get(itm.id)?.position !== itm.position
      );
      if (hasExistingPositionChange) {
        await listStore.reorderItems(userCode, positionedExisting);
      }

      // Insert staged items wave-by-wave (BFS: top-level first, then subtasks) in batched DB calls
      const existingIdsSet = new Set(useListStore.getState().items.map((i) => i.id));
      const stagedIdsSet = new Set(staged.map((s) => s.id));
      const insertedMap = new Map<string, string>(); // staged.id -> created ListItem.id
      const childSiblingOffset = new Map<string, number>();

      for (const item of useListStore.getState().items) {
        if (item.listId === bucket.listId && item.parentId) {
          childSiblingOffset.set(
            item.parentId,
            (childSiblingOffset.get(item.parentId) || 0) + 1
          );
        }
      }

      let remaining = [...staged];
      let guard = 0;
      while (remaining.length > 0 && guard < 15) {
        guard += 1;
        const ready: ManageStagedItem[] = [];
        const notReady: ManageStagedItem[] = [];

        for (const s of remaining) {
          const parentIsReady =
            s.parentId === null ||
            (!stagedIdsSet.has(s.parentId) && existingIdsSet.has(s.parentId)) ||
            insertedMap.has(s.parentId);
          if (parentIsReady) ready.push(s);
          else notReady.push(s);
        }

        if (ready.length === 0) break;

        const waveItems: ListItem[] = ready.map((s, idx) => {
          const resolvedParentId =
            s.parentId === null
              ? rootParentId
              : insertedMap.get(s.parentId) ?? s.parentId;
          // Reuse staged UUID when unused in list_items so DB PK prevents any duplicate insert
          const newId = !existingIdsSet.has(s.id) ? s.id : crypto.randomUUID();
          existingIdsSet.add(newId);
          insertedMap.set(s.id, newId);

          let position: number;
          if (s.parentId === null) {
            position = posMap.get(s.id) ?? idx;
          } else {
            const pKey = resolvedParentId || "__root__";
            const nextChildPos = childSiblingOffset.get(pKey) || 0;
            childSiblingOffset.set(pKey, nextChildPos + 1);
            position = nextChildPos;
          }

          return {
            id: newId,
            userCode,
            listId: bucket.listId,
            parentId: resolvedParentId,
            title: s.title.trim() || s.title,
            iconName: s.iconName || "list",
            notes: s.notes || null,
            targetDate: s.targetDate || null,
            targetDateMillis: s.targetDateMillis || null,
            isCompleted: s.isCompleted,
            position,
            completedAt: s.isCompleted ? now : null,
            createdAt: s.createdAt || now + idx,
            updatedAt: now + idx,
          };
        });

        await listStore.insertItemsBatch(waveItems);
        remaining = notReady;
      }

      // Remove saved bucket from Manage board and flush immediately to Supabase manage_state
      const nextBuckets = get().buckets.filter((b) => b.bucketId !== bucketId);
      const snapshot = { inboxItems: get().inboxItems, buckets: nextBuckets, updatedAt: Date.now() };
      set({ ...snapshot, userCode });
      await persistSnapshotNow(userCode, snapshot);
      return true;
    } finally {
      activeSaveLocks.delete(bucketId);
      set((state) => ({
        savingBucketIds: state.savingBucketIds.filter((id) => id !== bucketId),
      }));
    }
  },

  discardBucket: async (userCode, bucketId) => {
    if (activeSaveLocks.has(bucketId)) return;
    const bucket = get().buckets.find((b) => b.bucketId === bucketId);
    if (!bucket) return;

    const now = Date.now();
    // Return top-level staged items (and standalone copies of any staged children) to top tray
    const returned: ManageInboxItem[] = bucket.stagedItems
      .filter((s) => s.parentId === null || !bucket.stagedItems.some((p) => p.id === s.parentId))
      .map((s, idx) => ({
        id: s.id,
        title: s.title,
        notes: s.notes,
        createdAt: s.createdAt,
        updatedAt: now + idx,
      }));

    // If the bucket itself was newly created inside Manage, delete it completely
    if (bucket.isNewlyCreated) {
      const listStore = useListStore.getState();
      if (bucket.targetType === "list") {
        await listStore.deleteList(userCode, bucket.targetId);
      } else {
        await listStore.deleteItem(userCode, bucket.targetId, true);
      }
    }

    const existingInboxIds = new Set(get().inboxItems.map((i) => i.id));
    const nextInbox = [
      ...get().inboxItems,
      ...returned.filter((r) => !existingInboxIds.has(r.id)),
    ];
    const nextBuckets = get().buckets.filter((b) => b.bucketId !== bucketId);
    const snapshot = { inboxItems: nextInbox, buckets: nextBuckets, updatedAt: now };
    set({ ...snapshot, userCode });
    await persistSnapshotNow(userCode, snapshot);
  },

  // =======================================================
  // TASKS ZONE (Bottom-Left Pane)
  // =======================================================

  transferInboxToTaskSection: (userCode, inboxId, schedule) => {
    const inboxItem = get().inboxItems.find((i) => i.id === inboxId);
    if (!inboxItem) return;
    const now = Date.now();
    const staged: ManageStagedTask = {
      id: inboxItem.id,
      parentId: null,
      title: inboxItem.title,
      notes: inboxItem.notes || null,
      priority: "LOW",
      dueDate: schedule.dueDate,
      dueDateMillis: schedule.dueDateMillis,
      dueTime: schedule.dueTime,
      section: schedule.section,
      isCompleted: false,
      createdAt: inboxItem.createdAt,
      updatedAt: now,
    };

    const nextInbox = get().inboxItems.filter((i) => i.id !== inboxId);
    const prevStaged = get().stagedTasks;
    const nextStagedTasks = prevStaged.some((s) => s.id === staged.id)
      ? prevStaged
      : [...prevStaged, staged];
    const nextOpened = get().openedTaskSections.includes(schedule.section)
      ? get().openedTaskSections
      : [...get().openedTaskSections, schedule.section];

    const patch = {
      inboxItems: nextInbox,
      buckets: get().buckets,
      stagedTasks: nextStagedTasks,
      stagedTaskMoves: get().stagedTaskMoves,
      openedTaskSections: nextOpened,
      expandedTaskSection: schedule.section,
      updatedAt: now,
    };
    set({ ...patch, userCode });
    persistSnapshot(userCode, patch);
  },

  transferListStagedToTaskSection: (userCode, fromBucketId, stagedId, schedule) => {
    const fromBucket = get().buckets.find((b) => b.bucketId === fromBucketId);
    const source = fromBucket?.stagedItems.find((s) => s.id === stagedId);
    if (!fromBucket || !source) return;

    const now = Date.now();
    const descIds = getStagedDescendantIds(stagedId, fromBucket.stagedItems);
    const movingIds = new Set([stagedId, ...descIds]);

    const converted: ManageStagedTask[] = fromBucket.stagedItems
      .filter((s) => movingIds.has(s.id))
      .map((s) => ({
        id: s.id,
        parentId: s.id === stagedId ? null : s.parentId,
        title: s.title,
        notes: s.notes || null,
        priority: "LOW",
        dueDate: schedule.dueDate,
        dueDateMillis: schedule.dueDateMillis,
        dueTime: schedule.dueTime,
        section: schedule.section,
        isCompleted: s.isCompleted,
        createdAt: s.createdAt,
        updatedAt: now,
      }));

    const nextBuckets = get().buckets.map((b) =>
      b.bucketId === fromBucketId
        ? {
            ...b,
            stagedItems: b.stagedItems.filter((s) => !movingIds.has(s.id)),
            orderedItemIds: b.orderedItemIds.filter((id) => !movingIds.has(id)),
          }
        : b
    );
    const existingTaskIds = new Set(get().stagedTasks.map((t) => t.id));
    const nextStagedTasks = [
      ...get().stagedTasks,
      ...converted.filter((c) => !existingTaskIds.has(c.id)),
    ];
    const nextOpened = get().openedTaskSections.includes(schedule.section)
      ? get().openedTaskSections
      : [...get().openedTaskSections, schedule.section];

    const patch = {
      inboxItems: get().inboxItems,
      buckets: nextBuckets,
      stagedTasks: nextStagedTasks,
      stagedTaskMoves: get().stagedTaskMoves,
      openedTaskSections: nextOpened,
      expandedTaskSection: schedule.section,
      updatedAt: now,
    };
    set({ ...patch, userCode });
    persistSnapshot(userCode, patch);
  },

  moveStagedTaskToListBucket: (userCode, stagedTaskId, toBucketId, insertIndex) => {
    const targetBucket = get().buckets.find((b) => b.bucketId === toBucketId);
    const source = get().stagedTasks.find((t) => t.id === stagedTaskId);
    if (!targetBucket || !source) return;

    const now = Date.now();
    // Collect root staged task + any staged children
    const movingIds = new Set<string>([stagedTaskId]);
    const queue = [stagedTaskId];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const st of get().stagedTasks) {
        if (st.parentId === curr && !movingIds.has(st.id)) {
          movingIds.add(st.id);
          queue.push(st.id);
        }
      }
    }

    const convertedListItems: ManageStagedItem[] = get()
      .stagedTasks.filter((t) => movingIds.has(t.id))
      .map((t) => ({
        id: t.id,
        parentId: t.id === stagedTaskId ? null : t.parentId,
        title: t.title,
        iconName: "list",
        notes: t.notes,
        targetDate: null,
        targetDateMillis: null,
        isCompleted: t.isCompleted,
        createdAt: t.createdAt,
        updatedAt: now,
      }));

    const nextStagedTasks = get().stagedTasks.filter((t) => !movingIds.has(t.id));
    const nextBuckets = get().buckets.map((b) => {
      if (b.bucketId !== toBucketId) return b;
      const filteredExisting = b.stagedItems.filter((s) => !movingIds.has(s.id));
      let nextOrder = b.orderedItemIds.filter((id) => !movingIds.has(id));
      if (insertIndex !== undefined && insertIndex >= 0 && insertIndex <= nextOrder.length) {
        nextOrder.splice(insertIndex, 0, stagedTaskId);
      } else {
        nextOrder.push(stagedTaskId);
      }
      return {
        ...b,
        stagedItems: [...filteredExisting, ...convertedListItems],
        orderedItemIds: nextOrder,
      };
    });

    const patch = {
      inboxItems: get().inboxItems,
      buckets: nextBuckets,
      stagedTasks: nextStagedTasks,
      stagedTaskMoves: get().stagedTaskMoves,
      openedTaskSections: get().openedTaskSections,
      expandedTaskSection: get().expandedTaskSection,
      updatedAt: now,
    };
    set({ ...patch, userCode });
    persistSnapshot(userCode, patch);
  },

  moveTaskBetweenManageSections: (userCode, taskId, isStaged, schedule) => {
    const now = Date.now();
    const nextOpened = get().openedTaskSections.includes(schedule.section)
      ? get().openedTaskSections
      : [...get().openedTaskSections, schedule.section];

    if (isStaged) {
      const target = get().stagedTasks.find((t) => t.id === taskId);
      if (!target) return;
      const moveSet = new Set<string>([taskId]);
      const queue = [taskId];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const st of get().stagedTasks) {
          if (st.parentId === curr && !moveSet.has(st.id)) {
            moveSet.add(st.id);
            queue.push(st.id);
          }
        }
      }

      const nextStagedTasks = get().stagedTasks.map((t) =>
        moveSet.has(t.id)
          ? {
              ...t,
              section: schedule.section,
              dueDate: schedule.dueDate,
              dueDateMillis: schedule.dueDateMillis,
              dueTime: schedule.dueTime,
              updatedAt: now,
            }
          : t
      );
      const patch = {
        inboxItems: get().inboxItems,
        buckets: get().buckets,
        stagedTasks: nextStagedTasks,
        stagedTaskMoves: get().stagedTaskMoves,
        openedTaskSections: nextOpened,
        expandedTaskSection: schedule.section,
        updatedAt: now,
      };
      set({ ...patch, userCode });
      persistSnapshot(userCode, patch);
    } else {
      const newMove: ManageTaskMove = {
        taskId,
        targetSection: schedule.section,
        dueDate: schedule.dueDate,
        dueDateMillis: schedule.dueDateMillis,
        dueTime: schedule.dueTime,
        updatedAt: now,
      };
      const nextMoves = [
        ...get().stagedTaskMoves.filter((m) => m.taskId !== taskId),
        newMove,
      ];
      const patch = {
        inboxItems: get().inboxItems,
        buckets: get().buckets,
        stagedTasks: get().stagedTasks,
        stagedTaskMoves: nextMoves,
        openedTaskSections: nextOpened,
        expandedTaskSection: schedule.section,
        updatedAt: now,
      };
      set({ ...patch, userCode });
      persistSnapshot(userCode, patch);
    }
  },

  toggleExpandedTaskSection: (userCode, section) => {
    const now = Date.now();
    const nextExpanded = get().expandedTaskSection === section ? null : section;
    const nextOpened = get().openedTaskSections.includes(section)
      ? get().openedTaskSections
      : [...get().openedTaskSections, section];
    const patch = {
      inboxItems: get().inboxItems,
      buckets: get().buckets,
      stagedTasks: get().stagedTasks,
      stagedTaskMoves: get().stagedTaskMoves,
      openedTaskSections: nextOpened,
      expandedTaskSection: nextExpanded,
      updatedAt: now,
    };
    set({ ...patch, userCode });
    persistSnapshot(userCode, patch);
  },

  updateStagedTask: (userCode, stagedTaskId, patchItem) => {
    const now = Date.now();
    const nextStagedTasks = get().stagedTasks.map((t) =>
      t.id === stagedTaskId ? { ...t, ...patchItem, updatedAt: now } : t
    );
    const patch = {
      inboxItems: get().inboxItems,
      buckets: get().buckets,
      stagedTasks: nextStagedTasks,
      stagedTaskMoves: get().stagedTaskMoves,
      openedTaskSections: get().openedTaskSections,
      expandedTaskSection: get().expandedTaskSection,
      updatedAt: now,
    };
    set({ ...patch, userCode });
    persistSnapshot(userCode, patch);
  },

  addSubtaskToStagedTask: (userCode, parentStagedTaskId, payload) => {
    const trimmed = payload.title.trim();
    if (!trimmed) return;
    const now = Date.now();
    const sub: ManageStagedTask = {
      id: crypto.randomUUID(),
      parentId: parentStagedTaskId,
      title: trimmed,
      notes: payload.notes || null,
      priority: payload.priority || "LOW",
      dueDate: payload.dueDate,
      dueDateMillis: payload.dueDateMillis,
      dueTime: payload.dueTime,
      section: payload.section,
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
    };
    const nextStagedTasks = [...get().stagedTasks, sub];
    const patch = {
      inboxItems: get().inboxItems,
      buckets: get().buckets,
      stagedTasks: nextStagedTasks,
      stagedTaskMoves: get().stagedTaskMoves,
      openedTaskSections: get().openedTaskSections,
      expandedTaskSection: get().expandedTaskSection,
      updatedAt: now,
    };
    set({ ...patch, userCode });
    persistSnapshot(userCode, patch);
  },

  returnStagedTaskToInbox: (userCode, stagedTaskId) => {
    const target = get().stagedTasks.find((t) => t.id === stagedTaskId);
    if (!target) return;
    const now = Date.now();
    const removeSet = new Set<string>([stagedTaskId]);
    const queue = [stagedTaskId];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const st of get().stagedTasks) {
        if (st.parentId === curr && !removeSet.has(st.id)) {
          removeSet.add(st.id);
          queue.push(st.id);
        }
      }
    }

    const returned: ManageInboxItem[] = get()
      .stagedTasks.filter((t) => removeSet.has(t.id))
      .map((t, idx) => ({
        id: t.id,
        title: t.title,
        notes: t.notes,
        createdAt: t.createdAt,
        updatedAt: now + idx,
      }));
    const existingInboxIds = new Set(get().inboxItems.map((i) => i.id));
    const nextInbox = [
      ...get().inboxItems,
      ...returned.filter((r) => !existingInboxIds.has(r.id)),
    ];
    const nextStagedTasks = get().stagedTasks.filter((t) => !removeSet.has(t.id));

    const patch = {
      inboxItems: nextInbox,
      buckets: get().buckets,
      stagedTasks: nextStagedTasks,
      stagedTaskMoves: get().stagedTaskMoves,
      openedTaskSections: get().openedTaskSections,
      expandedTaskSection: get().expandedTaskSection,
      updatedAt: now,
    };
    set({ ...patch, userCode });
    persistSnapshot(userCode, patch);
  },

  deleteStagedTask: (userCode, stagedTaskId) => {
    const now = Date.now();
    const removeSet = new Set<string>([stagedTaskId]);
    const queue = [stagedTaskId];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const st of get().stagedTasks) {
        if (st.parentId === curr && !removeSet.has(st.id)) {
          removeSet.add(st.id);
          queue.push(st.id);
        }
      }
    }
    const nextStagedTasks = get().stagedTasks.filter((t) => !removeSet.has(t.id));
    const patch = {
      inboxItems: get().inboxItems,
      buckets: get().buckets,
      stagedTasks: nextStagedTasks,
      stagedTaskMoves: get().stagedTaskMoves,
      openedTaskSections: get().openedTaskSections,
      expandedTaskSection: get().expandedTaskSection,
      updatedAt: now,
    };
    set({ ...patch, userCode });
    persistSnapshot(userCode, patch);
  },

  saveTaskSection: async (userCode, section) => {
    if (activeTaskSectionLocks.has(section)) return false;
    activeTaskSectionLocks.add(section);
    set((state) => ({
      savingTaskSections: state.savingTaskSections.includes(section)
        ? state.savingTaskSections
        : [...state.savingTaskSections, section],
    }));

    try {
      const taskStore = useTaskStore.getState();
      const now = Date.now();

      // 1. Collect deduplicated staged tasks in this section
      const sectionStaged = Array.from(
        new Map(
          get()
            .stagedTasks.filter((t) => t.section === section)
            .map((t) => [t.id, t])
        ).values()
      );
      const sectionMoves = get().stagedTaskMoves.filter((m) => m.targetSection === section);

      // 2. Batch-insert staged tasks wave-by-wave (parent first, then subtasks), reusing unused UUIDs
      const existingIdsSet = new Set(taskStore.tasks.map((t) => t.id));
      const stagedIdsSet = new Set(sectionStaged.map((s) => s.id));
      const insertedMap = new Map<string, string>();
      let nextPos = taskStore.tasks.length;
      let remaining = [...sectionStaged];
      let guard = 0;

      while (remaining.length > 0 && guard < 15) {
        guard += 1;
        const ready: ManageStagedTask[] = [];
        const notReady: ManageStagedTask[] = [];
        for (const s of remaining) {
          const parentReady =
            s.parentId === null ||
            (!stagedIdsSet.has(s.parentId) && existingIdsSet.has(s.parentId)) ||
            insertedMap.has(s.parentId);
          if (parentReady) ready.push(s);
          else notReady.push(s);
        }
        if (ready.length === 0) break;

        const waveTasks: Task[] = ready.map((s, idx) => {
          const resolvedParentId =
            s.parentId === null ? null : insertedMap.get(s.parentId) ?? s.parentId;
          const newId = !existingIdsSet.has(s.id) ? s.id : crypto.randomUUID();
          existingIdsSet.add(newId);
          insertedMap.set(s.id, newId);
          return {
            id: newId,
            title: s.title.trim() || s.title,
            notes: s.notes || null,
            priority: s.priority || "LOW",
            dueDate: s.dueDate,
            dueDateMillis: s.dueDateMillis,
            dueTime: s.dueTime,
            location: null,
            attachmentName: null,
            attachmentUri: null,
            isCompleted: s.isCompleted,
            section: determineTaskSection(s.dueDate, s.dueDateMillis, s.dueTime, now),
            createdAt: s.createdAt || now + idx,
            updatedAt: now + idx,
            completedAt: s.isCompleted ? now : null,
            alarmToneUri: null,
            alarmToneTitle: "Default Alarm Tone",
            repeatType: null,
            repeatDays: null,
            repeatDates: null,
            parentId: resolvedParentId,
            position: nextPos++,
            latitude: null,
            longitude: null,
            locationRadius: 500,
            snoozeUntilMillis: null,
            userCode,
          };
        });

        await taskStore.insertTasksBatch(userCode, waveTasks);
        remaining = notReady;
      }

      // 3. Apply staged existing-task moves targeting this section
      if (sectionMoves.length > 0) {
        await useTaskStore.getState().batchUpdateTasksSchedule(
          userCode,
          sectionMoves.map((m) => ({
            id: m.taskId,
            dueDate: m.dueDate,
            dueDateMillis: m.dueDateMillis,
            dueTime: m.dueTime,
            section: determineTaskSection(m.dueDate, m.dueDateMillis, m.dueTime, now),
          }))
        );
      }

      // 4. Close section and flush manage_state immediately
      const nextStagedTasks = get().stagedTasks.filter((t) => t.section !== section);
      const nextMoves = get().stagedTaskMoves.filter((m) => m.targetSection !== section);
      const nextOpened = get().openedTaskSections.filter((s) => s !== section);
      const nextExpanded =
        get().expandedTaskSection === section ? (nextOpened[0] ?? null) : get().expandedTaskSection;

      const snapshot = {
        inboxItems: get().inboxItems,
        buckets: get().buckets,
        stagedTasks: nextStagedTasks,
        stagedTaskMoves: nextMoves,
        openedTaskSections: nextOpened,
        expandedTaskSection: nextExpanded,
        updatedAt: Date.now(),
      };
      set({ ...snapshot, userCode });
      await persistSnapshotNow(userCode, snapshot);
      return true;
    } finally {
      activeTaskSectionLocks.delete(section);
      set((state) => ({
        savingTaskSections: state.savingTaskSections.filter((s) => s !== section),
      }));
    }
  },

  discardTaskSection: async (userCode, section) => {
    if (activeTaskSectionLocks.has(section)) return;
    const now = Date.now();
    const sectionStaged = get().stagedTasks.filter((t) => t.section === section);
    const returned: ManageInboxItem[] = sectionStaged
      .filter((t) => t.parentId === null || !sectionStaged.some((p) => p.id === t.parentId))
      .map((t, idx) => ({
        id: t.id,
        title: t.title,
        notes: t.notes,
        createdAt: t.createdAt,
        updatedAt: now + idx,
      }));

    const existingInboxIds = new Set(get().inboxItems.map((i) => i.id));
    const nextInbox = [
      ...get().inboxItems,
      ...returned.filter((r) => !existingInboxIds.has(r.id)),
    ];
    const nextStagedTasks = get().stagedTasks.filter((t) => t.section !== section);
    const nextMoves = get().stagedTaskMoves.filter((m) => m.targetSection !== section);
    const nextOpened = get().openedTaskSections.filter((s) => s !== section);
    const nextExpanded =
      get().expandedTaskSection === section ? (nextOpened[0] ?? null) : get().expandedTaskSection;

    const snapshot = {
      inboxItems: nextInbox,
      buckets: get().buckets,
      stagedTasks: nextStagedTasks,
      stagedTaskMoves: nextMoves,
      openedTaskSections: nextOpened,
      expandedTaskSection: nextExpanded,
      updatedAt: now,
    };
    set({ ...snapshot, userCode });
    await persistSnapshotNow(userCode, snapshot);
  },
}));
