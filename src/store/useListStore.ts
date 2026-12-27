import { create } from "zustand";
import {
  TaskList,
  TaskListDto,
  ListItem,
  ListItemDto,
  ListItemLog,
  GotoTarget,
  SublistStyle,
  ListShareRecord,
  ShareTargetType,
} from "@/types";
import { supabase } from "@/lib/supabase";
import { parseItemMetadata, serializeItemMetadata } from "@/lib/listMetadata";
import { generateRandomHexToken } from "@/lib/shareUtils";

interface ListStoreState {
  lists: TaskList[];
  items: ListItem[];
  selectedListId: string | null;
  isLoading: boolean;
  error: string | null;
  isSelectionMode: boolean;
  selectedListIds: Set<string>;
  selectedItemIds: Set<string>;
  searchQuery: string;
  itemSearchQuery: string;
  completedSectionExpanded: boolean;

  // PIN Lock & Unlocked State (supports both root TaskLists and nested parent ListItems)
  lockedListPins: Record<string, string>; // listOrItemId -> pin
  unlockedListIds: Set<string>; // Session-based set of unlocked listOrItemIds
  fetchListPins: (userCode: string, force?: boolean) => Promise<void>;
  setListPin: (userCode: string, listOrItemId: string, pin: string) => Promise<void>;
  removeListPin: (userCode: string, listOrItemId: string) => Promise<void>;
  unlockListTemporarily: (listOrItemId: string) => void;
  lockListAgain: (listOrItemId: string) => void;
  lockAllInList: (listId: string) => void;
  isListLocked: (listId: string) => boolean;
  isItemDirectlyLocked: (itemId: string) => boolean;
  isItemOrAncestorLocked: (itemId: string) => boolean;
  getFirstLockedTargetForItem: (
    itemId: string
  ) => { type: "LIST" | "ITEM"; id: string; title: string } | null;

  // Share Links (supports both root TaskLists and any parent ListItem)
  sharedLinks: Record<string, ListShareRecord>; // targetId -> ListShareRecord
  fetchListShares: (userCode: string, force?: boolean) => Promise<void>;
  createOrGetShareLink: (
    userCode: string,
    targetType: ShareTargetType,
    targetId: string,
    listId: string
  ) => Promise<ListShareRecord | null>;
  revokeShareLink: (userCode: string, targetId: string) => Promise<void>;

  // List & Item Image Attachments
  listImages: Record<string, string[]>;
  fetchListImages: (userCode: string) => Promise<void>;
  setListImages: (userCode: string, listId: string, images: string[]) => Promise<void>;
  attachImagesToList: (userCode: string, listId: string, newImages: string[]) => Promise<void>;
  removeImageFromList: (userCode: string, listId: string, imageIndex: number) => Promise<void>;
  attachImagesToItem: (userCode: string, itemId: string, newImages: string[]) => Promise<void>;
  removeImageFromItem: (userCode: string, itemId: string, imageIndex: number) => Promise<void>;

  // Actions
  fetchLists: (userCode: string, force?: boolean) => Promise<void>;
  fetchItems: (userCode: string, force?: boolean) => Promise<void>;
  subscribeRealtime: (userCode: string) => () => void;
  createList: (userCode: string, name: string, iconName: string, images?: string[]) => Promise<TaskList | null>;
  updateList: (userCode: string, id: string, name: string, iconName: string, images?: string[]) => Promise<void>;
  deleteList: (userCode: string, id: string) => Promise<void>;
  batchDeleteLists: (userCode: string, listIds: string[]) => Promise<void>;
  reorderLists: (userCode: string, reorderedLists: TaskList[]) => Promise<void>;
  moveListIntoList: (
    userCode: string,
    sourceListId: string,
    targetListId: string
  ) => Promise<void>;
  moveListsIntoList: (
    userCode: string,
    sourceListIds: string[],
    targetListId: string
  ) => Promise<void>;
  copyListsIntoList: (
    userCode: string,
    sourceListIds: string[],
    targetListId: string
  ) => Promise<void>;

  // List Item Actions
  createItem: (
    userCode: string,
    listId: string,
    title: string,
    parentId?: string | null,
    notes?: string | null,
    targetDate?: string | null,
    targetDateMillis?: number | null,
    iconName?: string
  ) => Promise<ListItem | null>;
  createMultipleItems: (
    userCode: string,
    listId: string,
    titles: string[],
    parentId?: string | null
  ) => Promise<void>;
  insertItemsBatch: (items: ListItem[]) => Promise<void>;
  updateItem: (userCode: string, itemId: string, patch: Partial<ListItem>) => Promise<void>;
  updateItemGotos: (userCode: string, itemId: string, gotos: GotoTarget[]) => Promise<void>;
  toggleItemCompletion: (userCode: string, itemId: string) => Promise<void>;
  deleteItem: (userCode: string, itemId: string, cascade: boolean) => Promise<void>;
  batchDeleteItems: (userCode: string, itemIds: string[]) => Promise<void>;
  batchCompleteItems: (userCode: string, itemIds: string[]) => Promise<void>;
  adjustItemParent: (
    userCode: string,
    itemId: string,
    newParentId: string | null,
    moveChildren?: boolean
  ) => Promise<void>;
  batchAdjustItemParent: (
    userCode: string,
    itemIds: string[],
    newParentId: string | null
  ) => Promise<void>;
  moveItemsToParent: (
    userCode: string,
    itemIds: string[],
    targetListId: string,
    newParentId: string | null,
    moveSubtasks: boolean
  ) => Promise<void>;
  copyItemsToParent: (
    userCode: string,
    itemIds: string[],
    targetListId: string,
    newParentId: string | null,
    copySubtasks: boolean
  ) => Promise<void>;
  duplicateItem: (userCode: string, itemId: string) => Promise<ListItem | null>;
  convertItemToStandaloneList: (
    userCode: string,
    itemId: string
  ) => Promise<TaskList | null>;
  convertLeafToParentWithSubtasks: (
    userCode: string,
    itemId: string,
    updatedTitle: string,
    updatedIconName: string,
    subtaskTitles: string[],
    sublistStyle?: SublistStyle
  ) => Promise<void>;
  reorderItems: (userCode: string, reorderedItems: ListItem[]) => Promise<void>;

  // Selection & UI
  setSelectedListId: (listId: string | null) => void;
  setSearchQuery: (query: string) => void;
  setItemSearchQuery: (query: string) => void;
  enterSelectionMode: () => void;
  exitSelectionMode: () => void;
  toggleSelectList: (listId: string) => void;
  selectAllLists: (listIds: string[]) => void;
  toggleSelectItem: (itemId: string) => void;
  selectAllItems: (itemIds: string[]) => void;
  pruneSelection: (validListIds: Set<string>, validItemIds: Set<string>) => void;
  clearSelection: () => void;
  toggleCompletedSection: () => void;
}

function dtoListToDomain(dto: TaskListDto): TaskList {
  return {
    id: dto.id,
    userCode: dto.user_code,
    name: dto.name,
    iconName: dto.icon_name || "list",
    position: dto.position ?? 0,
    createdAt: dto.created_at ?? Date.now(),
    updatedAt: dto.updated_at ?? Date.now(),
  };
}

function listDomainToDto(list: TaskList): TaskListDto {
  return {
    id: list.id,
    user_code: list.userCode,
    name: list.name,
    icon_name: list.iconName,
    position: list.position,
    created_at: list.createdAt,
    updated_at: list.updatedAt,
  };
}

function dtoItemToDomain(dto: ListItemDto): ListItem {
  const { notes, images, sublistStyle, logs, gotos } = parseItemMetadata(dto.notes);
  return {
    id: dto.id,
    userCode: dto.user_code,
    listId: dto.list_id,
    parentId: dto.parent_id ?? null,
    title: dto.title,
    iconName: dto.icon_name || "list",
    sublistStyle,
    notes: notes,
    targetDate: dto.target_date ?? null,
    targetDateMillis: dto.target_date_millis ?? null,
    isCompleted: dto.is_completed ?? false,
    position: dto.position ?? 0,
    completedAt: dto.completed_at ?? null,
    createdAt: dto.created_at ?? Date.now(),
    updatedAt: dto.updated_at ?? Date.now(),
    images: images,
    logs,
    gotos,
  };
}

