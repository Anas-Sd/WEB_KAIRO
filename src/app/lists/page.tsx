"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import {
  ArrowLeft,
  Plus,
  Search,
  X,
  MoreVertical,
  Check,
  CheckSquare,
  RefreshCw,
  Layers,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  FileText,
  FolderTree,
  Edit2,
  Copy,
  CopyPlus,
  CornerUpRight,
  Info,
  Trash2,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  rectSortingStrategy,
  arrayMove,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion } from "framer-motion";

import { AppHeader } from "@/components/AppHeader";
import { ListCard } from "@/components/ListCard";
import { CopyButton } from "@/components/CopyButton";
import { CreateEditListDialog } from "@/components/CreateEditListDialog";
import { ListItemRow } from "@/components/ListItemTree";
import { SortableListItemRow } from "@/components/SortableListItemRow";
import { InlineSublistBranch } from "@/components/InlineSublistBranch";
import { FloatingActionButton } from "@/components/FloatingActionButton";
import { SelectionActionBar } from "@/components/SelectionActionBar";
import { renderListIcon } from "@/components/ListIconPicker";
import { ListItemDetailsPanel } from "@/components/ListItemDetailsPanel";
import { ListDetailsPanel } from "@/components/ListDetailsPanel";
import { AdjustParentListDialog } from "@/components/AdjustParentListDialog";
import { AddSubtasksToLeafDialog } from "@/components/AddSubtasksToLeafDialog";
import { AdjustItemParentDialog } from "@/components/AdjustItemParentDialog";
import {
  AddMultipleItemsDialog,
  EditItemDialog,
  DeleteItemDialog,
} from "@/components/ListItemDialogs";
import { PinDialog, PinDialogMode } from "@/components/PinDialog";
import { ShareListDialog, ShareTargetInfo } from "@/components/ShareListDialog";
import { GotoQuickButton } from "@/components/GotoQuickButton";
import { GotoManagerDialog } from "@/components/GotoManagerDialog";
import { Lock, Unlock, Share2 } from "lucide-react";

import { useAuthStore } from "@/store/useAuthStore";
import { useListStore } from "@/store/useListStore";
import { TaskList, ListItem, SublistStyle, GotoTarget } from "@/types";

// Sortable List Card Wrapper for drag-and-drop reordering
function SortableListCard(props: React.ComponentProps<typeof ListCard>) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: props.list.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 50 : "auto",
  };

  return (
    <div ref={setNodeRef} style={style}>
      <ListCard {...props} dragHandleProps={{ ...attributes, ...listeners }} />
    </div>
  );
}

function SearchItemRow({
  item,
  bPath,
  onNavigate,
  onToggle,
  onShowDetails,
  onCopyItem,
  onDuplicateItem,
  onOpenGoto,
  onJumpGoto,
  onAdjustParent,
  isSelectionMode = false,
  isSelected = false,
  onToggleSelect,
}: {
  item: ListItem;
  bPath: string[];
  onNavigate: () => void;
  onToggle: () => void;
  onShowDetails?: () => void;
  onCopyItem?: () => void;
  onDuplicateItem?: () => void;
  onOpenGoto?: () => void;
  onJumpGoto?: (goto: GotoTarget) => void;
  onAdjustParent?: () => void;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: () => void;
}) {
  const [localCompleted, setLocalCompleted] = useState(item.isCompleted);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    setLocalCompleted(item.isCompleted);
  }, [item.isCompleted]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSelectionMode && onToggleSelect) {
      onToggleSelect();
      return;
    }
    const next = !localCompleted;
    setLocalCompleted(next);
    setIsAnimating(true);
    setTimeout(() => {
      onToggle();
      setIsAnimating(false);
    }, 300);
  };

  return (
    <div
      onClick={() => {
        if (isSelectionMode && onToggleSelect) {
          onToggleSelect();
        } else {
          onNavigate();
        }
      }}
      className={`group flex items-start gap-3 p-3 bg-[#111114] hover:bg-[#161619] border rounded-2xl cursor-pointer transition-all ${
        isSelectionMode && isSelected
          ? "border-[#5A45FF]/60 ring-1 ring-[#5A45FF]/40 bg-[#16161C]"
          : "border-[#1C1C20] hover:border-[#474556]/50"
      }`}
    >
      {isSelectionMode ? (
        <button
          type="button"
          onClick={handleToggle}
          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
            isSelected
              ? "bg-[#5A45FF] border-[#5A45FF] text-white"
              : "border-[#474556] hover:border-[#C5C0FF]"
          }`}
        >
          {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />}
        </button>
      ) : (
        <motion.button
          type="button"
          onClick={handleToggle}
          animate={isAnimating ? { scale: [1, 1.35, 0.9, 1] } : { scale: 1 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className={`mt-0.5 w-5 h-5 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
            localCompleted
              ? "bg-[#5A45FF] border-[#5A45FF] text-white shadow-sm shadow-[#5A45FF]/30"
              : "border-[#474556] hover:border-[#C5C0FF] bg-transparent"
          }`}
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
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`text-sm font-medium truncate transition-all duration-200 ${
              localCompleted ? "line-through text-[#918EA2]" : "text-[#E3E1EC]"
            }`}
          >
            {item.title}
          </span>
        </div>
        {bPath.length > 0 && (
          <div className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-[#C5C0FF] bg-[#C5C0FF]/10 border border-[#C5C0FF]/20 px-2 py-0.5 rounded-md w-fit">
            <FolderTree className="w-3 h-3 text-[#C5C0FF] shrink-0" />
            <span className="truncate max-w-[280px]">
              {bPath.join("  ›  ")}
            </span>
          </div>
        )}
        {item.notes && (
          <p className="text-xs text-[#918EA2] truncate mt-1">
            {item.notes}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
        <CopyButton text={item.title} label="Copy item title" />
        {onJumpGoto && (
          <GotoQuickButton
            gotos={item.gotos}
            onJump={onJumpGoto}
            onManage={onOpenGoto}
          />
        )}
        {(onShowDetails || onCopyItem || onDuplicateItem || onOpenGoto || onAdjustParent) && (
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
                {onShowDetails && (
                  <DropdownMenu.Item
                    onClick={onShowDetails}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                  >
                    <Info className="w-3.5 h-3.5 text-[#C5C0FF]" />
                    <span>Details</span>
                  </DropdownMenu.Item>
                )}
                {onAdjustParent && (
                  <DropdownMenu.Item
                    onClick={onAdjustParent}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] rounded-lg cursor-pointer outline-none"
                  >
                    <FolderTree className="w-3.5 h-3.5 text-[#FFB77D]" />
                    <span>Adjust Parent</span>
                  </DropdownMenu.Item>
                )}
                {onCopyItem && (
                  <DropdownMenu.Item
                    onClick={onCopyItem}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#38BDF8] rounded-lg cursor-pointer outline-none"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Copy to...</span>
                  </DropdownMenu.Item>
                )}
                {onDuplicateItem && (
                  <DropdownMenu.Item
                    onClick={onDuplicateItem}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#A78BFA] rounded-lg cursor-pointer outline-none"
                  >
                    <CopyPlus className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>Duplicate</span>
                  </DropdownMenu.Item>
                )}
                {onOpenGoto && (
                  <DropdownMenu.Item
                    onClick={onOpenGoto}
                    className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#38BDF8] rounded-lg cursor-pointer outline-none"
                  >
                    <CornerUpRight className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>Goto{item.gotos && item.gotos.length > 0 ? ` (${item.gotos.length})` : ""}</span>
                  </DropdownMenu.Item>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
    </div>
  );
}

export default function ListsPage() {
  const { user } = useAuthStore();
  const {
    lists,
    items,
    selectedListId,
    setSelectedListId,
    searchQuery,
    setSearchQuery,
    itemSearchQuery,
    setItemSearchQuery,
    isSelectionMode,
    enterSelectionMode,
    exitSelectionMode,
    selectedListIds,
    toggleSelectList,
    selectAllLists,
    selectedItemIds,
    toggleSelectItem,
    selectAllItems,
    pruneSelection,
    clearSelection,
    completedSectionExpanded,
    toggleCompletedSection,
    fetchLists,
    fetchItems,
    createList,
    updateList,
    deleteList,
    batchDeleteLists,
    reorderLists,
    moveListIntoList,
    moveListsIntoList,
    copyListsIntoList,
    createItem,
    createMultipleItems,
    updateItem,
    updateItemGotos,
    toggleItemCompletion,
    deleteItem,
    batchDeleteItems,
    batchCompleteItems,
    adjustItemParent,
    batchAdjustItemParent,
    moveItemsToParent,
    copyItemsToParent,
    duplicateItem,
    convertItemToStandaloneList,
    convertLeafToParentWithSubtasks,
    reorderItems,
    lockedListPins,
    unlockedListIds,
    fetchListPins,
    setListPin,
    removeListPin,
    unlockListTemporarily,
    lockListAgain,
    lockAllInList,
    isListLocked,
    isItemDirectlyLocked,
    isItemOrAncestorLocked,
    getFirstLockedTargetForItem,
    sharedLinks,
    createOrGetShareLink,
    revokeShareLink,
  } = useListStore();

  const userCode = user?.code || "";

  // PIN Lock Dialog State (supports both root TaskLists and nested parent ListItems)
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [pinDialogMode, setPinDialogMode] = useState<PinDialogMode>("SET_PIN");
  const [pinTarget, setPinTarget] = useState<{
    type: "LIST" | "ITEM";
    id: string;
    title: string;
    listId: string;
    openListOnUnlock?: boolean;
    expandInlineOnUnlock?: boolean;
    drillIntoOnUnlock?: ListItem;
  } | null>(null);

  // Share Link Dialog State
  const [shareTarget, setShareTarget] = useState<ShareTargetInfo | null>(null);

  // Modals state
  const [createListOpen, setCreateListOpen] = useState(false);
  const [listToEdit, setListToEdit] = useState<TaskList | null>(null);
  const [listToDelete, setListToDelete] = useState<TaskList | null>(null);
  const [listForDetails, setListForDetails] = useState<TaskList | null>(null);
  const [listToAdjustParent, setListToAdjustParent] = useState<TaskList | null>(null);
  const [batchListsToAdjust, setBatchListsToAdjust] = useState<TaskList[] | null>(null);
  const [batchListsToCopy, setBatchListsToCopy] = useState<TaskList[] | null>(null);

  // Item Modals state
  const [quickItemTitle, setQuickItemTitle] = useState("");
  const [addMultipleOpen, setAddMultipleOpen] = useState(false);
  const [leafItemForAddSubtasks, setLeafItemForAddSubtasks] = useState<ListItem | null>(null);
  const [parentForSubtasks, setParentForSubtasks] = useState<ListItem | null>(null);
  const [itemToEdit, setItemToEdit] = useState<ListItem | null>(null);
  const [itemForDetails, setItemForDetails] = useState<ListItem | null>(null);
  const [itemForAdjustParent, setItemForAdjustParent] = useState<ListItem | null>(null);
  const [batchItemsToAdjust, setBatchItemsToAdjust] = useState<ListItem[] | null>(null);
  const [batchItemsToCopy, setBatchItemsToCopy] = useState<ListItem[] | null>(null);
  const [itemForGoto, setItemForGoto] = useState<ListItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<ListItem | null>(null);

  // Breadcrumb navigation stack for infinite hierarchy drill-down
  const [itemBreadcrumbs, setItemBreadcrumbs] = useState<ListItem[]>([]);
  const pendingBreadcrumbsRef = React.useRef<ListItem[] | null>(null);
  const currentParent = itemBreadcrumbs[itemBreadcrumbs.length - 1] || null;
  const [expandedInlineIds, setExpandedInlineIds] = useState<Set<string>>(new Set());
  const [expandedInlineCompletedIds, setExpandedInlineCompletedIds] = useState<Set<string>>(new Set());
  const [overviewSearchCompletedExpanded, setOverviewSearchCompletedExpanded] = useState(false);
  const [searchCompletedExpanded, setSearchCompletedExpanded] = useState(false);

  // Collapse completed search results by default whenever a new search starts/changes
  useEffect(() => {
    setOverviewSearchCompletedExpanded(false);
  }, [searchQuery]);

  useEffect(() => {
    setSearchCompletedExpanded(false);
  }, [itemSearchQuery]);

  // Clear breadcrumbs when switching or exiting lists (unless navigation specifically set pending breadcrumbs)
  useEffect(() => {
    if (pendingBreadcrumbsRef.current !== null) {
      setItemBreadcrumbs(pendingBreadcrumbsRef.current);
      pendingBreadcrumbsRef.current = null;
    } else {
      setItemBreadcrumbs([]);
    }
    setExpandedInlineIds(new Set());
    setExpandedInlineCompletedIds(new Set());
    if (!selectedListId) {
      setItemForDetails(null);
      setListForDetails(null);
    }
  }, [selectedListId]);

  // DnD Sensors
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const currentList = useMemo(
    () => lists.find((l) => l.id === selectedListId) || null,
    [lists, selectedListId]
  );

  // List stats: total & completed (recursive across all items) + directTotal (top-level items only)
  const listStatsMap = useMemo(() => {
    const map = new Map<string, { total: number; completed: number; directTotal: number }>();
    for (const l of lists) {
      map.set(l.id, { total: 0, completed: 0, directTotal: 0 });
    }
    for (const item of items) {
      const entry = map.get(item.listId);
      if (entry) {
        entry.total += 1;
        if (item.isCompleted) entry.completed += 1;
        if (!item.parentId) entry.directTotal += 1;
      }
    }
    return map;
  }, [lists, items]);

  // Helper to construct full breadcrumb path for any item (e.g. ["GOALS", "ABBU"])
  const getItemBreadcrumbPath = useCallback(
    (item: ListItem): string[] => {
      const list = lists.find((l) => l.id === item.listId);
      const listItems = items.filter((i) => i.listId === item.listId);
      const itemMap = new Map(listItems.map((i) => [i.id, i]));
      const ancestors: string[] = [];
      let curr = item.parentId;
      const visited = new Set<string>();
      while (curr && !visited.has(curr)) {
        visited.add(curr);
        const parent = itemMap.get(curr);
        if (parent) {
          ancestors.unshift(parent.title);
          curr = parent.parentId;
        } else {
          break;
        }
      }
      const path: string[] = [];
      if (list?.name) {
        path.push(list.name);
      }
      path.push(...ancestors);
      return path;
    },
    [lists, items]
  );

  // Helper to check if an item has any locked strict ancestor (list or parent items)
  const hasLockedStrictAncestor = useCallback(
    (item: ListItem): boolean => {
      if (isListLocked(item.listId)) return true;
      if (!item.parentId) return false;
      const listItems = items.filter((i) => i.listId === item.listId);
      const itemMap = new Map(listItems.map((i) => [i.id, i]));
      let curr: string | null | undefined = item.parentId;
      const visited = new Set<string>();
      while (curr && !visited.has(curr)) {
        visited.add(curr);
        if (lockedListPins[curr] && !unlockedListIds.has(curr)) {
          return true;
        }
        curr = itemMap.get(curr)?.parentId;
      }
      return false;
    },
    [items, isListLocked, lockedListPins, unlockedListIds]
  );

  // Helper to drill down directly to an item
  const navigateToItem = useCallback(
    (item: ListItem) => {
      const listItems = items.filter((i) => i.listId === item.listId);
      const itemMap = new Map(listItems.map((i) => [i.id, i]));
      const ancestors: ListItem[] = [];
      let curr = item.parentId;
      const visited = new Set<string>();
      while (curr && !visited.has(curr)) {
        visited.add(curr);
        const parent = itemMap.get(curr);
        if (parent) {
          ancestors.unshift(parent);
          curr = parent.parentId;
        } else {
          break;
        }
      }
      const hasSubtasks = listItems.some((i) => i.parentId === item.id);
      if (hasSubtasks) {
        ancestors.push(item);
      }

      pendingBreadcrumbsRef.current = ancestors;

      const firstLocked = getFirstLockedTargetForItem(item.id);
      if (firstLocked) {
        setPinTarget({
          type: firstLocked.type,
          id: firstLocked.id,
          title: firstLocked.title,
          listId: item.listId,
          openListOnUnlock: selectedListId !== item.listId,
        });
        setPinDialogMode("UNLOCK_TEMPORARY");
        setPinDialogOpen(true);
        return;
      }

      if (selectedListId === item.listId) {
        setItemBreadcrumbs(ancestors);
        pendingBreadcrumbsRef.current = null;
      } else {
        setSelectedListId(item.listId);
      }
      setSearchQuery("");
      setItemSearchQuery("");
    },
    [
      lists,
      items,
      selectedListId,
      getFirstLockedTargetForItem,
      setSearchQuery,
      setItemSearchQuery,
      setSelectedListId,
    ]
  );

  const handleJumpToGoto = useCallback(
    (goto: GotoTarget) => {
      if (goto.type === "LIST") {
        const targetList = lists.find((l) => l.id === goto.targetId);
        if (!targetList) return;
        setSearchQuery("");
        setItemSearchQuery("");
        pendingBreadcrumbsRef.current = [];
        if (isListLocked(targetList.id)) {
          setPinTarget({
            type: "LIST",
            id: targetList.id,
            title: targetList.name,
            listId: targetList.id,
            openListOnUnlock: selectedListId !== targetList.id,
          });
          setPinDialogMode("UNLOCK_TEMPORARY");
          setPinDialogOpen(true);
          return;
        }
        if (selectedListId === targetList.id) {
          setItemBreadcrumbs([]);
          pendingBreadcrumbsRef.current = null;
        } else {
          setSelectedListId(targetList.id);
        }
        return;
      }

      const targetItem = items.find((i) => i.id === goto.targetId);
      if (targetItem) {
        navigateToItem(targetItem);
      }
    },
    [lists, items, selectedListId, isListLocked, navigateToItem, setSearchQuery, setItemSearchQuery, setSelectedListId]
  );

  // Filtered lists and global items for overview (never expose items inside locked lists or locked folders)
  const {
    filteredLists,
    matchingGlobalItems,
    matchingActiveGlobalItems,
    matchingCompletedGlobalItems,
  } = useMemo(() => {
    if (!searchQuery.trim()) {
      return {
        filteredLists: lists,
        matchingGlobalItems: [],
        matchingActiveGlobalItems: [],
        matchingCompletedGlobalItems: [],
      };
    }
    const q = searchQuery.toLowerCase().trim();
    const matchingItems = items.filter(
      (i) =>
        !hasLockedStrictAncestor(i) &&
        !isItemDirectlyLocked(i.id) &&
        (i.title.toLowerCase().includes(q) || (i.notes && i.notes.toLowerCase().includes(q)))
    );
    const matchedLists = lists.filter((l) => l.name.toLowerCase().includes(q));
    return {
      filteredLists: matchedLists,
      matchingGlobalItems: matchingItems,
      matchingActiveGlobalItems: matchingItems.filter((i) => !i.isCompleted),
      matchingCompletedGlobalItems: matchingItems.filter((i) => i.isCompleted),
    };
  }, [lists, items, searchQuery, hasLockedStrictAncestor, isItemDirectlyLocked]);

  // Items for currently selected list
  const currentListItems = useMemo(() => {
    if (!selectedListId) return [];
    return items.filter((i) => i.listId === selectedListId);
  }, [items, selectedListId]);

  // Keep breadcrumbs synchronized with item state updates
  useEffect(() => {
    if (selectedListId && currentListItems.length > 0 && itemBreadcrumbs.length > 0) {
      const validMap = new Map(currentListItems.map((i) => [i.id, i]));
      const nextBreadcrumbs: ListItem[] = [];
      for (const crumb of itemBreadcrumbs) {
        const fresh = validMap.get(crumb.id);
        if (fresh) nextBreadcrumbs.push(fresh);
        else break;
      }
      if (
        nextBreadcrumbs.length !== itemBreadcrumbs.length ||
        nextBreadcrumbs.some((nb, idx) => nb !== itemBreadcrumbs[idx])
      ) {
        setItemBreadcrumbs(nextBreadcrumbs);
      }
    }
  }, [selectedListId, currentListItems, itemBreadcrumbs]);

  // Subtask statistics map per parent: directTotal (immediate children) + recursive total/completed
  const subtaskStatsMap = useMemo(() => {
    const childrenByParent = new Map<string, ListItem[]>();
    for (const it of currentListItems) {
      if (it.parentId) {
        const arr = childrenByParent.get(it.parentId) || [];
        arr.push(it);
        childrenByParent.set(it.parentId, arr);
      }
    }
    const map = new Map<string, { total: number; completed: number; directTotal: number }>();
    for (const parent of currentListItems) {
      const direct = childrenByParent.get(parent.id);
      if (!direct || direct.length === 0) continue;

      let total = 0;
      let completed = 0;
      const visited = new Set<string>([parent.id]);
      const queue = [...direct];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (visited.has(curr.id)) continue;
        visited.add(curr.id);
        total += 1;
        if (curr.isCompleted) completed += 1;
        const subChildren = childrenByParent.get(curr.id);
        if (subChildren) {
          for (const sc of subChildren) {
            if (!visited.has(sc.id)) queue.push(sc);
          }
        }
      }
      map.set(parent.id, { total, completed, directTotal: direct.length });
    }
    return map;
  }, [currentListItems]);

  // Scoped items for the current drill-down level
  const { scopedActiveItems, scopedCompletedItems } = useMemo(() => {
    const isSearching = itemSearchQuery.trim().length > 0;
    const q = itemSearchQuery.toLowerCase().trim();

    let base: ListItem[];
    if (isSearching) {
      base = currentListItems.filter(
        (i) =>
          !hasLockedStrictAncestor(i) &&
          !isItemDirectlyLocked(i.id) &&
          (i.title.toLowerCase().includes(q) || (i.notes && i.notes.toLowerCase().includes(q)))
      );
    } else if (currentParent == null) {
      base = currentListItems.filter((i) => !i.parentId);
    } else {
      base = currentListItems.filter((i) => i.parentId === currentParent.id);
    }

    const active = base.filter((i) => !i.isCompleted);
    const completed = base.filter((i) => i.isCompleted);

    return {
      scopedActiveItems: active.sort((a, b) => a.position - b.position),
      scopedCompletedItems: completed.sort(
        (a, b) => (b.completedAt || 0) - (a.completedAt || 0)
      ),
    };
  }, [currentListItems, itemSearchQuery, currentParent, hasLockedStrictAncestor, isItemDirectlyLocked]);

  // Keep selection strictly consistent with currently visible search/scope results
  const visibleOverviewListIds = useMemo(
    () => (selectedListId ? [] : (searchQuery.trim() ? filteredLists : lists).map((l) => l.id)),
    [selectedListId, searchQuery, filteredLists, lists]
  );
  const visibleOverviewItemIds = useMemo(
    () => (selectedListId || !searchQuery.trim() ? [] : matchingGlobalItems.map((i) => i.id)),
    [selectedListId, searchQuery, matchingGlobalItems]
  );
  const activeDetailLockTarget = useMemo(() => {
    if (!currentList) return null;
    if (isListLocked(currentList.id)) {
      return {
        type: "LIST" as const,
        id: currentList.id,
        title: currentList.name,
        listId: currentList.id,
      };
    }
    for (const crumb of itemBreadcrumbs) {
      if (isItemDirectlyLocked(crumb.id)) {
        return {
          type: "ITEM" as const,
          id: crumb.id,
          title: crumb.title,
          listId: crumb.listId,
        };
      }
    }
    return null;
  }, [currentList, isListLocked, itemBreadcrumbs, isItemDirectlyLocked]);

  const visibleDetailItemIds = useMemo(() => {
    if (!selectedListId || activeDetailLockTarget) return [];
    const base = [...scopedActiveItems, ...scopedCompletedItems];
    if (itemSearchQuery.trim()) return base.map((i) => i.id);

    const childrenByParent = new Map<string, ListItem[]>();
    for (const it of currentListItems) {
      if (it.parentId) {
        const arr = childrenByParent.get(it.parentId) || [];
        arr.push(it);
        childrenByParent.set(it.parentId, arr);
      }
    }

    const ids: string[] = [];
    const visited = new Set<string>();
    const collect = (list: ListItem[]) => {
      for (const it of list) {
        if (visited.has(it.id)) continue;
        visited.add(it.id);
        ids.push(it.id);
        if (
          (it.sublistStyle || "PAGE") === "INLINE" &&
          expandedInlineIds.has(it.id) &&
          !isItemDirectlyLocked(it.id)
        ) {
          const direct = childrenByParent.get(it.id) || [];
          const active = direct.filter((c) => !c.isCompleted);
          const completed = direct.filter((c) => c.isCompleted);
          collect([...active, ...completed]);
        }
      }
    };
    collect(base);
    return ids;
  }, [
    selectedListId,
    activeDetailLockTarget,
    scopedActiveItems,
    scopedCompletedItems,
    itemSearchQuery,
    currentListItems,
    expandedInlineIds,
    expandedInlineCompletedIds,
    isItemDirectlyLocked,
  ]);

  useEffect(() => {
    if (!isSelectionMode) return;
    if (!selectedListId) {
      pruneSelection(new Set(visibleOverviewListIds), new Set(visibleOverviewItemIds));
    } else {
      pruneSelection(new Set<string>(), new Set(visibleDetailItemIds));
    }
  }, [
    isSelectionMode,
    selectedListId,
    visibleOverviewListIds,
    visibleOverviewItemIds,
    visibleDetailItemIds,
    pruneSelection,
  ]);

  const toggleInlineExpand = useCallback(
    (itemId: string) => {
      if (isItemDirectlyLocked(itemId)) {
        const target = currentListItems.find((i) => i.id === itemId);
        if (target) {
          setPinTarget({
            type: "ITEM",
            id: target.id,
            title: target.title,
            listId: target.listId,
            expandInlineOnUnlock: true,
          });
          setPinDialogMode("UNLOCK_TEMPORARY");
          setPinDialogOpen(true);
        }
        return;
      }
      setExpandedInlineIds((prev) => {
        const next = new Set(prev);
        if (next.has(itemId)) next.delete(itemId);
        else next.add(itemId);
        return next;
      });
    },
    [isItemDirectlyLocked, currentListItems]
  );

  const handleLockItemAction = useCallback(
    (item: ListItem, action: "SET_PIN" | "UNLOCK" | "LOCK_NOW" | "REMOVE_PIN") => {
      if (action === "LOCK_NOW") {
        lockListAgain(item.id);
        setExpandedInlineIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        return;
      }
      setPinTarget({
        type: "ITEM",
        id: item.id,
        title: item.title,
        listId: item.listId,
        expandInlineOnUnlock: action === "UNLOCK" && (item.sublistStyle || "PAGE") === "INLINE",
        drillIntoOnUnlock: action === "UNLOCK" && (item.sublistStyle || "PAGE") !== "INLINE" ? item : undefined,
      });
      setPinDialogMode(
        action === "SET_PIN" ? "SET_PIN" : action === "REMOVE_PIN" ? "REMOVE_PIN" : "UNLOCK_TEMPORARY"
      );
      setPinDialogOpen(true);
    },
    [lockListAgain]
  );

  const handleShareItem = useCallback(
    (item: ListItem) => {
      setShareTarget({
        targetType: "ITEM",
        targetId: item.id,
        listId: item.listId,
        title: item.title,
        iconName: item.iconName || "list",
        hasPinLock: Boolean(lockedListPins[item.id] || lockedListPins[item.listId]),
      });
    },
    [lockedListPins]
  );

  const toggleInlineCompleted = useCallback((parentId: string) => {
    setExpandedInlineCompletedIds((prev) => {
      const next = new Set(prev);
      if (next.has(parentId)) next.delete(parentId);
      else next.add(parentId);
      return next;
    });
  }, []);

  const handleToggleSublistStyle = useCallback(
    async (item: ListItem) => {
      const nextStyle: SublistStyle =
        (item.sublistStyle || "PAGE") === "INLINE" ? "PAGE" : "INLINE";
      await updateItem(userCode, item.id, { sublistStyle: nextStyle });
      if (nextStyle === "INLINE") {
        setExpandedInlineIds((prev) => {
          const next = new Set(prev);
          next.add(item.id);
          return next;
        });
      }
    },
    [updateItem, userCode]
  );

  const renderInlineChildren = useCallback(
    (parentItem: ListItem) => (
      <InlineSublistBranch
        parentItem={parentItem}
        allListItems={currentListItems}
        subtaskStatsMap={subtaskStatsMap}
        isSelectionMode={isSelectionMode}
        selectedItemIds={selectedItemIds}
        expandedInlineIds={expandedInlineIds}
        expandedInlineCompletedIds={expandedInlineCompletedIds}
        onToggleInlineExpand={toggleInlineExpand}
        onToggleInlineCompleted={toggleInlineCompleted}
        onToggleSublistStyle={handleToggleSublistStyle}
        isItemDirectlyLocked={isItemDirectlyLocked}
        hasItemPin={(id) => Boolean(lockedListPins[id])}
        onLockItemAction={handleLockItemAction}
        onShareItem={handleShareItem}
        onToggleSelect={toggleSelectItem}
        onToggleSelectGroup={selectAllItems}
        onToggleCompletion={(itemId) => toggleItemCompletion(userCode, itemId)}
        onQuickAdd={async (parentId, title) => {
          if (selectedListId) {
            await createItem(userCode, selectedListId, title, parentId);
          }
        }}
        onReorderSiblings={async (reordered) => {
          await reorderItems(userCode, reordered);
        }}
        onDrillDown={(it) => {
          if (isItemDirectlyLocked(it.id)) {
            handleLockItemAction(it, "UNLOCK");
            return;
          }
          setItemSearchQuery("");
          setItemBreadcrumbs((prev) => [...prev, it]);
        }}
        onShowDetails={setItemForDetails}
        onEditItem={setItemToEdit}
        onAddSubtasks={(parent) => {
          const subCount = subtaskStatsMap.get(parent.id)?.total || 0;
          if (subCount === 0) {
            setLeafItemForAddSubtasks(parent);
          } else {
            setParentForSubtasks(parent);
            setAddMultipleOpen(true);
          }
        }}
        onAdjustParent={setItemForAdjustParent}
        onCopyItem={(it) => setBatchItemsToCopy([it])}
        onDuplicateItem={(it) => duplicateItem(userCode, it.id)}
        onOpenGoto={setItemForGoto}
        onJumpGoto={handleJumpToGoto}
        onDeleteItem={setItemToDelete}
      />
    ),
    [
      currentListItems,
      subtaskStatsMap,
      isSelectionMode,
      selectedItemIds,
      expandedInlineIds,
      expandedInlineCompletedIds,
      toggleInlineExpand,
      toggleInlineCompleted,
      handleToggleSublistStyle,
      isItemDirectlyLocked,
      lockedListPins,
      handleLockItemAction,
      handleShareItem,
      toggleSelectItem,
      selectAllItems,
      toggleItemCompletion,
      userCode,
      selectedListId,
      createItem,
      duplicateItem,
      handleJumpToGoto,
      reorderItems,
    ]
  );

  const handleQuickAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickItemTitle.trim() || !selectedListId) return;
    const title = quickItemTitle.trim();
    setQuickItemTitle("");
    await createItem(
      userCode,
      selectedListId,
      title,
      currentParent ? currentParent.id : null
    );
  };

  const handleListDragEnd = async (event: DragEndEvent) => {
    document.body.classList.remove("is-dragging");
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = lists.findIndex((l) => l.id === active.id);
    const newIdx = lists.findIndex((l) => l.id === over.id);
    if (oldIdx !== -1 && newIdx !== -1) {
      const reordered = arrayMove(lists, oldIdx, newIdx);
      await reorderLists(userCode, reordered);
    }
  };

  const handleItemDragEnd = async (event: DragEndEvent) => {
    document.body.classList.remove("is-dragging");
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = scopedActiveItems.findIndex((i) => i.id === active.id);
    const newIdx = scopedActiveItems.findIndex((i) => i.id === over.id);
    if (oldIdx !== -1 && newIdx !== -1) {
      const reordered = arrayMove(scopedActiveItems, oldIdx, newIdx);
      await reorderItems(userCode, reordered);
    }
  };

  const currentStats = currentList ? listStatsMap.get(currentList.id) : null;
  const headerStats = currentParent
    ? subtaskStatsMap.get(currentParent.id) || { total: 0, completed: 0 }
    : currentStats;
  const headerPercent =
    headerStats && headerStats.total > 0
      ? Math.round((headerStats.completed / headerStats.total) * 100)
      : 0;
  const headerTitle = currentParent?.title || currentList?.name || "";
  const headerIcon = currentParent
    ? currentParent.iconName || "list"
    : currentList?.iconName || "list";

  return (
        <div className="flex-1 flex flex-col w-full max-w-4xl mx-auto px-4 sm:px-6">
          {/* ======================================================== */}
          {/* SCREEN 1: LISTS OVERVIEW SCREEN                           */}
          {/* ======================================================== */}
          {!selectedListId ? (
            <>
              <AppHeader />

              {/* Persistent Search and Controls Row */}
              <div className="flex items-center gap-2 mt-3 mb-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#918EA2] pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search lists..."
                    className="w-full bg-[#111114] border border-[#1C1C20] hover:border-[#474556]/50 focus:border-[#C5C0FF] rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-[#E3E1EC] placeholder-[#918EA2] transition-colors focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#918EA2] hover:text-white p-0.5 rounded-full"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCreateListOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#111114] border border-[#1C1C20] text-[#C5C0FF] hover:bg-[#C5C0FF]/10 hover:border-[#C5C0FF]/40 transition-colors shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New List</span>
                </button>

                {/* 3-dots Menu Button */}
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      className="p-2 rounded-xl bg-[#111114] border border-[#1C1C20] text-[#918EA2] hover:text-white hover:border-[#474556] transition-colors shrink-0"
                      title="More options"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="end"
                      sideOffset={6}
                      className="z-50 min-w-[170px] bg-[#1C1C20] border border-[#474556]/40 rounded-xl p-1 shadow-2xl animate-in fade-in-80"
                    >
                      <DropdownMenu.Item
                        onClick={() => {
                          if (isSelectionMode) exitSelectionMode();
                          else enterSelectionMode();
                        }}
                        className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg cursor-pointer outline-none transition-colors text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF]"
                      >
                        <CheckSquare className="w-4 h-4 text-[#C5C0FF]" />
                        <span>
                          {isSelectionMode
                            ? "Exit Selection"
                            : searchQuery.trim()
                            ? matchingGlobalItems.length > 0 && filteredLists.length === 0
                              ? "Select Items"
                              : "Select Results"
                            : "Select Lists"}
                        </span>
                      </DropdownMenu.Item>
                      {isSelectionMode && visibleOverviewItemIds.length > 0 && (
                        <DropdownMenu.Item
                          onClick={() => selectAllItems(visibleOverviewItemIds)}
                          className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg cursor-pointer outline-none transition-colors text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF]"
                        >
                          <Check className="w-4 h-4 text-[#C5C0FF]" />
                          <span>
                            {visibleOverviewItemIds.every((id) => selectedItemIds.has(id))
                              ? "Deselect All Items"
                              : `Select All Items (${visibleOverviewItemIds.length})`}
                          </span>
                        </DropdownMenu.Item>
                      )}
                      {isSelectionMode && visibleOverviewListIds.length > 0 && (
                        <DropdownMenu.Item
                          onClick={() => selectAllLists(visibleOverviewListIds)}
                          className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg cursor-pointer outline-none transition-colors text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF]"
                        >
                          <Check className="w-4 h-4 text-[#C5C0FF]" />
                          <span>
                            {visibleOverviewListIds.every((id) => selectedListIds.has(id))
                              ? "Deselect All Lists"
                              : `Select All Lists (${visibleOverviewListIds.length})`}
                          </span>
                        </DropdownMenu.Item>
                      )}
                      <DropdownMenu.Item
                        onClick={() => {
                          fetchLists(userCode, true);
                          fetchItems(userCode, true);
                        }}
                        className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg cursor-pointer outline-none transition-colors text-[#E3E1EC] hover:bg-[#252529] hover:text-[#68DBA9]"
                      >
                        <RefreshCw className="w-4 h-4 text-[#68DBA9]" />
                        <span>Refresh Lists</span>
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              </div>

              {isSelectionMode && (
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4 px-3 py-2 rounded-xl bg-[#16161F] border border-[#5A45FF]/35 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#C5C0FF]">
                      {selectedListIds.size + selectedItemIds.size} selected
                    </span>
                    {searchQuery.trim() && (
                      <span className="text-[11px] text-[#918EA2]">
                        (scoped to search results)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {visibleOverviewListIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => selectAllLists(visibleOverviewListIds)}
                        className="px-2.5 py-1 rounded-lg bg-[#5A45FF]/15 hover:bg-[#5A45FF]/25 text-[#C5C0FF] font-semibold transition-colors"
                      >
                        {visibleOverviewListIds.every((id) => selectedListIds.has(id))
                          ? "Deselect Lists"
                          : `Select All Lists (${visibleOverviewListIds.length})`}
                      </button>
                    )}
                    {visibleOverviewItemIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => selectAllItems(visibleOverviewItemIds)}
                        className="px-2.5 py-1 rounded-lg bg-[#5A45FF]/15 hover:bg-[#5A45FF]/25 text-[#C5C0FF] font-semibold transition-colors"
                      >
                        {visibleOverviewItemIds.every((id) => selectedItemIds.has(id))
                          ? "Deselect Items"
                          : `Select All Items (${visibleOverviewItemIds.length})`}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={exitSelectionMode}
                      className="px-2.5 py-1 rounded-lg bg-[#1C1C20] hover:bg-[#252529] text-[#918EA2] hover:text-white font-medium transition-colors"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}

              <div>
                {searchQuery.trim() ? (
                  /* Search View: Show matching lists AND matching items */
                  filteredLists.length === 0 && matchingGlobalItems.length === 0 ? (
                    <div className="text-center py-16 px-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#161619] border border-[#1C1C20] flex items-center justify-center mx-auto mb-3 text-[#C5C0FF]">
                        <Search className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-semibold text-white">
                        No lists or items matching "{searchQuery}"
                      </p>
                      <p className="text-xs text-[#918EA2] mt-1 max-w-xs mx-auto">
                        Try searching for another keyword or check spelling.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-6 pb-24">
                      {/* Matching Lists Section */}
                      {filteredLists.length > 0 && (
                        <div>
                          <div className="flex items-center justify-between mb-3 px-1">
                            <h2 className="text-xs font-bold uppercase tracking-wider text-[#918EA2]">
                              Lists ({filteredLists.length})
                            </h2>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {filteredLists.map((list) => {
                              const stats = listStatsMap.get(list.id) || { total: 0, completed: 0, directTotal: 0 };
                              const locked = isListLocked(list.id);
                              return (
                                <ListCard
                                  key={list.id}
                                  list={list}
                                  totalItems={stats.total}
                                  completedItems={stats.completed}
                                  directSubtasks={stats.directTotal}
                                  isLocked={locked}
                                  onClick={() => {
                                    if (locked) {
                                      setPinTarget({
                                        type: "LIST",
                                        id: list.id,
                                        title: list.name,
                                        listId: list.id,
                                        openListOnUnlock: true,
                                      });
                                      setPinDialogMode("UNLOCK_TEMPORARY");
                                      setPinDialogOpen(true);
                                    } else {
                                      setSearchQuery("");
                                      setSelectedListId(list.id);
                                    }
                                  }}
                                  onEdit={() => setListToEdit(list)}
                                  onAdjustParent={() => setListToAdjustParent(list)}
                                  onDelete={() => {
                                    if (!locked) {
                                      setListToDelete(list);
                                    }
                                  }}
                                  onShowDetails={() => setListForDetails(list)}
                                  onToggleLock={() => {
                                    setPinTarget({
                                      type: "LIST",
                                      id: list.id,
                                      title: list.name,
                                      listId: list.id,
                                    });
                                    if (lockedListPins[list.id]) {
                                      setPinDialogMode("REMOVE_PIN");
                                    } else {
                                      setPinDialogMode("SET_PIN");
                                    }
                                    setPinDialogOpen(true);
                                  }}
                                  onShare={() =>
                                    setShareTarget({
                                      targetType: "LIST",
                                      targetId: list.id,
                                      listId: list.id,
                                      title: list.name,
                                      iconName: list.iconName || "list",
                                      hasPinLock: Boolean(lockedListPins[list.id]),
                                    })
                                  }
                                  isSelectionMode={isSelectionMode}
                                  isSelected={selectedListIds.has(list.id)}
                                  onToggleSelect={() => toggleSelectList(list.id)}
                                />
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Matching Items Section */}
                      {matchingGlobalItems.length > 0 && (
                        <div className="space-y-4">
                          {matchingActiveGlobalItems.length > 0 && (
                            <div>
                              <div className="flex items-center justify-between mb-3 px-1">
                                <h2 className="text-xs font-bold uppercase tracking-wider text-[#918EA2]">
                                  Items ({matchingActiveGlobalItems.length})
                                </h2>
                              </div>
                              <div className="space-y-2">
                                {matchingActiveGlobalItems.map((item) => (
                                  <SearchItemRow
                                    key={item.id}
                                    item={item}
                                    bPath={getItemBreadcrumbPath(item)}
                                    onNavigate={() => navigateToItem(item)}
                                    onToggle={() => toggleItemCompletion(userCode, item.id)}
                                    onShowDetails={() => setItemForDetails(item)}
                                    onAdjustParent={() => setItemForAdjustParent(item)}
                                    onCopyItem={() => setBatchItemsToCopy([item])}
                                    onDuplicateItem={() => duplicateItem(userCode, item.id)}
                                    onOpenGoto={() => setItemForGoto(item)}
                                    onJumpGoto={handleJumpToGoto}
                                    isSelectionMode={isSelectionMode}
                                    isSelected={selectedItemIds.has(item.id)}
                                    onToggleSelect={() => toggleSelectItem(item.id)}
                                  />
                                ))}
                              </div>
                            </div>
                          )}

                          {matchingCompletedGlobalItems.length > 0 && (() => {
                            const completedIds = matchingCompletedGlobalItems.map((i) => i.id);
                            const allCompletedSelected =
                              completedIds.length > 0 &&
                              completedIds.every((id) => selectedItemIds.has(id));
                            return (
                              <div className="pt-2 border-t border-[#1C1C20]">
                                <div
                                  onClick={() =>
                                    setOverviewSearchCompletedExpanded((prev) => !prev)
                                  }
                                  className="w-full flex items-center justify-between py-2 text-xs font-semibold text-[#918EA2] hover:text-[#E3E1EC] uppercase tracking-wider cursor-pointer"
                                >
                                  <div className="flex items-center gap-2">
                                    {isSelectionMode && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          selectAllItems(completedIds);
                                        }}
                                        className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                                          allCompletedSelected
                                            ? "bg-[#5A45FF] border-[#5A45FF] text-white"
                                            : "border-[#918EA2] bg-transparent hover:border-[#C5C0FF]"
                                        }`}
                                        title={
                                          allCompletedSelected
                                            ? "Unselect all completed"
                                            : "Select all completed"
                                        }
                                      >
                                        {allCompletedSelected && (
                                          <Check className="w-3 h-3 stroke-[2.5]" />
                                        )}
                                      </button>
                                    )}
                                    <CheckCircle2 className="w-4 h-4 text-[#68DBA9]" />
                                    <span>
                                      Completed ({matchingCompletedGlobalItems.length})
                                    </span>
                                  </div>
                                  <ChevronDown
                                    className={`w-4 h-4 transition-transform duration-200 ${
                                      overviewSearchCompletedExpanded ? "rotate-180" : ""
                                    }`}
                                  />
                                </div>

                                {overviewSearchCompletedExpanded && (
                                  <div className="space-y-2 mt-2">
                                    {matchingCompletedGlobalItems.map((item) => (
                                      <SearchItemRow
                                        key={item.id}
                                        item={item}
                                        bPath={getItemBreadcrumbPath(item)}
                                        onNavigate={() => navigateToItem(item)}
                                        onToggle={() => toggleItemCompletion(userCode, item.id)}
                                        onShowDetails={() => setItemForDetails(item)}
                                        onAdjustParent={() => setItemForAdjustParent(item)}
                                        onCopyItem={() => setBatchItemsToCopy([item])}
                                        onDuplicateItem={() => duplicateItem(userCode, item.id)}
                                        onOpenGoto={() => setItemForGoto(item)}
                                        onJumpGoto={handleJumpToGoto}
                                        isSelectionMode={isSelectionMode}
                                        isSelected={selectedItemIds.has(item.id)}
                                        onToggleSelect={() => toggleSelectItem(item.id)}
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  /* Standard Lists View (when not searching) */
                  <>
                    <div className="flex items-center justify-between mb-3 px-1">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-[#918EA2]">
                        My Task Lists ({lists.length})
                      </h2>
                    </div>

                    {lists.length === 0 ? (
                      <div className="text-center py-16 px-4">
                        <div className="w-12 h-12 rounded-2xl bg-[#161619] border border-[#1C1C20] flex items-center justify-center mx-auto mb-3 text-[#C5C0FF]">
                          <Layers className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-semibold text-white">No task lists yet</p>
                        <p className="text-xs text-[#918EA2] mt-1 max-w-xs mx-auto">
                          Create dedicated lists for groceries, work projects, travel packing, or personal goals.
                        </p>
                      </div>
                    ) : (
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragStart={() => document.body.classList.add("is-dragging")}
                        onDragEnd={handleListDragEnd}
                        onDragCancel={() => document.body.classList.remove("is-dragging")}
                      >
                        <SortableContext
                          items={lists.map((l) => l.id)}
                          strategy={rectSortingStrategy}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-24">
                            {lists.map((list) => {
                              const stats = listStatsMap.get(list.id) || { total: 0, completed: 0, directTotal: 0 };
                              const locked = isListLocked(list.id);
                              return (
                                <SortableListCard
                                  key={list.id}
                                  list={list}
                                  totalItems={stats.total}
                                  completedItems={stats.completed}
                                  directSubtasks={stats.directTotal}
                                  isLocked={locked}
                                  onClick={() => {
                                    if (locked) {
                                      setPinTarget({
                                        type: "LIST",
                                        id: list.id,
                                        title: list.name,
                                        listId: list.id,
                                        openListOnUnlock: true,
                                      });
                                      setPinDialogMode("UNLOCK_TEMPORARY");
                                      setPinDialogOpen(true);
                                    } else {
                                      setSearchQuery("");
                                      setSelectedListId(list.id);
                                    }
                                  }}
                                  onEdit={() => setListToEdit(list)}
                                  onAdjustParent={() => setListToAdjustParent(list)}
                                  onDelete={() => {
                                    if (!locked) {
                                      setListToDelete(list);
                                    }
                                  }}
                                  onShowDetails={() => setListForDetails(list)}
                                  onToggleLock={() => {
                                    setPinTarget({
                                      type: "LIST",
                                      id: list.id,
                                      title: list.name,
                                      listId: list.id,
                                    });
                                    if (lockedListPins[list.id]) {
                                      setPinDialogMode("REMOVE_PIN");
                                    } else {
                                      setPinDialogMode("SET_PIN");
                                    }
                                    setPinDialogOpen(true);
                                  }}
                                  onShare={() =>
                                    setShareTarget({
                                      targetType: "LIST",
                                      targetId: list.id,
                                      listId: list.id,
                                      title: list.name,
                                      iconName: list.iconName || "list",
                                      hasPinLock: Boolean(lockedListPins[list.id]),
                                    })
                                  }
                                  isSelectionMode={isSelectionMode}
                                  isSelected={selectedListIds.has(list.id)}
                                  onToggleSelect={() => toggleSelectList(list.id)}
                                />
                              );
                            })}
                          </div>
                        </SortableContext>
                      </DndContext>
                    )}
                  </>
                )}
              </div>

              {/* FAB (+) for creating list */}
              <FloatingActionButton
                hidden={isSelectionMode}
                label="Create list"
                onClick={() => setCreateListOpen(true)}
              />

              {/* Selection Bar for Lists and/or Searched Items */}
              {isSelectionMode && (selectedListIds.size > 0 || selectedItemIds.size > 0) && (
                selectedItemIds.size > 0 && selectedListIds.size === 0 ? (
                  <SelectionActionBar
                    selectedCount={selectedItemIds.size}
                    onClear={clearSelection}
                    onComplete={() =>
                      batchCompleteItems(userCode, Array.from(selectedItemIds))
                    }
                    onAdjustParent={() => {
                      const selItems = items.filter((i) => selectedItemIds.has(i.id));
                      setBatchItemsToAdjust(selItems);
                    }}
                    onCopy={() => {
                      const selItems = items.filter((i) => selectedItemIds.has(i.id));
                      setBatchItemsToCopy(selItems);
                    }}
                    onDelete={() =>
                      batchDeleteItems(userCode, Array.from(selectedItemIds))
                    }
                  />
                ) : selectedListIds.size > 0 && selectedItemIds.size === 0 ? (
                  <SelectionActionBar
                    selectedCount={selectedListIds.size}
                    onClear={clearSelection}
                    onAdjustParent={() => {
                      const sel = lists.filter((l) => selectedListIds.has(l.id));
                      setBatchListsToAdjust(sel);
                    }}
                    onCopy={() => {
                      const sel = lists.filter((l) => selectedListIds.has(l.id));
                      setBatchListsToCopy(sel);
                    }}
                    onDelete={() => {
                      const unlockedIds = Array.from(selectedListIds).filter(
                        (id) => !isListLocked(id)
                      );
                      if (unlockedIds.length > 0) {
                        batchDeleteLists(userCode, unlockedIds);
                      } else {
                        clearSelection();
                      }
                    }}
                  />
                ) : (
                  <SelectionActionBar
                    selectedCount={selectedListIds.size + selectedItemIds.size}
                    onClear={clearSelection}
                    onComplete={async () => {
                      if (selectedItemIds.size > 0) {
                        await batchCompleteItems(userCode, Array.from(selectedItemIds));
                      }
                    }}
                    onDelete={async () => {
                      if (selectedItemIds.size > 0) {
                        await batchDeleteItems(userCode, Array.from(selectedItemIds));
                      }
                      const unlockedIds = Array.from(selectedListIds).filter(
                        (id) => !isListLocked(id)
                      );
                      if (unlockedIds.length > 0) {
                        await batchDeleteLists(userCode, unlockedIds);
                      }
                    }}
                  />
                )
              )}
            </>
          ) : (
            /* ======================================================== */
            /* SCREEN 2: LIST DETAIL VIEW                                */
            /* ======================================================== */
            <div className="flex-1 flex flex-col">
              {/* Toolbar Header */}
              <div className="sticky top-0 z-30 bg-[#09090B]/90 backdrop-blur-md border-b border-[#1C1C20] py-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 truncate">
                    <button
                      type="button"
                      onClick={() => {
                        if (itemSearchQuery) {
                          setItemSearchQuery("");
                        } else if (itemBreadcrumbs.length > 0) {
                          setItemBreadcrumbs((prev) => prev.slice(0, -1));
                        } else {
                          if (currentList) {
                            lockAllInList(currentList.id);
                          }
                          setSelectedListId(null);
                          setItemBreadcrumbs([]);
                        }
                      }}
                      className="p-1.5 rounded-xl text-[#918EA2] hover:text-white hover:bg-[#161619] transition-colors"
                      title={itemBreadcrumbs.length > 0 ? "Back one level" : "Back to lists"}
                    >
                      <ArrowLeft className="w-5 h-5" />
                    </button>

                    <div className="w-8 h-8 rounded-xl bg-[#161619] border border-[#1C1C20] flex items-center justify-center text-[#C5C0FF] shrink-0">
                      {renderListIcon(headerIcon, "w-4 h-4")}
                    </div>

                    <div className="truncate">
                      <h2 className="text-base font-bold text-white truncate">
                        {headerTitle}
                      </h2>
                      <span className="text-[11px] text-[#918EA2]">
                        {headerStats?.completed || 0}/{headerStats?.total || 0} completed{headerStats && headerStats.total > 0 ? ` · ${headerPercent}%` : ""}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-3">
                    {/* Search box (flex-1) */}
                    <div className="relative flex-1">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#918EA2] pointer-events-none" />
                      <input
                        type="text"
                        value={itemSearchQuery}
                        onChange={(e) => setItemSearchQuery(e.target.value)}
                        placeholder={currentParent ? `Search in ${currentParent.title}...` : "Search items in this list..."}
                        className="w-full bg-[#111114] border border-[#1C1C20] hover:border-[#474556]/50 focus:border-[#C5C0FF] rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-[#E3E1EC] placeholder-[#918EA2] transition-colors focus:outline-none"
                      />
                      {itemSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setItemSearchQuery("")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#918EA2] hover:text-white p-0.5 rounded-full"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* 3-dots Menu */}
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger asChild>
                        <button
                          type="button"
                          className="p-2 rounded-xl bg-[#111114] border border-[#1C1C20] text-[#918EA2] hover:text-white hover:border-[#474556] transition-colors shrink-0"
                          title="More options"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </DropdownMenu.Trigger>

                      <DropdownMenu.Portal>
                        <DropdownMenu.Content
                          align="end"
                          sideOffset={6}
                          className="z-50 min-w-[180px] bg-[#1C1C20] border border-[#474556]/40 rounded-xl p-1 shadow-2xl animate-in fade-in-80"
                        >
                          {currentParent ? (
                            <DropdownMenu.Item
                              onClick={() => setItemToEdit(currentParent)}
                              className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5 text-[#C5C0FF]" />
                              <span>Edit Parent</span>
                            </DropdownMenu.Item>
                          ) : (
                            currentList && (
                              <DropdownMenu.Item
                                onClick={() => setListToEdit(currentList)}
                                className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                              >
                                <Edit2 className="w-3.5 h-3.5 text-[#C5C0FF]" />
                                <span>Edit List</span>
                              </DropdownMenu.Item>
                            )
                          )}
                          {currentList && !activeDetailLockTarget && (
                            <DropdownMenu.Item
                              onClick={() => {
                                setParentForSubtasks(currentParent);
                                setAddMultipleOpen(true);
                              }}
                              className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                            >
                              <Layers className="w-3.5 h-3.5 text-[#C5C0FF]" />
                              <span>Add Multiple Items</span>
                            </DropdownMenu.Item>
                          )}
                          {(currentParent || currentList) && (
                            <DropdownMenu.Item
                              onClick={() => {
                                if (currentParent) {
                                  handleShareItem(currentParent);
                                } else if (currentList) {
                                  setShareTarget({
                                    targetType: "LIST",
                                    targetId: currentList.id,
                                    listId: currentList.id,
                                    title: currentList.name,
                                    iconName: currentList.iconName || "list",
                                    hasPinLock: Boolean(lockedListPins[currentList.id]),
                                  });
                                }
                              }}
                              className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#68DBA9] rounded-lg cursor-pointer outline-none transition-colors"
                            >
                              <Share2 className="w-3.5 h-3.5 text-[#68DBA9]" />
                              <span>{currentParent ? "Share Parent Folder" : "Share List"}</span>
                            </DropdownMenu.Item>
                          )}
                          <DropdownMenu.Item
                            onClick={() => {
                              if (currentList) setListForDetails(currentList);
                            }}
                            className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#C5C0FF]" />
                            <span>List Details</span>
                          </DropdownMenu.Item>
                          <DropdownMenu.Item
                            onClick={() => {
                              if (currentList) setListToAdjustParent(currentList);
                            }}
                            className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#FFB77D] rounded-lg cursor-pointer outline-none transition-colors"
                          >
                            <FolderTree className="w-3.5 h-3.5 text-[#FFB77D]" />
                            <span>Adjust Parent List</span>
                          </DropdownMenu.Item>
                          {(() => {
                            const lockScopeId = currentParent?.id || currentList?.id || "";
                            const lockScopeTitle = currentParent?.title || currentList?.name || "List";
                            const lockScopeType: "LIST" | "ITEM" = currentParent ? "ITEM" : "LIST";
                            const lockScopeListId = currentParent?.listId || currentList?.id || "";
                            if (!lockScopeId) return null;
                            const hasScopePin = Boolean(lockedListPins[lockScopeId]);
                            const isScopeLocked = hasScopePin && !unlockedListIds.has(lockScopeId);
                            const scopeNoun = currentParent ? "Folder" : "List";

                            if (isScopeLocked) {
                              return (
                                <DropdownMenu.Item
                                  onClick={() => {
                                    setPinTarget({
                                      type: lockScopeType,
                                      id: lockScopeId,
                                      title: lockScopeTitle,
                                      listId: lockScopeListId,
                                    });
                                    setPinDialogMode("UNLOCK_TEMPORARY");
                                    setPinDialogOpen(true);
                                  }}
                                  className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#68DBA9] rounded-lg cursor-pointer outline-none transition-colors"
                                >
                                  <Unlock className="w-3.5 h-3.5 text-[#68DBA9]" />
                                  <span>Unlock {scopeNoun}</span>
                                </DropdownMenu.Item>
                              );
                            }
                            if (hasScopePin) {
                              return (
                                <>
                                  <DropdownMenu.Item
                                    onClick={() => lockListAgain(lockScopeId)}
                                    className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#FFB77D] rounded-lg cursor-pointer outline-none transition-colors"
                                  >
                                    <Lock className="w-3.5 h-3.5 text-[#FFB77D]" />
                                    <span>Lock Now</span>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Item
                                    onClick={() => {
                                      setPinTarget({
                                        type: lockScopeType,
                                        id: lockScopeId,
                                        title: lockScopeTitle,
                                        listId: lockScopeListId,
                                      });
                                      setPinDialogMode("REMOVE_PIN");
                                      setPinDialogOpen(true);
                                    }}
                                    className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#FFB4AB] rounded-lg cursor-pointer outline-none transition-colors"
                                  >
                                    <Unlock className="w-3.5 h-3.5 text-[#FFB4AB]" />
                                    <span>Unlock Permanently</span>
                                  </DropdownMenu.Item>
                                </>
                              );
                            }
                            return (
                              <DropdownMenu.Item
                                onClick={() => {
                                  setPinTarget({
                                    type: lockScopeType,
                                    id: lockScopeId,
                                    title: lockScopeTitle,
                                    listId: lockScopeListId,
                                  });
                                  setPinDialogMode("SET_PIN");
                                  setPinDialogOpen(true);
                                }}
                                className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                              >
                                <Lock className="w-3.5 h-3.5 text-[#C5C0FF]" />
                                <span>Lock {scopeNoun}</span>
                              </DropdownMenu.Item>
                            );
                          })()}
                          {!activeDetailLockTarget && (
                            <DropdownMenu.Item
                              onClick={() => {
                                if (isSelectionMode) exitSelectionMode();
                                else enterSelectionMode();
                              }}
                              className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                            >
                              <CheckSquare className="w-3.5 h-3.5 text-[#C5C0FF]" />
                              <span>{isSelectionMode ? "Exit Selection" : "Select Items"}</span>
                            </DropdownMenu.Item>
                          )}
                          {isSelectionMode && visibleDetailItemIds.length > 0 && (
                            <DropdownMenu.Item
                              onClick={() => selectAllItems(visibleDetailItemIds)}
                              className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#C5C0FF] rounded-lg cursor-pointer outline-none transition-colors"
                            >
                              <Check className="w-3.5 h-3.5 text-[#C5C0FF]" />
                              <span>
                                {visibleDetailItemIds.every((id) => selectedItemIds.has(id))
                                  ? "Deselect All"
                                  : `Select All (${visibleDetailItemIds.length})`}
                              </span>
                            </DropdownMenu.Item>
                          )}
                          <DropdownMenu.Item
                            onClick={() => fetchItems(userCode, true)}
                            className="flex items-center gap-2 px-3 py-2 text-xs text-[#E3E1EC] hover:bg-[#252529] hover:text-[#68DBA9] rounded-lg cursor-pointer outline-none transition-colors"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-[#68DBA9]" />
                            <span>Refresh Items</span>
                          </DropdownMenu.Item>
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                  </div>

                  {isSelectionMode && !activeDetailLockTarget && (
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 px-3 py-1.5 rounded-xl bg-[#16161F] border border-[#5A45FF]/35 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#C5C0FF]">
                          {selectedItemIds.size} selected
                        </span>
                        {itemSearchQuery.trim() && (
                          <span className="text-[11px] text-[#918EA2]">
                            (in search results)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {visibleDetailItemIds.length > 0 && (
                          <button
                            type="button"
                            onClick={() => selectAllItems(visibleDetailItemIds)}
                            className="px-2.5 py-1 rounded-lg bg-[#5A45FF]/15 hover:bg-[#5A45FF]/25 text-[#C5C0FF] font-semibold transition-colors"
                          >
                            {visibleDetailItemIds.every((id) => selectedItemIds.has(id))
                              ? "Deselect All"
                              : `Select All (${visibleDetailItemIds.length})`}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={exitSelectionMode}
                          className="px-2.5 py-1 rounded-lg bg-[#1C1C20] hover:bg-[#252529] text-[#918EA2] hover:text-white font-medium transition-colors"
                        >
                          Done
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {!currentList || !isListLocked(currentList.id) ? (
                  /* Breadcrumb Navigation Bar */
                  <div className="flex items-center gap-1.5 pt-2.5 pb-1 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setItemBreadcrumbs([])}
                      className={`px-2.5 py-1 rounded-lg text-xs transition-colors flex items-center gap-1.5 shrink-0 ${
                        itemBreadcrumbs.length === 0
                          ? "bg-[#C5C0FF]/15 text-[#C5C0FF] font-bold"
                          : "text-[#918EA2] hover:text-white hover:bg-[#161619]"
                      }`}
                    >
                      <span>{currentList?.name}</span>
                    </button>

                    {itemBreadcrumbs.map((crumb, idx) => {
                      const isLast = idx === itemBreadcrumbs.length - 1;
                      return (
                        <React.Fragment key={crumb.id}>
                          <ChevronRight className="w-3.5 h-3.5 text-[#474556] shrink-0" />
                          <button
                            type="button"
                            onClick={() => setItemBreadcrumbs(itemBreadcrumbs.slice(0, idx + 1))}
                            className={`px-2.5 py-1 rounded-lg text-xs transition-colors truncate max-w-[160px] shrink-0 ${
                              isLast
                                ? "bg-[#C5C0FF]/15 text-[#C5C0FF] font-bold"
                                : "text-[#918EA2] hover:text-white hover:bg-[#161619]"
                            }`}
                            title={crumb.title}
                          >
                            {crumb.title}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              {activeDetailLockTarget ? (
                <div className="flex-1 flex flex-col items-center justify-center py-20 px-4 text-center">
                  <div className="w-16 h-16 rounded-2xl bg-[#5A45FF]/10 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] mb-4 shadow-lg shadow-[#5A45FF]/10">
                    <Lock className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-1.5">
                    {activeDetailLockTarget.title} is Locked
                  </h3>
                  <p className="text-xs text-[#918EA2] max-w-sm mb-6 leading-relaxed">
                    This {activeDetailLockTarget.type === "LIST" ? "list" : "parent folder"} is protected with a PIN. Enter the PIN to view subtasks and manage items inside it.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPinTarget(activeDetailLockTarget);
                      setPinDialogMode("UNLOCK_TEMPORARY");
                      setPinDialogOpen(true);
                    }}
                    className="px-6 py-2.5 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 text-white font-semibold text-xs flex items-center gap-2 transition-colors shadow-lg shadow-[#5A45FF]/20"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Enter PIN to Unlock</span>
                  </button>
                </div>
              ) : (
                <>

              {/* Inline Quick Add Item */}
              <form onSubmit={handleQuickAddItem} className="mt-3 mb-4">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickItemTitle}
                    onChange={(e) => setQuickItemTitle(e.target.value)}
                    placeholder={
                      currentParent
                        ? `Add subtask under "${currentParent.title}"...`
                        : "Add item... (Press Enter to save)"
                    }
                    className="flex-1 bg-[#161619] border border-[#474556]/40 focus:border-[#C5C0FF] rounded-xl px-3.5 py-2.5 text-sm text-[#E3E1EC] placeholder-[#918EA2] focus:outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!quickItemTitle.trim()}
                    className="p-2.5 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 disabled:opacity-40 text-white font-semibold flex items-center justify-center transition-colors"
                    title="Add item"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              </form>

              {/* Items List */}
              <div className="space-y-3 pb-24">
                {scopedActiveItems.length === 0 && scopedCompletedItems.length === 0 ? (
                  <div className="text-center py-12 text-xs text-[#918EA2] italic">
                    {itemSearchQuery.trim()
                      ? `No items matching "${itemSearchQuery}"`
                      : currentParent
                      ? `No subtasks under "${currentParent.title}". Type above to add one!`
                      : "No items in this list yet. Type above to add your first item!"}
                  </div>
                ) : (
                  <>
                    {/* Active items with Drag & Drop */}
                    {scopedActiveItems.length > 0 && (
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragStart={() => document.body.classList.add("is-dragging")}
                        onDragEnd={handleItemDragEnd}
                        onDragCancel={() => document.body.classList.remove("is-dragging")}
                      >
                        <SortableContext
                          items={scopedActiveItems.map((i) => i.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          <div className="space-y-2">
                            {scopedActiveItems.map((item) => (
                              <SortableListItemRow
                                key={item.id}
                                item={item}
                                subtaskStats={subtaskStatsMap.get(item.id)}
                                breadcrumbPath={
                                  itemSearchQuery.trim() ? getItemBreadcrumbPath(item) : null
                                }
                                onNavigateToLocation={() => navigateToItem(item)}
                                parentTitle={
                                  item.parentId
                                    ? currentListItems.find((p) => p.id === item.parentId)?.title
                                    : null
                                }
                                isSelectionMode={isSelectionMode}
                                isSelected={selectedItemIds.has(item.id)}
                                onToggleSelect={() => toggleSelectItem(item.id)}
                                expandedInlineIds={expandedInlineIds}
                                onToggleInlineExpand={toggleInlineExpand}
                                onToggleSublistStyle={handleToggleSublistStyle}
                                isItemDirectlyLocked={isItemDirectlyLocked}
                                hasItemPin={(id) => Boolean(lockedListPins[id])}
                                onLockItemAction={handleLockItemAction}
                                onShareItem={handleShareItem}
                                renderInlineChildren={renderInlineChildren}
                                onToggleCompletion={(itemId) => toggleItemCompletion(userCode, itemId)}
                                onDrillDown={(it) => {
                                  if (isItemDirectlyLocked(it.id)) {
                                    handleLockItemAction(it, "UNLOCK");
                                    return;
                                  }
                                  setItemSearchQuery("");
                                  setItemBreadcrumbs((prev) => [...prev, it]);
                                }}
                                onShowDetails={setItemForDetails}
                                onEditItem={setItemToEdit}
                                onAddSubtasks={(parent) => {
                                  const subCount = subtaskStatsMap.get(parent.id)?.total || 0;
                                  if (subCount === 0) {
                                    setLeafItemForAddSubtasks(parent);
                                  } else {
                                    setParentForSubtasks(parent);
                                    setAddMultipleOpen(true);
                                  }
                                }}
                                onAdjustParent={setItemForAdjustParent}
                                onCopyItem={(it) => setBatchItemsToCopy([it])}
                                onDuplicateItem={(it) => duplicateItem(userCode, it.id)}
                                onOpenGoto={setItemForGoto}
                                onJumpGoto={handleJumpToGoto}
                                onDeleteItem={setItemToDelete}
                              />
                            ))}
                          </div>
                        </SortableContext>
                      </DndContext>
                    )}

                    {/* Completed Items Accordion */}
                    {scopedCompletedItems.length > 0 && (() => {
                      const isSearchingDetail = itemSearchQuery.trim().length > 0;
                      const isDetailCompletedExpanded = isSearchingDetail
                        ? searchCompletedExpanded
                        : completedSectionExpanded;
                      const completedIds = scopedCompletedItems.map((i) => i.id);
                      const allCompletedSelected =
                        completedIds.length > 0 &&
                        completedIds.every((id) => selectedItemIds.has(id));
                      return (
                        <div className="mt-6 pt-3 border-t border-[#1C1C20]">
                          <div
                            onClick={() => {
                              if (isSearchingDetail) {
                                setSearchCompletedExpanded((prev) => !prev);
                              } else {
                                toggleCompletedSection();
                              }
                            }}
                            className="w-full flex items-center justify-between py-2 text-xs font-semibold text-[#918EA2] hover:text-[#E3E1EC] uppercase tracking-wider cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              {isSelectionMode && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectAllItems(completedIds);
                                  }}
                                  className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                                    allCompletedSelected
                                      ? "bg-[#5A45FF] border-[#5A45FF] text-white"
                                      : "border-[#918EA2] bg-transparent hover:border-[#C5C0FF]"
                                  }`}
                                  title={
                                    allCompletedSelected
                                      ? "Unselect all completed"
                                      : "Select all completed"
                                  }
                                >
                                  {allCompletedSelected && (
                                    <Check className="w-3 h-3 stroke-[2.5]" />
                                  )}
                                </button>
                              )}
                              <CheckCircle2 className="w-4 h-4 text-[#68DBA9]" />
                              <span>Completed ({scopedCompletedItems.length})</span>
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-200 ${
                                isDetailCompletedExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </div>

                          {isDetailCompletedExpanded && (
                            <div className="space-y-2 mt-2">
                              {scopedCompletedItems.map((item) => (
                                <ListItemRow
                                  key={item.id}
                                  item={item}
                                  subtaskStats={subtaskStatsMap.get(item.id)}
                                  breadcrumbPath={
                                    itemSearchQuery.trim() ? getItemBreadcrumbPath(item) : null
                                  }
                                  onNavigateToLocation={() => navigateToItem(item)}
                                  parentTitle={
                                    item.parentId
                                      ? currentListItems.find((p) => p.id === item.parentId)?.title
                                      : null
                                  }
                                  isSelectionMode={isSelectionMode}
                                  isSelected={selectedItemIds.has(item.id)}
                                  onToggleSelect={() => toggleSelectItem(item.id)}
                                  expandedInlineIds={expandedInlineIds}
                                  onToggleInlineExpand={toggleInlineExpand}
                                  onToggleSublistStyle={handleToggleSublistStyle}
                                  isItemDirectlyLocked={isItemDirectlyLocked}
                                  hasItemPin={(id) => Boolean(lockedListPins[id])}
                                  onLockItemAction={handleLockItemAction}
                                  onShareItem={handleShareItem}
                                  renderInlineChildren={renderInlineChildren}
                                  onToggleCompletion={(itemId) => toggleItemCompletion(userCode, itemId)}
                                  onDrillDown={(it) => {
                                    if (isItemDirectlyLocked(it.id)) {
                                      handleLockItemAction(it, "UNLOCK");
                                      return;
                                    }
                                    setItemSearchQuery("");
                                    setItemBreadcrumbs((prev) => [...prev, it]);
                                  }}
                                  onShowDetails={setItemForDetails}
                                  onEditItem={setItemToEdit}
                                  onAddSubtasks={(parent) => {
                                    const subCount = subtaskStatsMap.get(parent.id)?.total || 0;
                                    if (subCount === 0) {
                                      setLeafItemForAddSubtasks(parent);
                                    } else {
                                      setParentForSubtasks(parent);
                                      setAddMultipleOpen(true);
                                    }
                                  }}
                                  onAdjustParent={setItemForAdjustParent}
                                  onCopyItem={(it) => setBatchItemsToCopy([it])}
                                  onDuplicateItem={(it) => duplicateItem(userCode, it.id)}
                                  onOpenGoto={setItemForGoto}
                                  onJumpGoto={handleJumpToGoto}
                                  onDeleteItem={setItemToDelete}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>

              {/* Selection Bar for Items */}
              {isSelectionMode && selectedItemIds.size > 0 && (
                <SelectionActionBar
                  selectedCount={selectedItemIds.size}
                  onClear={clearSelection}
                  onComplete={() =>
                    batchCompleteItems(userCode, Array.from(selectedItemIds))
                  }
                  onAdjustParent={() => {
                    const selItems = items.filter((i) => selectedItemIds.has(i.id));
                    setBatchItemsToAdjust(selItems);
                  }}
                  onCopy={() => {
                    const selItems = items.filter((i) => selectedItemIds.has(i.id));
                    setBatchItemsToCopy(selItems);
                  }}
                  onDelete={() =>
                    batchDeleteItems(userCode, Array.from(selectedItemIds))
                  }
                />
              )}
                </>
              )}
            </div>
          )}

          {/* Create / Edit List Dialog */}
          <CreateEditListDialog
            open={createListOpen || !!listToEdit}
            onOpenChange={(open) => {
              if (!open) {
                setCreateListOpen(false);
                setListToEdit(null);
              }
            }}
            listToEdit={listToEdit}
            onSave={async (name, icon, initialItems, images) => {
              if (listToEdit) {
                await updateList(userCode, listToEdit.id, name, icon, images);
              } else {
                const created = await createList(userCode, name, icon, images);
                if (created && initialItems && initialItems.length > 0) {
                  await createMultipleItems(userCode, created.id, initialItems, null);
                }
              }
            }}
          />

          {/* Add Multiple Items / Subtasks Dialog */}
          <AddMultipleItemsDialog
            open={addMultipleOpen}
            onOpenChange={setAddMultipleOpen}
            parentId={parentForSubtasks?.id || null}
            parentTitle={parentForSubtasks?.title || null}
            onAdd={async (titles, pId) => {
              if (selectedListId) {
                await createMultipleItems(userCode, selectedListId, titles, pId);
              }
            }}
          />

          {/* Edit Item Dialog */}
          <EditItemDialog
            open={!!itemToEdit}
            onOpenChange={(open) => !open && setItemToEdit(null)}
            item={itemToEdit}
            hasSubtasks={itemToEdit ? items.some((i) => i.parentId === itemToEdit.id) : false}
            onSave={async (patch) => {
              if (itemToEdit) {
                const editedId = itemToEdit.id;
                await updateItem(userCode, editedId, patch);
                if (patch.sublistStyle === "INLINE") {
                  setExpandedInlineIds((prev) => {
                    const next = new Set(prev);
                    next.add(editedId);
                    return next;
                  });
                }
              }
            }}
          />

          {/* Item Details Right Sidebar Panel */}
          <ListItemDetailsPanel
            isOpen={!!itemForDetails}
            onClose={() => setItemForDetails(null)}
            item={
              itemForDetails
                ? items.find((i) => i.id === itemForDetails.id) || itemForDetails
                : null
            }
            listName={
              itemForDetails
                ? lists.find((l) => l.id === itemForDetails.listId)?.name || currentList?.name
                : currentList?.name
            }
            parentTitle={
              itemForDetails?.parentId
                ? items.find((p) => p.id === itemForDetails.parentId)?.title
                : null
            }
            subtaskStats={
              itemForDetails ? subtaskStatsMap.get(itemForDetails.id) : undefined
            }
            onEdit={(it) => setItemToEdit(it)}
            onAdjustParent={(it) => setItemForAdjustParent(it)}
            onCopyItem={(it) => setBatchItemsToCopy([it])}
            onDelete={(it) => setItemToDelete(it)}
          />

          {/* List Details Right Sidebar Panel */}
          <ListDetailsPanel
            isOpen={!!listForDetails}
            onClose={() => setListForDetails(null)}
            list={
              listForDetails
                ? lists.find((l) => l.id === listForDetails.id) || listForDetails
                : null
            }
            stats={listForDetails ? listStatsMap.get(listForDetails.id) : undefined}
            onOpenList={(l) => {
              setSearchQuery("");
              setSelectedListId(l.id);
              setListForDetails(null);
            }}
            onEdit={(l) => setListToEdit(l)}
            onAdjustParent={(l) => setListToAdjustParent(l)}
            onDelete={(l) => {
              if (!isListLocked(l.id)) {
                setListToDelete(l);
              }
            }}
          />

          {/* Adjust Parent List Dialog (Single or Batch Lists) */}
          <AdjustParentListDialog
            open={!!listToAdjustParent || !!batchListsToAdjust}
            onOpenChange={(open) => {
              if (!open) {
                setListToAdjustParent(null);
                setBatchListsToAdjust(null);
              }
            }}
            selectedLists={
              batchListsToAdjust && batchListsToAdjust.length > 0
                ? batchListsToAdjust
                : listToAdjustParent
                ? [listToAdjustParent]
                : []
            }
            allLists={lists}
            onConfirmMove={async (targetListId) => {
              if (batchListsToAdjust && batchListsToAdjust.length > 0) {
                await moveListsIntoList(
                  userCode,
                  batchListsToAdjust.map((l) => l.id),
                  targetListId
                );
              } else if (listToAdjustParent) {
                await moveListIntoList(userCode, listToAdjustParent.id, targetListId);
              }
              setListToAdjustParent(null);
              setBatchListsToAdjust(null);
            }}
          />

          {/* Copy Selected Lists Into Target List Dialog */}
          <AdjustParentListDialog
            open={!!batchListsToCopy}
            onOpenChange={(open) => {
              if (!open) setBatchListsToCopy(null);
            }}
            selectedLists={batchListsToCopy || []}
            allLists={lists}
            mode="copy"
            onConfirmMove={async (targetListId) => {
              if (batchListsToCopy && batchListsToCopy.length > 0) {
                await copyListsIntoList(
                  userCode,
                  batchListsToCopy.map((l) => l.id),
                  targetListId
                );
              }
              setBatchListsToCopy(null);
            }}
          />

          {/* Add Subtasks To Leaf Item Dialog (promotes leaf item to parent item with icon + subtasks) */}
          <AddSubtasksToLeafDialog
            open={!!leafItemForAddSubtasks}
            onOpenChange={(open) => !open && setLeafItemForAddSubtasks(null)}
            leafItem={leafItemForAddSubtasks}
            onConfirm={async (updatedTitle, updatedIconName, subtasks, sublistStyle) => {
              if (leafItemForAddSubtasks) {
                const targetId = leafItemForAddSubtasks.id;
                await convertLeafToParentWithSubtasks(
                  userCode,
                  targetId,
                  updatedTitle,
                  updatedIconName,
                  subtasks,
                  sublistStyle
                );
                if (sublistStyle === "INLINE") {
                  setExpandedInlineIds((prev) => {
                    const next = new Set(prev);
                    next.add(targetId);
                    return next;
                  });
                }
                setLeafItemForAddSubtasks(null);
              }
            }}
          />

          {/* Adjust Item Parent Dialog (Single or Batch Items, In-list or Cross-list) */}
          <AdjustItemParentDialog
            open={!!itemForAdjustParent || !!batchItemsToAdjust}
            onOpenChange={(open) => {
              if (!open) {
                setItemForAdjustParent(null);
                setBatchItemsToAdjust(null);
              }
            }}
            item={itemForAdjustParent}
            itemsToMove={batchItemsToAdjust || undefined}
            allLists={lists}
            allItems={items}
            currentListId={
              selectedListId ||
              batchItemsToAdjust?.[0]?.listId ||
              itemForAdjustParent?.listId ||
              ""
            }
            onConfirmMove={async (targetListId, newParentId, moveSubtasks) => {
              const targetItems =
                batchItemsToAdjust && batchItemsToAdjust.length > 0
                  ? batchItemsToAdjust
                  : itemForAdjustParent
                  ? [itemForAdjustParent]
                  : [];
              if (targetItems.length > 0) {
                await moveItemsToParent(
                  userCode,
                  targetItems.map((i) => i.id),
                  targetListId,
                  newParentId,
                  moveSubtasks
                );
              }
              setItemForAdjustParent(null);
              setBatchItemsToAdjust(null);
              if (isSelectionMode) clearSelection();
            }}
            onConvertToStandalone={async (itemId) => {
              await convertItemToStandaloneList(userCode, itemId);
              setItemForAdjustParent(null);
            }}
          />

          {/* Copy Selected Items To Target List / Parent Dialog */}
          <AdjustItemParentDialog
            open={!!batchItemsToCopy}
            onOpenChange={(open) => {
              if (!open) setBatchItemsToCopy(null);
            }}
            item={null}
            itemsToMove={batchItemsToCopy || undefined}
            allLists={lists}
            allItems={items}
            currentListId={selectedListId || batchItemsToCopy?.[0]?.listId || ""}
            mode="copy"
            onConfirmMove={async (targetListId, newParentId, copySubtasks) => {
              if (batchItemsToCopy && batchItemsToCopy.length > 0) {
                await copyItemsToParent(
                  userCode,
                  batchItemsToCopy.map((i) => i.id),
                  targetListId,
                  newParentId,
                  copySubtasks
                );
              }
              setBatchItemsToCopy(null);
              if (isSelectionMode) clearSelection();
            }}
          />

          {/* Delete List Confirmation Dialog */}
          <Dialog.Root
            open={!!listToDelete}
            onOpenChange={(open) => !open && setListToDelete(null)}
          >
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm animate-in fade-in" />
              <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-sm bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl focus:outline-none">
                <div className="flex items-center gap-3 mb-3">
                  <div className="p-2.5 rounded-xl bg-[#93000A]/20 border border-[#93000A]/40 text-[#FFB4AB]">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div>
                    <Dialog.Title className="text-base font-bold text-white">
                      Delete List
                    </Dialog.Title>
                    <span className="text-xs text-[#918EA2] line-clamp-1">
                      {listToDelete?.name}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-[#C8C4D9] mb-4">
                  Are you sure you want to permanently delete &ldquo;{listToDelete?.name}&rdquo;
                  {(listToDelete && (listStatsMap.get(listToDelete.id)?.total ?? 0) > 0)
                    ? ` and all ${listStatsMap.get(listToDelete.id)?.total} items inside it`
                    : ""}? This cannot be undone.
                </p>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!listToDelete) return;
                      const targetId = listToDelete.id;
                      setListToDelete(null);
                      if (listForDetails?.id === targetId) setListForDetails(null);
                      await deleteList(userCode, targetId);
                    }}
                    className="w-full py-2.5 text-xs font-semibold rounded-xl bg-[#EF4444] hover:bg-[#EF4444]/90 text-white cursor-pointer transition-colors"
                  >
                    Delete List
                  </button>
                  <button
                    type="button"
                    onClick={() => setListToDelete(null)}
                    className="w-full py-2 text-xs text-[#918EA2] hover:text-white cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          {/* Goto Locations Picker Dialog */}
          <GotoManagerDialog
            open={!!itemForGoto}
            onOpenChange={(open) => !open && setItemForGoto(null)}
            item={itemForGoto ? items.find((i) => i.id === itemForGoto.id) || itemForGoto : null}
            allLists={lists}
            allItems={items}
            isListLocked={isListLocked}
            isItemOrAncestorLocked={isItemOrAncestorLocked}
            onCreateRootList={(name) => createList(userCode, name, "list")}
            onCreateItemInScope={(listId, parentId, title) =>
              createItem(userCode, listId, title, parentId)
            }
            onSave={async (gotos) => {
              if (itemForGoto) {
                await updateItemGotos(userCode, itemForGoto.id, gotos);
              }
            }}
          />

          {/* Delete Item Dialog */}
          <DeleteItemDialog
            open={!!itemToDelete}
            onOpenChange={(open) => !open && setItemToDelete(null)}
            item={itemToDelete}
            hasChildren={itemToDelete ? (subtaskStatsMap.get(itemToDelete.id)?.total ?? 0) > 0 : false}
            onConfirm={async (cascade) => {
              if (itemToDelete) {
                await deleteItem(userCode, itemToDelete.id, cascade);
              }
            }}
          />

          {/* PIN Lock / Unlock Dialog (root lists & nested parent folders) */}
          <PinDialog
            open={pinDialogOpen}
            onOpenChange={(open) => {
              setPinDialogOpen(open);
              if (!open) setPinTarget(null);
            }}
            mode={pinDialogMode}
            listName={pinTarget?.title || "List"}
            onConfirm={async (pin) => {
              if (!pinTarget) return false;
              if (pinDialogMode === "SET_PIN") {
                await setListPin(userCode, pinTarget.id, pin);
                return true;
              } else if (pinDialogMode === "UNLOCK_TEMPORARY") {
                const actualPin = lockedListPins[pinTarget.id];
                if (actualPin && actualPin === pin) {
                  unlockListTemporarily(pinTarget.id);
                  if (pendingBreadcrumbsRef.current !== null) {
                    const pending = pendingBreadcrumbsRef.current;
                    pendingBreadcrumbsRef.current = null;
                    if (pinTarget.openListOnUnlock) {
                      pendingBreadcrumbsRef.current = pending;
                      setSearchQuery("");
                      setSelectedListId(pinTarget.listId);
                    } else {
                      setItemBreadcrumbs(pending);
                    }
                  } else if (pinTarget.openListOnUnlock) {
                    setSearchQuery("");
                    setSelectedListId(pinTarget.listId);
                  } else if (pinTarget.expandInlineOnUnlock) {
                    setExpandedInlineIds((prev) => {
                      const next = new Set(prev);
                      next.add(pinTarget.id);
                      return next;
                    });
                  } else if (pinTarget.drillIntoOnUnlock) {
                    const drillTarget = pinTarget.drillIntoOnUnlock;
                    setItemBreadcrumbs((prev) => [...prev, drillTarget]);
                  }
                  return true;
                }
                return false;
              } else if (pinDialogMode === "REMOVE_PIN") {
                const actualPin = lockedListPins[pinTarget.id];
                if (actualPin && actualPin === pin) {
                  await removeListPin(userCode, pinTarget.id);
                  return true;
                }
                return false;
              }
              return false;
            }}
          />

          {/* Share List / Parent Folder Dialog */}
          <ShareListDialog
            open={!!shareTarget}
            onOpenChange={(open) => !open && setShareTarget(null)}
            target={shareTarget}
            existingShare={shareTarget ? sharedLinks[shareTarget.targetId] || null : null}
            onEnsureShare={(t) =>
              createOrGetShareLink(userCode, t.targetType, t.targetId, t.listId)
            }
            onRevokeShare={(targetId) => revokeShareLink(userCode, targetId)}
          />
        </div>
  );
}