function itemDomainToDto(item: ListItem): ListItemDto {
  return {
    id: item.id,
    user_code: item.userCode,
    list_id: item.listId,
    parent_id: item.parentId,
    title: item.title,
    icon_name: item.iconName,
    notes: serializeItemMetadata(item.notes, item.images, item.sublistStyle, item.logs, item.gotos),
    target_date: item.targetDate,
    target_date_millis: item.targetDateMillis,
    is_completed: item.isCompleted,
    position: item.position,
    completed_at: item.completedAt,
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

function buildItemLocationPath(
  listId: string,
  parentId: string | null | undefined,
  lists: TaskList[],
  allItems: ListItem[]
): string {
  const listName = lists.find((l) => l.id === listId)?.name || "List";
  if (!parentId) {
    return `${listName} (Top-Level)`;
  }
  const byId = new Map(allItems.map((i) => [i.id, i]));
  const chain: string[] = [];
  let curr: string | null | undefined = parentId;
  const visited = new Set<string>();
  while (curr && !visited.has(curr)) {
    visited.add(curr);
    const node = byId.get(curr);
    if (!node) break;
    chain.unshift(node.title);
    curr = node.parentId;
  }
  return chain.length > 0 ? `${listName} › ${chain.join(" › ")}` : `${listName} (Top-Level)`;
}

function appendItemLog(
  existingLogs: ListItemLog[] | undefined,
  entry: ListItemLog
): ListItemLog[] {
  return [...(existingLogs || []), entry].slice(-30);
}

export function getItemDescendantIds(itemId: string, allItems: ListItem[]): Set<string> {
  const result = new Set<string>();
  const queue = [itemId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const item of allItems) {
      if (item.parentId === current && !result.has(item.id)) {
        result.add(item.id);
        queue.push(item.id);
      }
    }
  }
  return result;
}

export function sortListsByRecent(lists: TaskList[]): TaskList[] {
  return [...lists].sort((a, b) => {
    const diff = (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
    if (diff !== 0) return diff;
    return (a.position ?? 0) - (b.position ?? 0);
  });
}

function withBumpedLists(lists: TaskList[], listIds: string[], ts: number): TaskList[] {
  const idSet = new Set(listIds.filter(Boolean));
  if (idSet.size === 0) return lists;
  return sortListsByRecent(
    lists.map((l) => (idSet.has(l.id) ? { ...l, updatedAt: Math.max(l.updatedAt || 0, ts) } : l))
  );
}

async function persistTouchLists(listIds: string[], ts: number): Promise<void> {
  const uniqueIds = Array.from(new Set(listIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  await Promise.all(
    uniqueIds.map((listId) =>
      supabase
        .from("task_lists")
        .update({ updated_at: ts })
        .eq("id", listId)
        .then(({ error }) => {
          if (error) console.error("Failed to bump list updated_at:", error);
        })
    )
  );
}

let listsInFlight: Promise<void> | null = null;
let listsLastFetchedAt = 0;
let listsLastUserCode = "";
let itemsInFlight: Promise<void> | null = null;
let itemsLastFetchedAt = 0;
let itemsLastUserCode = "";
let pinsInFlight: Promise<void> | null = null;
let pinsLastFetchedAt = 0;
let pinsLastUserCode = "";
let sharesInFlight: Promise<void> | null = null;
let sharesLastFetchedAt = 0;
let sharesLastUserCode = "";
const LIST_FETCH_COOLDOWN_MS = 8000;

export const useListStore = create<ListStoreState>((set, get) => ({
  lists: [],
  items: [],
  selectedListId: null,
  isLoading: false,
  error: null,
  isSelectionMode: false,
  selectedListIds: new Set<string>(),
  selectedItemIds: new Set<string>(),
  searchQuery: "",
  itemSearchQuery: "",
  completedSectionExpanded: true,
  lockedListPins: {},
  unlockedListIds: new Set<string>(),
  sharedLinks: {},
  listImages: {},

  fetchListImages: async (userCode: string) => {
    if (!userCode) return;
    try {
      if (typeof window !== "undefined") {
        const local = localStorage.getItem(`kairo_list_images_${userCode}`);
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (parsed && typeof parsed === "object") {
              set({ listImages: parsed });
              set((state) => ({
                lists: state.lists.map((l) => ({
                  ...l,
                  images: parsed[l.id] || l.images || [],
                })),
              }));
            }
          } catch {}
        }
      }

      const configId = `sys_kairo_list_images_${userCode}`;
      const { data, error } = await supabase
        .from("tasks")
        .select("notes")
        .eq("id", configId)
        .maybeSingle();

      if (!error && data && data.notes) {
        try {
          const parsed = JSON.parse(data.notes);
          if (parsed && typeof parsed === "object") {
            set({ listImages: parsed });
            if (typeof window !== "undefined") {
              localStorage.setItem(`kairo_list_images_${userCode}`, JSON.stringify(parsed));
            }
            set((state) => ({
              lists: state.lists.map((l) => ({
                ...l,
                images: parsed[l.id] || l.images || [],
              })),
            }));
          }
        } catch {}
      }
    } catch (e) {
      console.error("Error fetching list images:", e);
    }
  },

  setListImages: async (userCode: string, listId: string, images: string[]) => {
    if (!userCode || !listId) return;
    const current = { ...get().listImages, [listId]: images };
    set({ listImages: current });
    if (typeof window !== "undefined") {
      localStorage.setItem(`kairo_list_images_${userCode}`, JSON.stringify(current));
    }
    const now = Date.now();
    set((state) => ({
      lists: sortListsByRecent(
        state.lists.map((l) => (l.id === listId ? { ...l, images, updatedAt: now } : l))
      ),
    }));

    try {
      await persistTouchLists([listId], now);
      const configId = `sys_kairo_list_images_${userCode}`;
      const payload = {
        id: configId,
        user_code: userCode,
        title: "__SYSTEM_LIST_IMAGES__",
        notes: JSON.stringify(current),
        due_date: "2099-01-01",
        due_time: "12:00",
        section: "TODAY",
        is_completed: false,
        updated_at: now,
      };
      await supabase.from("tasks").upsert(payload, { onConflict: "id" });
    } catch (e) {
      console.error("Error saving list images to cloud:", e);
    }
  },

  attachImagesToList: async (userCode: string, listId: string, newImages: string[]) => {
    if (!userCode || !listId || !newImages || newImages.length === 0) return;
    const currentList = get().lists.find((l) => l.id === listId);
    const existing = currentList?.images || get().listImages[listId] || [];
    const combined = [...existing, ...newImages];
    await get().setListImages(userCode, listId, combined);
  },

  removeImageFromList: async (userCode: string, listId: string, imageIndex: number) => {
    if (!userCode || !listId) return;
    const currentList = get().lists.find((l) => l.id === listId);
    const existing = currentList?.images || get().listImages[listId] || [];
    const updated = existing.filter((_, idx) => idx !== imageIndex);
    await get().setListImages(userCode, listId, updated);
  },

  attachImagesToItem: async (userCode: string, itemId: string, newImages: string[]) => {
    if (!userCode || !itemId || !newImages || newImages.length === 0) return;
    const currentItem = get().items.find((i) => i.id === itemId);
    if (!currentItem) return;
    const existing = currentItem.images || [];
    const combined = [...existing, ...newImages];
    await get().updateItem(userCode, itemId, { images: combined });
  },

  removeImageFromItem: async (userCode: string, itemId: string, imageIndex: number) => {
    if (!userCode || !itemId) return;
    const currentItem = get().items.find((i) => i.id === itemId);
    if (!currentItem) return;
    const existing = currentItem.images || [];
    const updated = existing.filter((_, idx) => idx !== imageIndex);
    await get().updateItem(userCode, itemId, { images: updated });
  },

  fetchListPins: async (userCode: string, force = false) => {
    if (!userCode) return;
    if (pinsInFlight && pinsLastUserCode === userCode) return pinsInFlight;
    const now = Date.now();
    if (!force && pinsLastUserCode === userCode && now - pinsLastFetchedAt < LIST_FETCH_COOLDOWN_MS) {
      return;
    }
    pinsLastUserCode = userCode;
    pinsInFlight = (async () => {
      try {
        const configId = `sys_kairo_list_pins_${userCode}`;
        const { data, error } = await supabase
          .from("tasks")
          .select("notes")
          .eq("id", configId)
          .maybeSingle();

        pinsLastFetchedAt = Date.now();
        if (!error && data && data.notes) {
          try {
            const parsed = JSON.parse(data.notes);
            if (parsed && typeof parsed === "object") {
              set({ lockedListPins: parsed });
            }
          } catch {}
        }
      } catch (e) {
        console.error("Error fetching list pins:", e);
      } finally {
        pinsInFlight = null;
      }
    })();
    return pinsInFlight;
  },

  setListPin: async (userCode: string, listId: string, pin: string) => {
    if (!userCode || !listId || !pin) return;
    const current = { ...get().lockedListPins };
    current[listId] = pin;
    set({ lockedListPins: current });

    // Also remove from unlockedListIds if it was there
    const unlocked = new Set(get().unlockedListIds);
    unlocked.delete(listId);
    set({ unlockedListIds: unlocked });

    try {
      const configId = `sys_kairo_list_pins_${userCode}`;
      const payload = {
        id: configId,
        user_code: userCode,
        title: "__SYSTEM_LIST_PINS__",
        notes: JSON.stringify(current),
        due_date: "2099-01-01",
        due_time: "12:00",
        section: "TODAY",
        is_completed: false,
        updated_at: Date.now(),
      };
      await supabase.from("tasks").upsert(payload, { onConflict: "id" });
    } catch (e) {
      console.error("Error saving list pin to cloud:", e);
    }
  },

  removeListPin: async (userCode: string, listId: string) => {
    if (!userCode || !listId) return;
    const current = { ...get().lockedListPins };
    delete current[listId];
    set({ lockedListPins: current });

    const unlocked = new Set(get().unlockedListIds);
    unlocked.delete(listId);
    set({ unlockedListIds: unlocked });

    try {
      const configId = `sys_kairo_list_pins_${userCode}`;
      const payload = {
        id: configId,
        user_code: userCode,
        title: "__SYSTEM_LIST_PINS__",
        notes: JSON.stringify(current),
        due_date: "2099-01-01",
        due_time: "12:00",
        section: "TODAY",
        is_completed: false,
        updated_at: Date.now(),
      };
      await supabase.from("tasks").upsert(payload, { onConflict: "id" });
    } catch (e) {
      console.error("Error removing list pin from cloud:", e);
    }
  },

  unlockListTemporarily: (listId: string) => {
    const unlocked = new Set(get().unlockedListIds);
    unlocked.add(listId);
    set({ unlockedListIds: unlocked });
  },

  lockListAgain: (listId: string) => {
    const unlocked = new Set(get().unlockedListIds);
    unlocked.delete(listId);
    set({ unlockedListIds: unlocked });
  },

  lockAllInList: (listId: string) => {
    const unlocked = new Set(get().unlockedListIds);
    unlocked.delete(listId);
    for (const it of get().items) {
      if (it.listId === listId) {
        unlocked.delete(it.id);
      }
    }
    set({ unlockedListIds: unlocked });
  },

  isListLocked: (listId: string) => {
    const pin = get().lockedListPins[listId];
    if (!pin) return false;
    // If it has a pin and is not currently temporarily unlocked in this session
    return !get().unlockedListIds.has(listId);
  },

  isItemDirectlyLocked: (itemId: string) => {
    const pin = get().lockedListPins[itemId];
    if (!pin) return false;
    return !get().unlockedListIds.has(itemId);
  },

  isItemOrAncestorLocked: (itemId: string) => {
    return get().getFirstLockedTargetForItem(itemId) !== null;
  },

  getFirstLockedTargetForItem: (itemId: string) => {
    const { items, lists, lockedListPins, unlockedListIds } = get();
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const target = itemMap.get(itemId);
    if (!target) return null;

    if (lockedListPins[target.listId] && !unlockedListIds.has(target.listId)) {
      const rootList = lists.find((l) => l.id === target.listId);
      return { type: "LIST", id: target.listId, title: rootList?.name || "List" };
    }

    const chain: ListItem[] = [];
    let curr: ListItem | undefined = target;
    const visited = new Set<string>();
    while (curr && !visited.has(curr.id)) {
      visited.add(curr.id);
      chain.unshift(curr);
      curr = curr.parentId ? itemMap.get(curr.parentId) : undefined;
    }

    for (const node of chain) {
      if (lockedListPins[node.id] && !unlockedListIds.has(node.id)) {
        return { type: "ITEM", id: node.id, title: node.title };
      }
    }
    return null;
  },

  fetchListShares: async (userCode: string, force = false) => {
    if (!userCode) return;
    if (sharesInFlight && sharesLastUserCode === userCode) return sharesInFlight;
    const now = Date.now();
    if (!force && sharesLastUserCode === userCode && now - sharesLastFetchedAt < LIST_FETCH_COOLDOWN_MS) {
      return;
    }
    sharesLastUserCode = userCode;
    sharesInFlight = (async () => {
      try {
        const configId = `sys_kairo_list_shares_${userCode}`;
        const { data, error } = await supabase
          .from("tasks")
          .select("notes")
          .eq("id", configId)
          .maybeSingle();

        sharesLastFetchedAt = Date.now();
        if (!error && data && data.notes) {
          try {
            const parsed = JSON.parse(data.notes);
            if (parsed && typeof parsed === "object") {
              set({ sharedLinks: parsed });
            }
          } catch {}
        }
      } catch (e) {
        console.error("Error fetching list shares:", e);
      } finally {
        sharesInFlight = null;
      }
    })();
    return sharesInFlight;
  },

  createOrGetShareLink: async (
    userCode: string,
    targetType: ShareTargetType,
    targetId: string,
    listId: string
  ) => {
    if (!userCode || !targetId || !listId) return null;
    const existing = get().sharedLinks[targetId];
    if (existing && existing.token && existing.secret) {
      try {
        await supabase.from("tasks").upsert(
          {
            id: `sys_kairo_share_${existing.token}`,
            user_code: userCode,
            title: "__SYSTEM_SHARE_TOKEN__",
            notes: JSON.stringify({
              ...existing,
              userCode,
            }),
            due_date: "2099-01-01",
            due_time: "12:00",
            section: "TODAY",
            is_completed: false,
            updated_at: Date.now(),
          },
          { onConflict: "id" }
        );
      } catch {}
      return existing;
    }

    const token = generateRandomHexToken(16);
    const secret = generateRandomHexToken(16);
    const now = Date.now();
    const record: ListShareRecord = {
      token,
      secret,
      targetType,
      targetId,
      listId,
      createdAt: now,
    };

    const nextShares = { ...get().sharedLinks, [targetId]: record };
    set({ sharedLinks: nextShares });

    try {
      await supabase.from("tasks").upsert(
        {
          id: `sys_kairo_share_${token}`,
          user_code: userCode,
          title: "__SYSTEM_SHARE_TOKEN__",
          notes: JSON.stringify({
            ...record,
            userCode,
          }),
          due_date: "2099-01-01",
          due_time: "12:00",
          section: "TODAY",
          is_completed: false,
          created_at: now,
          updated_at: now,
        },
        { onConflict: "id" }
      );

      await supabase.from("tasks").upsert(
        {
          id: `sys_kairo_list_shares_${userCode}`,
          user_code: userCode,
          title: "__SYSTEM_LIST_SHARES__",
          notes: JSON.stringify(nextShares),
          due_date: "2099-01-01",
          due_time: "12:00",
          section: "TODAY",
          is_completed: false,
          updated_at: now,
        },
        { onConflict: "id" }
      );
    } catch (e) {
      console.error("Error creating share link:", e);
    }
    return record;
  },

  revokeShareLink: async (userCode: string, targetId: string) => {
    if (!userCode || !targetId) return;
    const existing = get().sharedLinks[targetId];
    const nextShares = { ...get().sharedLinks };
    delete nextShares[targetId];
    set({ sharedLinks: nextShares });

    try {
      if (existing?.token) {
        await supabase.from("tasks").delete().eq("id", `sys_kairo_share_${existing.token}`);
      }
      await supabase.from("tasks").upsert(
        {
          id: `sys_kairo_list_shares_${userCode}`,
          user_code: userCode,
          title: "__SYSTEM_LIST_SHARES__",
          notes: JSON.stringify(nextShares),
          due_date: "2099-01-01",
          due_time: "12:00",
          section: "TODAY",
          is_completed: false,
          updated_at: Date.now(),
        },
        { onConflict: "id" }
      );
    } catch (e) {
      console.error("Error revoking share link:", e);
    }
  },

  fetchLists: async (userCode: string, force = false) => {
    if (!userCode) return;
    if (listsInFlight && listsLastUserCode === userCode) return listsInFlight;
    const now = Date.now();
    if (
      !force &&
      listsLastUserCode === userCode &&
      get().lists.length > 0 &&
      now - listsLastFetchedAt < LIST_FETCH_COOLDOWN_MS
    ) {
      return;
    }
    if (get().lists.length === 0) {
      set({ isLoading: true, error: null });
    }
    listsLastUserCode = userCode;
    listsInFlight = (async () => {
      try {
        const { data, error } = await supabase
          .from("task_lists")
          .select("*")
          .eq("user_code", userCode)
          .order("position", { ascending: true });

        if (error) {
          set({ error: error.message, isLoading: false });
          return;
        }
        const fetchedLists = (data || []).map(dtoListToDomain);
        const currentLists = get().lists;
        const currentMap = new Map(currentLists.map((l) => [l.id, l]));
        const mergedLists = fetchedLists.map((serverList) => {
          const local = currentMap.get(serverList.id);
          if (local && (local.updatedAt || 0) > (serverList.updatedAt || 0)) {
            return local;
          }
          return serverList;
        });
        for (const local of currentLists) {
          if (!mergedLists.some((l) => l.id === local.id) && Date.now() - (local.createdAt || 0) < 15000) {
            mergedLists.push(local);
          }
        }
        const allListImages = get().listImages;
        const finalLists = sortListsByRecent(
          mergedLists.map((l) => ({
            ...l,
            images: l.images && l.images.length > 0 ? l.images : (allListImages[l.id] || []),
          }))
        );
        listsLastFetchedAt = Date.now();
        set({ lists: finalLists, isLoading: false });
        // Also fetch latest cloud list images
        get().fetchListImages(userCode);
      } catch (err: unknown) {
        set({
          error: err instanceof Error ? err.message : "Failed to load lists",
          isLoading: false,
        });
      } finally {
        listsInFlight = null;
      }
    })();
    return listsInFlight;
  },

  fetchItems: async (userCode: string, force = false) => {
    if (!userCode) return;
    if (itemsInFlight && itemsLastUserCode === userCode) return itemsInFlight;
    const now = Date.now();
    if (
      !force &&
      itemsLastUserCode === userCode &&
      get().items.length > 0 &&
      now - itemsLastFetchedAt < LIST_FETCH_COOLDOWN_MS
    ) {
      return;
    }
    itemsLastUserCode = userCode;
    itemsInFlight = (async () => {
      try {
        const { data, error } = await supabase
          .from("list_items")
          .select("*")
          .eq("user_code", userCode)
          .order("position", { ascending: true });

        if (error) {
          console.error("Failed to load list items:", error);
          return;
        }
        const fetchedItems = (data || []).map(dtoItemToDomain);
        const currentItems = get().items;
        const currentMap = new Map(currentItems.map((i) => [i.id, i]));
        const mergedItems = fetchedItems.map((serverItem) => {
          const local = currentMap.get(serverItem.id);
          if (local && (local.updatedAt || 0) > (serverItem.updatedAt || 0)) {
            return local;
          }
          if (local?.logs && local.logs.length > 0) {
            const seenIds = new Set((serverItem.logs || []).map((l) => l.id));
            const mergedLogs = [
              ...(serverItem.logs || []),
              ...local.logs.filter((l) => !seenIds.has(l.id)),
            ].sort((a, b) => a.timestamp - b.timestamp);
            return { ...serverItem, logs: mergedLogs };
          }
          return serverItem;
        });
        for (const local of currentItems) {
          if (!mergedItems.some((i) => i.id === local.id) && Date.now() - (local.createdAt || 0) < 15000) {
            mergedItems.push(local);
          }
        }
        itemsLastFetchedAt = Date.now();
        set({ items: mergedItems });
      } catch (err) {
        console.error("Error loading items:", err);
      } finally {
        itemsInFlight = null;
      }
    })();
    return itemsInFlight;
  },

  subscribeRealtime: (userCode: string) => {
    if (!userCode) return () => {};

    const listChannel = supabase
      .channel(`realtime:task_lists:${userCode}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "task_lists",
          filter: `user_code=eq.${userCode}`,
        },
        (payload) => {
          const current = get().lists;
          if (payload.eventType === "INSERT") {
            const newList = dtoListToDomain(payload.new as TaskListDto);
            if (!current.some((l) => l.id === newList.id)) {
              set({ lists: sortListsByRecent([...current, newList]) });
            }
          } else if (payload.eventType === "UPDATE") {
            const updated = dtoListToDomain(payload.new as TaskListDto);
            const existing = current.find((l) => l.id === updated.id);
            if (existing && (existing.updatedAt || 0) > (updated.updatedAt || 0)) {
              return;
            }
            const nextList = existing?.images ? { ...updated, images: existing.images } : updated;
            set({ lists: sortListsByRecent(current.map((l) => (l.id === updated.id ? nextList : l))) });
          } else if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id: string })?.id;
            if (deletedId) {
              set({ lists: current.filter((l) => l.id !== deletedId) });
            }
          }
        }
      )
      .subscribe();

    const itemChannel = supabase
      .channel(`realtime:list_items:${userCode}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "list_items",
          filter: `user_code=eq.${userCode}`,
        },
        (payload) => {
          const current = get().items;
          if (payload.eventType === "INSERT") {
            const newItem = dtoItemToDomain(payload.new as ListItemDto);
            if (!current.some((i) => i.id === newItem.id)) {
              set({ items: [...current, newItem] });
            }
          } else if (payload.eventType === "UPDATE") {
            const updated = dtoItemToDomain(payload.new as ListItemDto);
            const existing = current.find((i) => i.id === updated.id);
            if (existing && (existing.updatedAt || 0) > (updated.updatedAt || 0)) {
              return;
            }
            set({ items: current.map((i) => (i.id === updated.id ? updated : i)) });
          } else if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id: string })?.id;
            if (deletedId) {
              set({ items: current.filter((i) => i.id !== deletedId) });
            }
          }
        }
      )
      .subscribe();

    const pinsChannel = supabase
      .channel(`realtime:sys_list_pins:${userCode}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
          filter: `id=eq.sys_kairo_list_pins_${userCode}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            const row = payload.new as { notes?: string };
            if (row && row.notes) {
              try {
                const parsed = JSON.parse(row.notes);
                if (parsed && typeof parsed === "object") {
                  set({ lockedListPins: parsed });
                }
              } catch {}
            }
          }
        }
      )
      .subscribe();

    const sharesChannel = supabase
      .channel(`realtime:sys_list_shares:${userCode}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
          filter: `id=eq.sys_kairo_list_shares_${userCode}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            const row = payload.new as { notes?: string };
            if (row && row.notes) {
              try {
                const parsed = JSON.parse(row.notes);
                if (parsed && typeof parsed === "object") {
                  set({ sharedLinks: parsed });
                }
              } catch {}
            }
          }
        }
      )
      .subscribe();

    const imagesChannel = supabase
      .channel(`realtime:sys_list_images:${userCode}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
          filter: `id=eq.sys_kairo_list_images_${userCode}`,
        },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            const row = payload.new as { notes?: string };
            if (row && row.notes) {
              try {
                const parsed = JSON.parse(row.notes) as Record<string, string[]>;
                if (parsed && typeof parsed === "object") {
                  set((state) => ({
                    listImages: parsed,
                    lists: state.lists.map((l) => ({
                      ...l,
                      images: parsed[l.id] || l.images || [],
                    })),
                  }));
                }
              } catch {}
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(listChannel);
      supabase.removeChannel(itemChannel);
      supabase.removeChannel(pinsChannel);
      supabase.removeChannel(sharesChannel);
      supabase.removeChannel(imagesChannel);
    };
  },

  createList: async (userCode: string, name: string, iconName: string, images?: string[]) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const now = Date.now();
    const listImages = images || [];
    const newList: TaskList = {
      id: crypto.randomUUID(),
      userCode,
      name: trimmed,
      iconName: iconName || "list",
      position: get().lists.length,
      createdAt: now,
      updatedAt: now,
      images: listImages,
    };

    set((state) => ({ lists: sortListsByRecent([newList, ...state.lists]) }));

    await supabase.from("task_lists").insert(listDomainToDto(newList));

    if (listImages.length > 0) {
      await get().setListImages(userCode, newList.id, listImages);
    }
    return newList;
  },

  updateList: async (userCode: string, id: string, name: string, iconName: string, images?: string[]) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = Date.now();

    set((state) => ({
      lists: sortListsByRecent(
        state.lists.map((l) =>
          l.id === id ? { ...l, name: trimmed, iconName, updatedAt: now, ...(images !== undefined ? { images } : {}) } : l
        )
      ),
    }));

    await supabase
      .from("task_lists")
      .update({ name: trimmed, icon_name: iconName, updated_at: now })
      .eq("id", id);

    if (images !== undefined) {
      await get().setListImages(userCode, id, images);
    }
  },

  deleteList: async (userCode: string, id: string) => {
    if (get().isListLocked(id)) return;
    const nextImages = { ...get().listImages };
    delete nextImages[id];
    const nextPins = { ...get().lockedListPins };
    const hadPin = id in nextPins;
    if (hadPin) delete nextPins[id];
    const nextShares = { ...get().sharedLinks };
    const hadShare = id in nextShares;
    if (hadShare) delete nextShares[id];

    set((state) => ({
      lists: state.lists.filter((l) => l.id !== id),
      items: state.items.filter((i) => i.listId !== id),
      selectedListId: state.selectedListId === id ? null : state.selectedListId,
      listImages: nextImages,
      lockedListPins: nextPins,
      sharedLinks: nextShares,
    }));

    if (typeof window !== "undefined" && userCode) {
      localStorage.setItem(`kairo_list_images_${userCode}`, JSON.stringify(nextImages));
    }
    if (hadPin) {
      await get().removeListPin(userCode, id);
    }
    if (hadShare) {
      await get().revokeShareLink(userCode, id);
    }

    // Clear self-referencing parent_id FK first so parent/child rows never block deletion
    await supabase.from("list_items").update({ parent_id: null }).eq("list_id", id);
    const { error: itemsErr } = await supabase.from("list_items").delete().eq("list_id", id);
    if (itemsErr) {
      console.error("Failed to delete list_items for list:", id, itemsErr);
    }
    const { error: listErr } = await supabase.from("task_lists").delete().eq("id", id);
    if (listErr) {
      console.error("Failed to delete task_list:", id, listErr);
    }
  },

  batchDeleteLists: async (userCode: string, listIds: string[]) => {
    const deletableIds = listIds.filter((id) => !get().isListLocked(id));
    if (deletableIds.length === 0) return;
    const setIds = new Set(deletableIds);
    const nextImages = { ...get().listImages };
    const removedPinIds: string[] = [];
    const removedShareIds: string[] = [];
    for (const id of deletableIds) {
      delete nextImages[id];
      if (id in get().lockedListPins) removedPinIds.push(id);
      if (id in get().sharedLinks) removedShareIds.push(id);
    }

    set((state) => ({
      lists: state.lists.filter((l) => !setIds.has(l.id)),
      items: state.items.filter((i) => !setIds.has(i.listId)),
      selectedListId:
        state.selectedListId && setIds.has(state.selectedListId) ? null : state.selectedListId,
      selectedListIds: new Set(),
      selectedItemIds: new Set(),
      isSelectionMode: false,
      listImages: nextImages,
    }));

    if (typeof window !== "undefined" && userCode) {
      localStorage.setItem(`kairo_list_images_${userCode}`, JSON.stringify(nextImages));
    }
    for (const id of removedPinIds) {
      await get().removeListPin(userCode, id);
    }
    for (const id of removedShareIds) {
      await get().revokeShareLink(userCode, id);
    }

    for (const id of deletableIds) {
      await supabase.from("list_items").update({ parent_id: null }).eq("list_id", id);
      const { error: itemsErr } = await supabase.from("list_items").delete().eq("list_id", id);
      if (itemsErr) {
        console.error("Failed to batch delete list_items for list:", id, itemsErr);
      }
      const { error: listErr } = await supabase.from("task_lists").delete().eq("id", id);
      if (listErr) {
        console.error("Failed to batch delete task_list:", id, listErr);
      }
    }
  },

  reorderLists: async (userCode: string, reorderedLists: TaskList[]) => {
    const reorderedMap = new Map(reorderedLists.map((l, idx) => [l.id, idx]));
    const currentLists = get().lists;
    const updated = currentLists
      .map((l) => {
        if (reorderedMap.has(l.id)) {
          return { ...l, position: reorderedMap.get(l.id)! };
        }
        return l;
      })
      .sort((a, b) => a.position - b.position);

    set({ lists: updated });

    const touched = updated.filter((l) => reorderedMap.has(l.id));
    for (const l of touched) {
      await supabase.from("task_lists").update({ position: l.position }).eq("id", l.id);
    }
  },

  moveListsIntoList: async (
    userCode: string,
    sourceListIds: string[],
    targetListId: string
  ) => {
    const validSourceIds = sourceListIds.filter((id) => id !== targetListId);
    if (validSourceIds.length === 0) return;

    const currentLists = get().lists;
    const targetList = currentLists.find((l) => l.id === targetListId);
    if (!targetList) return;

    const sourceLists = currentLists.filter((l) => validSourceIds.includes(l.id));
    if (sourceLists.length === 0) return;

    const currentItems = get().items;
    const targetItems = currentItems.filter((i) => i.listId === targetListId);
    let nextPosition = targetItems.length;
    const now = Date.now();

    const allNewParentItems: ListItem[] = [];
    const allMigratedItems: ListItem[] = [];

    sourceLists.forEach((sourceList) => {
      const sourceItems = currentItems.filter((i) => i.listId === sourceList.id);
      const adjustEntry: ListItemLog = {
        id: crypto.randomUUID(),
        type: "ADJUSTED",
        timestamp: now,
        fromPath: `Standalone List: ${sourceList.name}`,
        toPath: `${targetList.name} (Top-Level)`,
        note: "List moved inside another list",
      };
      const parentItem: ListItem = {
        id: crypto.randomUUID(),
        userCode,
        listId: targetListId,
        parentId: null,
        title: sourceList.name,
        iconName: sourceList.iconName || "list",
        notes: null,
        targetDate: null,
        targetDateMillis: null,
        isCompleted: false,
        position: nextPosition++,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
        logs: [adjustEntry],
      };
      allNewParentItems.push(parentItem);

      const migrated = sourceItems.map((item) => {
        const newParentId = item.parentId === null ? parentItem.id : item.parentId;
        const fromPath = buildItemLocationPath(sourceList.id, item.parentId, currentLists, currentItems);
        const toPath =
          item.parentId === null
            ? `${targetList.name} › ${parentItem.title}`
            : `${targetList.name} › ${parentItem.title} › ...`;
        return {
          ...item,
          listId: targetListId,
          parentId: newParentId,
          updatedAt: now,
          logs: appendItemLog(item.logs, {
            id: crypto.randomUUID(),
            type: "ADJUSTED",
            timestamp: now,
            fromPath,
            toPath,
            note: "Moved with parent list",
          }),
        };
      });
      allMigratedItems.push(...migrated);
    });

    const validSourceSet = new Set(validSourceIds);

    // Update store state immediately
    set((state) => ({
      lists: withBumpedLists(
        state.lists.filter((l) => !validSourceSet.has(l.id)),
        [targetListId],
        now
      ),
      items: [
        ...state.items.filter((i) => !validSourceSet.has(i.listId)),
        ...allNewParentItems,
        ...allMigratedItems,
      ],
      selectedListIds: new Set(),
      isSelectionMode: false,
    }));

    // Sync to Supabase:
    await persistTouchLists([targetListId], now);
    // 1. Insert parent items FIRST so foreign keys can resolve
    if (allNewParentItems.length > 0) {
      const parentDtos = allNewParentItems.map(itemDomainToDto);
      const { error: parentErr } = await supabase.from("list_items").insert(parentDtos);
      if (parentErr) {
        console.error("Failed to insert new parent items in Supabase:", parentErr);
      }
    }

    // 2. Upsert migrated child items under the new parent items
    if (allMigratedItems.length > 0) {
      const migratedDtos = allMigratedItems.map(itemDomainToDto);
      const { error: migratedErr } = await supabase.from("list_items").upsert(migratedDtos);
      if (migratedErr) {
        console.error("Failed to upsert migrated list items:", migratedErr);
      }
    }

    // 3. Delete source task lists
    for (const sId of validSourceIds) {
      await supabase.from("task_lists").delete().eq("id", sId);
    }
  },

  moveListIntoList: async (
    userCode: string,
    sourceListId: string,
    targetListId: string
  ) => {
    await get().moveListsIntoList(userCode, [sourceListId], targetListId);
  },

  copyListsIntoList: async (
    userCode: string,
    sourceListIds: string[],
    targetListId: string
  ) => {
    const validSourceIds = sourceListIds.filter((id) => id !== targetListId);
    if (validSourceIds.length === 0) return;

    const currentLists = get().lists;
    const targetList = currentLists.find((l) => l.id === targetListId);
    if (!targetList) return;

    const sourceLists = currentLists.filter((l) => validSourceIds.includes(l.id));
    if (sourceLists.length === 0) return;

    const currentItems = get().items;
    const targetItems = currentItems.filter((i) => i.listId === targetListId);
    let nextPosition = targetItems.length;
    const now = Date.now();

    const allNewParentItems: ListItem[] = [];
    const allClonedItems: ListItem[] = [];

    sourceLists.forEach((sourceList, listIdx) => {
      const sourceItems = currentItems
        .filter((i) => i.listId === sourceList.id)
        .sort((a, b) => a.position - b.position);

      const parentItem: ListItem = {
        id: crypto.randomUUID(),
        userCode,
        listId: targetListId,
        parentId: null,
        title: sourceList.name,
        iconName: sourceList.iconName || "list",
        notes: null,
        targetDate: null,
        targetDateMillis: null,
        isCompleted: false,
        position: nextPosition++,
        completedAt: null,
        createdAt: now + listIdx,
        updatedAt: now + listIdx,
        logs: [
          {
            id: crypto.randomUUID(),
            type: "COPIED",
            timestamp: now + listIdx,
            fromPath: `Standalone List: ${sourceList.name}`,
            toPath: `${targetList.name} (Top-Level)`,
            note: "Copied list into target list",
          },
        ],
      };
      allNewParentItems.push(parentItem);

      const idMap = new Map<string, string>();
      for (const item of sourceItems) {
        idMap.set(item.id, crypto.randomUUID());
      }

      // Breadth-first order so parent clones always precede their child clones
      const visited = new Set<string>();
      const queue: ListItem[] = sourceItems.filter((i) => !i.parentId || !idMap.has(i.parentId));
      while (queue.length > 0) {
        const src = queue.shift()!;
        if (visited.has(src.id)) continue;
        visited.add(src.id);

        const newId = idMap.get(src.id)!;
        const newParentId = src.parentId && idMap.has(src.parentId) ? idMap.get(src.parentId)! : parentItem.id;
        const fromPath = buildItemLocationPath(sourceList.id, src.parentId, currentLists, currentItems);
        const toPath = `${targetList.name} › ${parentItem.title}`;
        allClonedItems.push({
          ...src,
          id: newId,
          userCode,
          listId: targetListId,
          parentId: newParentId,
          createdAt: now,
          updatedAt: now,
          logs: appendItemLog(src.logs, {
            id: crypto.randomUUID(),
            type: "COPIED",
            timestamp: now,
            fromPath,
            toPath,
            note: "Copied with list",
          }),
        });

        for (const child of sourceItems) {
          if (child.parentId === src.id && !visited.has(child.id)) {
            queue.push(child);
          }
        }
      }
    });

    set((state) => ({
      lists: withBumpedLists(state.lists, [targetListId], now),
      items: [...state.items, ...allNewParentItems, ...allClonedItems],
      selectedListIds: new Set(),
      isSelectionMode: false,
    }));

    await persistTouchLists([targetListId], now);

    if (allNewParentItems.length > 0) {
      const { error: parentErr } = await supabase
        .from("list_items")
        .insert(allNewParentItems.map(itemDomainToDto));
      if (parentErr) {
        console.error("Failed to insert copied list parent items in Supabase:", parentErr);
      }
    }

    if (allClonedItems.length > 0) {
      const { error: childErr } = await supabase
        .from("list_items")
        .insert(allClonedItems.map(itemDomainToDto));
      if (childErr) {
        console.error("Failed to insert copied list items in Supabase:", childErr);
      }
    }
  },

  // List Items
  createItem: async (
    userCode: string,
    listId: string,
    title: string,
    parentId = null,
    notes = null,
    targetDate = null,
    targetDateMillis = null,
    iconName = "list"
  ) => {
    const trimmed = title.trim();
    if (!trimmed) return null;
    const now = Date.now();
    const newItem: ListItem = {
      id: crypto.randomUUID(),
      userCode,
      listId,
      parentId,
      title: trimmed,
      iconName: iconName || "list",
      notes: notes || null,
      targetDate: targetDate || null,
      targetDateMillis: targetDateMillis || null,
      isCompleted: false,
      position: 0,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    // LIFO: prepend new item at position 0, shift all existing same-scope items up
    set((state) => ({
      lists: withBumpedLists(state.lists, [listId], now),
      items: state.items.map((i) =>
        i.listId === listId && i.parentId === parentId && !i.isCompleted
          ? { ...i, position: i.position + 1 }
          : i
      ).concat(newItem),
    }));
    // Persist position bumps + new item
    const sameScope = get().items.filter((i) => i.listId === listId && i.parentId === parentId && i.id !== newItem.id);
    await persistTouchLists([listId], now);
    await supabase.from("list_items").insert(itemDomainToDto(newItem));
    if (sameScope.length > 0) {
      await Promise.all(
        sameScope.map((i) =>
          supabase.from("list_items").update({ position: i.position }).eq("id", i.id)
        )
      );
    }
    return newItem;
  },

  createMultipleItems: async (
    userCode: string,
    listId: string,
    titles: string[],
    parentId = null
  ) => {
    const nonBlank = titles.map((t) => t.trim()).filter((t) => t.length > 0);
    if (nonBlank.length === 0) return;

    const now = Date.now();
    const currentCount = get().items.filter(
      (i) => i.listId === listId && i.parentId === parentId
    ).length;

    const newItems: ListItem[] = nonBlank.map((title, index) => ({
      id: crypto.randomUUID(),
      userCode,
      listId,
      parentId,
      title,
      iconName: "list",
      notes: null,
      targetDate: null,
      targetDateMillis: null,
      isCompleted: false,
      position: currentCount + index,
      completedAt: null,
      createdAt: now + index,
      updatedAt: now + index,
    }));

    set((state) => ({
      lists: withBumpedLists(state.lists, [listId], now),
      items: [...state.items, ...newItems],
    }));
    const dtos = newItems.map(itemDomainToDto);
    await persistTouchLists([listId], now);
    await supabase.from("list_items").insert(dtos);
  },

  insertItemsBatch: async (batchItems: ListItem[]) => {
    if (batchItems.length === 0) return;
    const uniqueToInsert: ListItem[] = [];
    const seen = new Set<string>(get().items.map((i) => i.id));
    for (const item of batchItems) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        uniqueToInsert.push(item);
      }
    }
    if (uniqueToInsert.length === 0) return;

    const now = Date.now();
    const listIds = Array.from(new Set(uniqueToInsert.map((i) => i.listId)));
    set((state) => ({
      lists: withBumpedLists(state.lists, listIds, now),
      items: [...state.items, ...uniqueToInsert],
    }));
    const dtos = uniqueToInsert.map(itemDomainToDto);
    await persistTouchLists(listIds, now);
    const { error } = await supabase.from("list_items").insert(dtos);
    if (error) {
      console.error("Failed to batch insert list items in Supabase:", error);
    }
  },

  updateItem: async (userCode: string, itemId: string, patch: Partial<ListItem>) => {
    const now = Date.now();
    const targetListId = get().items.find((i) => i.id === itemId)?.listId;
    set((state) => ({
      lists: targetListId ? withBumpedLists(state.lists, [targetListId], now) : state.lists,
      items: state.items.map((i) =>
        i.id === itemId ? { ...i, ...patch, updatedAt: now } : i
      ),
    }));

    const existing = get().items.find((i) => i.id === itemId);
    if (existing) {
      await persistTouchLists([existing.listId], now);
      await supabase.from("list_items").update(itemDomainToDto(existing)).eq("id", itemId);
    }
  },

  updateItemGotos: async (userCode: string, itemId: string, gotos: GotoTarget[]) => {
    await get().updateItem(userCode, itemId, { gotos });
  },

  toggleItemCompletion: async (userCode: string, itemId: string) => {
    const all = get().items;
    const target = all.find((i) => i.id === itemId);
    if (!target) return;

    const now = Date.now();
    const newIsCompleted = !target.isCompleted;
    const listId = target.listId;
    const itemsInList = all.filter((i) => i.listId === listId);
    const byId = new Map(itemsInList.map((i) => [i.id, { ...i }]));
    const affectedIds = new Set<string>();

    if (newIsCompleted) {
      // 1. Target and ALL recursive descendants become COMPLETED
      const toComplete = new Set<string>([itemId]);
      for (const d of getItemDescendantIds(itemId, itemsInList)) {
        toComplete.add(d);
      }

      for (const id of toComplete) {
        const itm = byId.get(id);
        if (itm) {
          itm.isCompleted = true;
          itm.completedAt = now;
          itm.updatedAt = now;
        }
      }

      // 2. Cascade upward: A parent becomes completed if ALL its direct children are completed
      let currentParentId = target.parentId;
      const visited = new Set<string>();
      while (currentParentId && visited.add(currentParentId)) {
        const parentItem = byId.get(currentParentId);
        if (!parentItem) break;
        const siblings = Array.from(byId.values()).filter((i) => i.parentId === currentParentId);
        const allSiblingsDone =
          siblings.length > 0 &&
          siblings.every((s) => s.isCompleted || toComplete.has(s.id));
        if (allSiblingsDone) {
          toComplete.add(currentParentId);
          parentItem.isCompleted = true;
          parentItem.completedAt = now;
          parentItem.updatedAt = now;
          currentParentId = parentItem.parentId;
        } else {
          break;
        }
      }

      for (const id of toComplete) affectedIds.add(id);
    } else {
      // UNTICKING (Reopening)
      const toReopen = new Set<string>([itemId]);

      // Rule 1: Unticking a parent -> all its recursive descendants become not done
      for (const d of getItemDescendantIds(itemId, itemsInList)) {
        toReopen.add(d);
      }

      // Rule 2: Unticking a subtask -> parent & all done ancestors become not done
      let curr = target.parentId;
      const visited = new Set<string>();
      while (curr && visited.add(curr)) {
        toReopen.add(curr);
        const p = byId.get(curr);
        curr = p?.parentId || null;
      }

      for (const id of toReopen) {
        const itm = byId.get(id);
        if (itm) {
          itm.isCompleted = false;
          itm.completedAt = null;
          itm.updatedAt = now;
        }
      }

      for (const id of toReopen) affectedIds.add(id);
    }

    const updated = all.map((item) => byId.get(item.id) || item);
    set((state) => ({
      lists: withBumpedLists(state.lists, [listId], now),
      items: updated,
    }));

    const changedItems = Array.from(affectedIds)
      .map((id) => byId.get(id))
      .filter(Boolean) as ListItem[];

    await persistTouchLists([listId], now);
    await Promise.all(
      changedItems.map((c) =>
        supabase
          .from("list_items")
          .update({
            is_completed: c.isCompleted,
            completed_at: c.completedAt,
            updated_at: c.updatedAt,
          })
          .eq("id", c.id)
      )
    );
  },

  deleteItem: async (userCode: string, itemId: string, cascade: boolean) => {
    const all = get().items;
    const target = all.find((i) => i.id === itemId);
    if (!target) return;

    let toDeleteIds: string[] = [itemId];
    let toOrphan: ListItem[] = [];

    if (cascade) {
      toDeleteIds = [itemId, ...Array.from(getItemDescendantIds(itemId, all))];
    } else {
      toOrphan = all
        .filter((i) => i.parentId === itemId)
        .map((i) => ({ ...i, parentId: target.parentId, updatedAt: Date.now() }));
    }

    const now = Date.now();
    const deleteSet = new Set(toDeleteIds);
    set((state) => ({
      lists: withBumpedLists(state.lists, [target.listId], now),
      items: state.items
        .filter((i) => !deleteSet.has(i.id))
        .map((i) => {
          const o = toOrphan.find((orph) => orph.id === i.id);
          return o || i;
        }),
    }));

    await persistTouchLists([target.listId], now);
    const { error: delErr } = await supabase.from("list_items").delete().in("id", toDeleteIds);
    if (delErr) {
      console.error("Failed to delete list_items in Supabase:", delErr);
    }

    for (const o of toOrphan) {
      await supabase
        .from("list_items")
        .update({ parent_id: o.parentId, updated_at: o.updatedAt })
        .eq("id", o.id);
    }
  },

  batchDeleteItems: async (userCode: string, itemIds: string[]) => {
    if (itemIds.length === 0) return;
    const all = get().items;
    const deleteSet = new Set<string>();

    for (const id of itemIds) {
      deleteSet.add(id);
      for (const d of getItemDescendantIds(id, all)) {
        deleteSet.add(d);
      }
    }

    const now = Date.now();
    const deleteIds = Array.from(deleteSet);
    const affectedListIds = Array.from(
      new Set(all.filter((i) => deleteSet.has(i.id)).map((i) => i.listId))
    );
    set((state) => ({
      lists: withBumpedLists(state.lists, affectedListIds, now),
      items: state.items.filter((i) => !deleteSet.has(i.id)),
      selectedItemIds: new Set(),
      isSelectionMode: false,
    }));

    await persistTouchLists(affectedListIds, now);
    const { error: delErr } = await supabase.from("list_items").delete().in("id", deleteIds);
    if (delErr) {
      console.error("Failed to batch delete list_items in Supabase:", delErr);
    }
  },

  batchCompleteItems: async (userCode: string, itemIds: string[]) => {
    if (itemIds.length === 0) return;
    const all = get().items;
    const now = Date.now();
    const completeSet = new Set<string>();

    for (const id of itemIds) {
      completeSet.add(id);
      for (const d of getItemDescendantIds(id, all)) {
        completeSet.add(d);
      }
    }

    const byId = new Map(all.map((i) => [i.id, { ...i }]));
    for (const id of completeSet) {
      const itm = byId.get(id);
      if (itm) {
        itm.isCompleted = true;
        itm.completedAt = now;
        itm.updatedAt = now;
      }
    }

    // Cascade upward for any parent whose direct children are all done
    for (const id of itemIds) {
      let currentParentId = byId.get(id)?.parentId;
      const visited = new Set<string>();
      while (currentParentId && visited.add(currentParentId)) {
        const parentItem = byId.get(currentParentId);
        if (!parentItem) break;
        const siblings = Array.from(byId.values()).filter((i) => i.parentId === currentParentId);
        const allSiblingsDone =
          siblings.length > 0 &&
          siblings.every((s) => s.isCompleted || completeSet.has(s.id));
        if (allSiblingsDone) {
          completeSet.add(currentParentId);
          parentItem.isCompleted = true;
          parentItem.completedAt = now;
          parentItem.updatedAt = now;
          currentParentId = parentItem.parentId;
        } else {
          break;
        }
      }
    }

    const affectedListIds = Array.from(
      new Set(Array.from(completeSet).map((id) => byId.get(id)?.listId).filter(Boolean) as string[])
    );
    set((state) => ({
      lists: withBumpedLists(state.lists, affectedListIds, now),
      items: all.map((i) => byId.get(i.id) || i),
      selectedItemIds: new Set(),
      isSelectionMode: false,
    }));

    await persistTouchLists(affectedListIds, now);
    const changed = Array.from(completeSet)
      .map((id) => byId.get(id))
      .filter(Boolean) as ListItem[];

    for (const c of changed) {
      await supabase
        .from("list_items")
        .update({ is_completed: true, completed_at: now, updated_at: now })
        .eq("id", c.id);
    }
  },

  adjustItemParent: async (
    userCode: string,
    itemId: string,
    newParentId: string | null,
    moveChildren = true
  ) => {
    const all = get().items;
    const allLists = get().lists;
    const target = all.find((i) => i.id === itemId);
    if (!target) return;

    const now = Date.now();
    const fromPath = buildItemLocationPath(target.listId, target.parentId, allLists, all);
    const toPath = buildItemLocationPath(target.listId, newParentId, allLists, all);
    const targetLog: ListItemLog = {
      id: crypto.randomUUID(),
      type: "ADJUSTED",
      timestamp: now,
      fromPath,
      toPath,
      note: moveChildren ? "Moved item" : "Moved item (subtasks kept behind)",
    };

    const updatedChildren: ListItem[] = [];
    if (!moveChildren) {
      const children = all.filter((i) => i.parentId === itemId);
      const childFrom = buildItemLocationPath(target.listId, itemId, allLists, all);
      const childTo = buildItemLocationPath(target.listId, target.parentId, allLists, all);
      for (const c of children) {
        updatedChildren.push({
          ...c,
          parentId: target.parentId,
          updatedAt: now,
          logs: appendItemLog(c.logs, {
            id: crypto.randomUUID(),
            type: "ADJUSTED",
            timestamp: now,
            fromPath: childFrom,
            toPath: childTo,
            note: "Reparented when parent moved",
          }),
        });
      }
    }

    const updatedChildMap = new Map(updatedChildren.map((c) => [c.id, c]));
    const updatedTarget: ListItem = {
      ...target,
      parentId: newParentId,
      updatedAt: now,
      logs: appendItemLog(target.logs, targetLog),
    };

    set((state) => ({
      lists: withBumpedLists(state.lists, [target.listId], now),
      items: state.items.map((i) => {
        if (i.id === itemId) return updatedTarget;
        const childUpd = updatedChildMap.get(i.id);
        if (childUpd) return childUpd;
        return i;
      }),
    }));

    await persistTouchLists([target.listId], now);
    for (const c of updatedChildren) {
      await supabase
        .from("list_items")
        .update({
          parent_id: c.parentId,
          notes: serializeItemMetadata(c.notes, c.images, c.sublistStyle, c.logs, c.gotos),
          updated_at: now,
        })
        .eq("id", c.id);
    }

    await supabase
      .from("list_items")
      .update({
        parent_id: newParentId,
        notes: serializeItemMetadata(
          updatedTarget.notes,
          updatedTarget.images,
          updatedTarget.sublistStyle,
          updatedTarget.logs,
          updatedTarget.gotos
        ),
        updated_at: now,
      })
      .eq("id", itemId);
  },

  batchAdjustItemParent: async (userCode: string, itemIds: string[], newParentId: string | null) => {
    const all = get().items;
    const allLists = get().lists;
    const now = Date.now();
    const updatedById = new Map<string, ListItem>();

    for (const id of itemIds) {
      const src = all.find((i) => i.id === id);
      if (!src) continue;
      const fromPath = buildItemLocationPath(src.listId, src.parentId, allLists, all);
      const toPath = buildItemLocationPath(src.listId, newParentId, allLists, all);
      updatedById.set(id, {
        ...src,
        parentId: newParentId,
        updatedAt: now,
        logs: appendItemLog(src.logs, {
          id: crypto.randomUUID(),
          type: "ADJUSTED",
          timestamp: now,
          fromPath,
          toPath,
        }),
      });
    }

    const affectedListIds = Array.from(
      new Set(Array.from(updatedById.values()).map((u) => u.listId))
    );
    set((state) => ({
      lists: withBumpedLists(state.lists, affectedListIds, now),
      items: state.items.map((i) => updatedById.get(i.id) || i),
      selectedItemIds: new Set(),
      isSelectionMode: false,
    }));

    await persistTouchLists(affectedListIds, now);
    for (const updated of updatedById.values()) {
      await supabase
        .from("list_items")
        .update({
          parent_id: newParentId,
          notes: serializeItemMetadata(
            updated.notes,
            updated.images,
            updated.sublistStyle,
            updated.logs,
            updated.gotos
          ),
          updated_at: now,
        })
        .eq("id", updated.id);
    }
  },

  convertLeafToParentWithSubtasks: async (
    userCode: string,
    itemId: string,
    updatedTitle: string,
    updatedIconName: string,
    subtaskTitles: string[],
    sublistStyle?: SublistStyle
  ) => {
    const all = get().items;
    const target = all.find((i) => i.id === itemId);
    if (!target) return;

    const now = Date.now();
    const resolvedStyle: SublistStyle = sublistStyle ?? target.sublistStyle ?? "PAGE";
    const updatedItem: ListItem = {
      ...target,
      title: updatedTitle.trim(),
      iconName: updatedIconName,
      sublistStyle: resolvedStyle,
      updatedAt: now,
    };

    const existingInList = all.filter((i) => i.listId === target.listId);
    let nextPos = existingInList.length;

    const newSubtasks: ListItem[] = subtaskTitles
      .map((t) => t.trim())
      .filter((t) => t.length > 0)
      .map((title, idx) => ({
        id: crypto.randomUUID(),
        userCode,
        listId: target.listId,
        parentId: itemId,
        title,
        iconName: "list",
        sublistStyle: "PAGE",
        notes: null,
        targetDate: null,
        targetDateMillis: null,
        isCompleted: false,
        position: nextPos + idx,
        completedAt: null,
        createdAt: now + idx,
        updatedAt: now + idx,
      }));

    set((state) => ({
      lists: withBumpedLists(state.lists, [target.listId], now),
      items: [
        ...state.items.map((i) => (i.id === itemId ? updatedItem : i)),
        ...newSubtasks,
      ],
    }));

    await persistTouchLists([target.listId], now);
    await supabase
      .from("list_items")
      .update({
        title: updatedItem.title,
        icon_name: updatedItem.iconName,
        notes: serializeItemMetadata(updatedItem.notes, updatedItem.images, updatedItem.sublistStyle, updatedItem.logs, updatedItem.gotos),
        updated_at: now,
      })
      .eq("id", itemId);

    if (newSubtasks.length > 0) {
      await supabase.from("list_items").insert(newSubtasks.map(itemDomainToDto));
    }
  },

  moveItemsToParent: async (
    userCode: string,
    itemIds: string[],
    targetListId: string,
    newParentId: string | null,
    moveSubtasks: boolean
  ) => {
    if (itemIds.length === 0) return;
    const all = get().items;
    const allLists = get().lists;
    const now = Date.now();
    const itemSet = new Set(itemIds);
    const byId = new Map(all.map((i) => [i.id, i]));
    const toPath = buildItemLocationPath(targetListId, newParentId, allLists, all);

    // Cycle check: newParentId cannot be one of the selected items or their descendants
    const forbidden = new Set<string>(itemIds);
    for (const id of itemIds) {
      for (const d of getItemDescendantIds(id, all)) {
        forbidden.add(d);
      }
    }
    if (newParentId && forbidden.has(newParentId)) {
      console.warn("Prevented cyclic reparenting in moveItemsToParent");
      return;
    }

    // Identify top-most selected items (whose ancestors are not also selected)
    const topRootIds = new Set<string>();
    for (const id of itemIds) {
      let curr = byId.get(id)?.parentId || null;
      const seen = new Set<string>([id]);
      let hasSelectedAncestor = false;
      while (curr && !seen.has(curr)) {
        seen.add(curr);
        if (itemSet.has(curr)) {
          hasSelectedAncestor = true;
          break;
        }
        curr = byId.get(curr)?.parentId || null;
      }
      if (!hasSelectedAncestor) topRootIds.add(id);
    }

    const allMovedIds = new Set<string>();
    for (const id of itemIds) {
      allMovedIds.add(id);
      if (moveSubtasks) {
        for (const d of getItemDescendantIds(id, all)) {
          allMovedIds.add(d);
        }
      }
    }

    const changedIds = new Set<string>();
    const updated = all.map((item) => {
      if (moveSubtasks) {
        if (topRootIds.has(item.id)) {
          changedIds.add(item.id);
          const fromPath = buildItemLocationPath(item.listId, item.parentId, allLists, all);
          return {
            ...item,
            listId: targetListId,
            parentId: newParentId,
            updatedAt: now,
            logs: appendItemLog(item.logs, {
              id: crypto.randomUUID(),
              type: "ADJUSTED",
              timestamp: now,
              fromPath,
              toPath,
            }),
          };
        }
        if (allMovedIds.has(item.id)) {
          changedIds.add(item.id);
          const fromPath = buildItemLocationPath(item.listId, item.parentId, allLists, all);
          return {
            ...item,
            listId: targetListId,
            updatedAt: now,
            ...(item.listId !== targetListId
              ? {
                  logs: appendItemLog(item.logs, {
                    id: crypto.randomUUID(),
                    type: "ADJUSTED",
                    timestamp: now,
                    fromPath,
                    toPath: `${toPath} › ...`,
                    note: "Moved with parent folder",
                  }),
                }
              : {}),
          };
        }
        return item;
      } else {
        if (itemSet.has(item.id)) {
          changedIds.add(item.id);
          const fromPath = buildItemLocationPath(item.listId, item.parentId, allLists, all);
          return {
            ...item,
            listId: targetListId,
            parentId: newParentId,
            updatedAt: now,
            logs: appendItemLog(item.logs, {
              id: crypto.randomUUID(),
              type: "ADJUSTED",
              timestamp: now,
              fromPath,
              toPath,
            }),
          };
        }
        if (item.parentId && itemSet.has(item.parentId)) {
          // Climb past any selected ancestors to find nearest non-selected parent (or null)
          let fallbackParent: string | null = byId.get(item.parentId)?.parentId || null;
          const seen = new Set<string>([item.id, item.parentId]);
          while (fallbackParent && itemSet.has(fallbackParent) && !seen.has(fallbackParent)) {
            seen.add(fallbackParent);
            fallbackParent = byId.get(fallbackParent)?.parentId || null;
          }
          changedIds.add(item.id);
          const fromPath = buildItemLocationPath(item.listId, item.parentId, allLists, all);
          const fallbackTo = buildItemLocationPath(item.listId, fallbackParent, allLists, all);
          return {
            ...item,
            parentId: fallbackParent,
            updatedAt: now,
            logs: appendItemLog(item.logs, {
              id: crypto.randomUUID(),
              type: "ADJUSTED",
              timestamp: now,
              fromPath,
              toPath: fallbackTo,
              note: "Parent moved out",
            }),
          };
        }
        return item;
      }
    });

    const affectedListIds = Array.from(
      new Set([targetListId, ...all.filter((i) => itemIds.includes(i.id)).map((i) => i.listId)])
    );
    set((state) => ({
      lists: withBumpedLists(state.lists, affectedListIds, now),
      items: updated,
      selectedItemIds: new Set(),
      selectedListIds: new Set(),
      isSelectionMode: false,
    }));

    await persistTouchLists(affectedListIds, now);
    const changedItems = updated.filter((i) => changedIds.has(i.id));
    await Promise.all(
      changedItems.map((itm) =>
        supabase
          .from("list_items")
          .update({
            list_id: itm.listId,
            parent_id: itm.parentId,
            notes: serializeItemMetadata(itm.notes, itm.images, itm.sublistStyle, itm.logs, itm.gotos),
            updated_at: now,
          })
          .eq("id", itm.id)
      )
    );
  },

  copyItemsToParent: async (
    userCode: string,
    itemIds: string[],
    targetListId: string,
    newParentId: string | null,
    copySubtasks: boolean
  ) => {
    if (itemIds.length === 0) return;
    const all = get().items;
    const allLists = get().lists;
    const now = Date.now();
    const itemSet = new Set(itemIds);
    const byId = new Map(all.map((i) => [i.id, i]));
    const destRootPath = buildItemLocationPath(targetListId, newParentId, allLists, all);

    // Determine root items to clone
    const topRoots = all
      .filter((item) => {
        if (!itemSet.has(item.id)) return false;
        if (!copySubtasks) return true;
        // Skip items whose ancestor is also selected when copying full subtrees
        let curr = item.parentId;
        const visited = new Set<string>([item.id]);
        while (curr && !visited.has(curr)) {
          visited.add(curr);
          if (itemSet.has(curr)) return false;
          curr = byId.get(curr)?.parentId || null;
        }
        return true;
      })
      .sort((a, b) => a.position - b.position);

    if (topRoots.length === 0) return;

    const existingSiblings = all.filter(
      (i) => i.listId === targetListId && (i.parentId || null) === newParentId
    );
    let nextRootPos =
      existingSiblings.length > 0
        ? Math.max(...existingSiblings.map((s) => s.position)) + 1
        : 0;

    // Collect items to clone via BFS waves so parents always precede children
    const topRootIds = new Set(topRoots.map((r) => r.id));
    const idMap = new Map<string, string>();
    const waves: ListItem[][] = [];

    let currentWave = topRoots;
    const collected = new Set<string>();
    while (currentWave.length > 0) {
      for (const src of currentWave) {
        collected.add(src.id);
        idMap.set(src.id, crypto.randomUUID());
      }

      const clonedWave = currentWave.map((src, idx) => {
        const isRoot = topRootIds.has(src.id);
        const fromPath = buildItemLocationPath(src.listId, src.parentId, allLists, all);
        const itemToPath = isRoot
          ? destRootPath
          : `${destRootPath} › ${byId.get(src.parentId || "")?.title || "Parent"}`;
        return {
          ...src,
          id: idMap.get(src.id)!,
          userCode,
          listId: targetListId,
          parentId: isRoot ? newParentId : idMap.get(src.parentId!) || newParentId,
          position: isRoot ? nextRootPos++ : src.position,
          createdAt: now + idx,
          updatedAt: now + idx,
          logs: appendItemLog(src.logs, {
            id: crypto.randomUUID(),
            type: "COPIED",
            timestamp: now + idx,
            fromPath,
            toPath: itemToPath,
            note: isRoot ? undefined : "Copied with parent item",
          }),
        };
      });
      waves.push(clonedWave);

      if (!copySubtasks) break;
      const parentWaveIds = new Set(currentWave.map((s) => s.id));
      currentWave = all
        .filter((i) => i.parentId && parentWaveIds.has(i.parentId) && !collected.has(i.id))
        .sort((a, b) => a.position - b.position);
    }

    const allCloned = waves.flat();

    set((state) => ({
      lists: withBumpedLists(state.lists, [targetListId], now),
      items: [...state.items, ...allCloned],
      selectedItemIds: new Set(),
      isSelectionMode: false,
    }));

    await persistTouchLists([targetListId], now);
    for (const wave of waves) {
      const { error } = await supabase
        .from("list_items")
        .insert(wave.map(itemDomainToDto));
      if (error) {
        console.error("Failed to insert copied list items in Supabase:", error);
      }
    }
  },

  duplicateItem: async (userCode: string, itemId: string) => {
    const all = get().items;
    const allLists = get().lists;
    const src = all.find((i) => i.id === itemId);
    if (!src) return null;

    const now = Date.now();
    const scopeParentId = src.parentId || null;

    // Normalize sibling order in same (listId, parentId) so duplicate sits directly below src
    const siblings = all
      .filter((i) => i.listId === src.listId && (i.parentId || null) === scopeParentId)
      .sort((a, b) => (a.position - b.position) || (a.createdAt - b.createdAt));

    const srcIdx = siblings.findIndex((i) => i.id === src.id);
    const insertPos = srcIdx >= 0 ? srcIdx + 1 : siblings.length;
    const siblingPosUpdates = new Map<string, number>();
    siblings.forEach((sib, idx) => {
      const targetPos = idx <= srcIdx ? idx : idx + 1;
      if (sib.position !== targetPos) {
        siblingPosUpdates.set(sib.id, targetPos);
      }
    });

    const idMap = new Map<string, string>();
    const waves: ListItem[][] = [];
    const collected = new Set<string>();
    const srcPath = buildItemLocationPath(src.listId, scopeParentId, allLists, all);
    const byId = new Map(all.map((i) => [i.id, i]));

    let currentWave: ListItem[] = [src];
    while (currentWave.length > 0) {
      for (const node of currentWave) {
        collected.add(node.id);
        idMap.set(node.id, crypto.randomUUID());
      }

      const clonedWave = currentWave.map((node, idx) => {
        const isRoot = node.id === src.id;
        const fromPath = buildItemLocationPath(node.listId, node.parentId, allLists, all);
        const toPath = isRoot
          ? srcPath
          : `${srcPath} › ${byId.get(node.parentId || "")?.title || src.title}`;
        return {
          ...node,
          id: idMap.get(node.id)!,
          userCode,
          listId: node.listId,
          parentId: isRoot ? scopeParentId : idMap.get(node.parentId!) || scopeParentId,
          position: isRoot ? insertPos : node.position,
          createdAt: now + idx,
          updatedAt: now + idx,
          logs: appendItemLog(node.logs, {
            id: crypto.randomUUID(),
            type: "COPIED",
            timestamp: now + idx,
            fromPath,
            toPath,
            note: isRoot ? "Duplicated below original item" : "Duplicated with parent item",
          }),
        };
      });

      waves.push(clonedWave);
      const parentWaveIds = new Set(currentWave.map((n) => n.id));
      currentWave = all
        .filter((i) => i.parentId && parentWaveIds.has(i.parentId) && !collected.has(i.id))
        .sort((a, b) => a.position - b.position);
    }

    const allCloned = waves.flat();
    const rootClone = waves[0]?.[0] || null;

    set((state) => ({
      lists: withBumpedLists(state.lists, [src.listId], now),
      items: [
        ...state.items.map((item) => {
          const newPos = siblingPosUpdates.get(item.id);
          return newPos !== undefined ? { ...item, position: newPos } : item;
        }),
        ...allCloned,
      ],
    }));

    await persistTouchLists([src.listId], now);
    if (siblingPosUpdates.size > 0) {
      await Promise.all(
        Array.from(siblingPosUpdates.entries()).map(([sibId, newPos]) =>
          supabase.from("list_items").update({ position: newPos }).eq("id", sibId)
        )
      );
    }
    for (const wave of waves) {
      const { error } = await supabase
        .from("list_items")
        .insert(wave.map(itemDomainToDto));
      if (error) {
        console.error("Failed to insert duplicated list items in Supabase:", error);
      }
    }

    return rootClone;
  },

  convertItemToStandaloneList: async (userCode: string, itemId: string) => {
    const all = get().items;
    const target = all.find((i) => i.id === itemId);
    if (!target) return null;

    const now = Date.now();
    const currentLists = get().lists;
    const sourceListIndex = currentLists.findIndex((l) => l.id === target.listId);
    const insertPos = sourceListIndex !== -1 ? sourceListIndex + 1 : currentLists.length;

    const newList: TaskList = {
      id: crypto.randomUUID(),
      userCode,
      name: target.title,
      iconName: target.iconName || "list",
      position: insertPos,
      createdAt: now,
      updatedAt: now,
    };

    const descendantIds = getItemDescendantIds(itemId, all);

    const updatedLists = [...currentLists];
    updatedLists.splice(insertPos, 0, newList);
    const reorderedLists = updatedLists.map((l, idx) => ({ ...l, position: idx }));

    const newItems = all
      .filter((i) => i.id !== itemId)
      .map((item) => {
        if (descendantIds.has(item.id)) {
          const newParentId = item.parentId === itemId ? null : item.parentId;
          const fromPath = buildItemLocationPath(item.listId, item.parentId, currentLists, all);
          const toPath =
            item.parentId === itemId
              ? `${newList.name} (Top-Level)`
              : `${newList.name} › ...`;
          return {
            ...item,
            listId: newList.id,
            parentId: newParentId,
            updatedAt: now,
            logs: appendItemLog(item.logs, {
              id: crypto.randomUUID(),
              type: "ADJUSTED",
              timestamp: now,
              fromPath,
              toPath,
              note: "Converted parent to standalone list",
            }),
          };
        }
        return item;
      });

    set({
      lists: reorderedLists,
      items: newItems,
    });

    // Supabase sync
    await supabase.from("task_lists").insert(listDomainToDto(newList));
    await supabase.from("list_items").delete().eq("id", itemId);

    const migrated = newItems.filter((i) => descendantIds.has(i.id));
    for (const m of migrated) {
      await supabase
        .from("list_items")
        .update({
          list_id: m.listId,
          parent_id: m.parentId,
          notes: serializeItemMetadata(m.notes, m.images, m.sublistStyle, m.logs, m.gotos),
          updated_at: now,
        })
        .eq("id", m.id);
    }

    for (const l of reorderedLists) {
      await supabase.from("task_lists").update({ position: l.position }).eq("id", l.id);
    }

    return newList;
  },

  reorderItems: async (userCode: string, reorderedItems: ListItem[]) => {
    const prevById = new Map(get().items.map((i) => [i.id, i]));
    const updated = reorderedItems.map((item, idx) => ({ ...item, position: idx }));
    const changed = updated.filter((item) => prevById.get(item.id)?.position !== item.position);
    const now = Date.now();
    const touchedListIds = changed.length > 0 ? Array.from(new Set(changed.map((i) => i.listId))) : [];
    set((state) => {
      const reorderedIds = new Set(updated.map((u) => u.id));
      return {
        lists: touchedListIds.length > 0 ? withBumpedLists(state.lists, touchedListIds, now) : state.lists,
        items: [...state.items.filter((i) => !reorderedIds.has(i.id)), ...updated],
      };
    });

    if (changed.length > 0) {
      await persistTouchLists(touchedListIds, now);
      await Promise.all(
        changed.map((item) =>
          supabase.from("list_items").update({ position: item.position }).eq("id", item.id)
        )
      );
    }
  },

  setSelectedListId: (listId: string | null) =>
    set({
      selectedListId: listId,
      itemSearchQuery: "",
      isSelectionMode: false,
      selectedListIds: new Set(),
      selectedItemIds: new Set(),
    }),
  setSearchQuery: (query: string) => set({ searchQuery: query }),
  setItemSearchQuery: (query: string) => set({ itemSearchQuery: query }),

  enterSelectionMode: () =>
    set({ isSelectionMode: true, selectedListIds: new Set(), selectedItemIds: new Set() }),
  exitSelectionMode: () =>
    set({ isSelectionMode: false, selectedListIds: new Set(), selectedItemIds: new Set() }),

  toggleSelectList: (listId: string) =>
    set((state) => {
      const next = new Set(state.selectedListIds);
      if (next.has(listId)) next.delete(listId);
      else next.add(listId);
      return { selectedListIds: next };
    }),

  selectAllLists: (listIds: string[]) =>
    set((state) => {
      const next = new Set(state.selectedListIds);
      const allSelected = listIds.length > 0 && listIds.every((id) => next.has(id));
      if (allSelected) {
        listIds.forEach((id) => next.delete(id));
      } else {
        listIds.forEach((id) => next.add(id));
      }
      return { selectedListIds: next };
    }),

  toggleSelectItem: (itemId: string) =>
    set((state) => {
      const next = new Set(state.selectedItemIds);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return { selectedItemIds: next };
    }),

  selectAllItems: (itemIds: string[]) =>
    set((state) => {
      const next = new Set(state.selectedItemIds);
      const allSelected = itemIds.length > 0 && itemIds.every((id) => next.has(id));
      if (allSelected) {
        itemIds.forEach((id) => next.delete(id));
      } else {
        itemIds.forEach((id) => next.add(id));
      }
      return { selectedItemIds: next };
    }),

  pruneSelection: (validListIds: Set<string>, validItemIds: Set<string>) =>
    set((state) => {
      if (!state.isSelectionMode) return state;
      let listChanged = false;
      const nextLists = new Set<string>();
      state.selectedListIds.forEach((id) => {
        if (validListIds.has(id)) nextLists.add(id);
        else listChanged = true;
      });
      let itemChanged = false;
      const nextItems = new Set<string>();
      state.selectedItemIds.forEach((id) => {
        if (validItemIds.has(id)) nextItems.add(id);
        else itemChanged = true;
      });
      if (!listChanged && !itemChanged) return state;
      return { selectedListIds: nextLists, selectedItemIds: nextItems };
    }),

  clearSelection: () => set({ selectedListIds: new Set(), selectedItemIds: new Set() }),
  toggleCompletedSection: () =>
    set((state) => ({ completedSectionExpanded: !state.completedSectionExpanded })),
}));
