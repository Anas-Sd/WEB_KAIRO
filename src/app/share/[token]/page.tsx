"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  Eye,
  FolderTree,
  Image as ImageIcon,
  Layers,
  ListTree,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { renderListIcon } from "@/components/ListIconPicker";
import { CopyButton } from "@/components/CopyButton";
import type { SharedItemDTO, SharedViewResponse } from "@/lib/shareServer";

export default function SharedListPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === "string" ? params.token : "";

  const [view, setView] = useState<SharedViewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [breadcrumbs, setBreadcrumbs] = useState<SharedItemDTO[]>([]);
  const [expandedInlineIds, setExpandedInlineIds] = useState<Set<string>>(new Set());
  const [expandedInlineCompletedIds, setExpandedInlineCompletedIds] = useState<Set<string>>(
    new Set()
  );
  const [completedExpanded, setCompletedExpanded] = useState(false);

  // PIN unlock state (works for both root gate AND nested locked subfolders)
  const [pinModalTarget, setPinModalTarget] = useState<{
    lockTargetId: string;
    label: string;
    isAncestorLock?: boolean;
    afterUnlockItem?: SharedItemDTO;
  } | null>(null);
  const [gatePin, setGatePin] = useState("");
  const [modalPin, setModalPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSubmitting, setPinSubmitting] = useState(false);

  // Read-only details modal
  const [detailsItem, setDetailsItem] = useState<SharedItemDTO | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const fetchSharedView = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(token)}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as SharedViewResponse;
      setView(data);
    } catch {
      setView({ status: "NOT_FOUND", error: "Failed to load shared list" });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchSharedView();
  }, [fetchSharedView]);

  const submitPin = async (
    lockTargetId: string,
    pin: string,
    afterUnlockItem?: SharedItemDTO
  ) => {
    if (!token || !pin.trim()) return;
    setPinSubmitting(true);
    setPinError(null);
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(token)}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lockTargetId, pin: pin.trim() }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setPinError(payload?.error || "Incorrect PIN. Please try again.");
        return;
      }
      const nextView = payload as SharedViewResponse;
      setView(nextView);
      setGatePin("");
      setModalPin("");
      setPinModalTarget(null);

      if (afterUnlockItem && nextView.status === "OK") {
        if ((afterUnlockItem.sublistStyle || "PAGE") === "INLINE") {
          setExpandedInlineIds((prev) => {
            const next = new Set(prev);
            next.add(afterUnlockItem.id);
            return next;
          });
        } else {
          const fresh = nextView.items.find((i) => i.id === afterUnlockItem.id);
          if (fresh) {
            setBreadcrumbs((prev) => [...prev, fresh]);
          }
        }
      }
    } catch {
      setPinError("Failed to verify PIN.");
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleLockSessionAgain = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/share/${encodeURIComponent(token)}/unlock`, {
        method: "DELETE",
      });
      const data = (await res.json()) as SharedViewResponse;
      setView(data);
      setBreadcrumbs([]);
      setExpandedInlineIds(new Set());
      setExpandedInlineCompletedIds(new Set());
      setDetailsItem(null);
    } finally {
      setLoading(false);
    }
  };

  const items = view?.status === "OK" ? view.items : [];
  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const currentParent = breadcrumbs[breadcrumbs.length - 1] || null;

  // Keep breadcrumbs synced if refreshed
  useEffect(() => {
    if (breadcrumbs.length > 0 && items.length > 0) {
      const next: SharedItemDTO[] = [];
      for (const c of breadcrumbs) {
        const fresh = itemMap.get(c.id);
        if (fresh && !fresh.isLocked) next.push(fresh);
        else break;
      }
      if (
        next.length !== breadcrumbs.length ||
        next.some((n, idx) => n !== breadcrumbs[idx])
      ) {
        setBreadcrumbs(next);
      }
    }
  }, [items, itemMap, breadcrumbs]);

  const statsMap = useMemo(() => {
    const childrenByParent = new Map<string, SharedItemDTO[]>();
    for (const it of items) {
      if (it.parentId) {
        const arr = childrenByParent.get(it.parentId) || [];
        arr.push(it);
        childrenByParent.set(it.parentId, arr);
      }
    }

    const map = new Map<string, { total: number; completed: number; directTotal: number }>();
    for (const parent of items) {
      if (parent.isLocked) continue;
      const direct = childrenByParent.get(parent.id) || [];
      if (direct.length === 0) continue;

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
        if (!curr.isLocked) {
          for (const sc of childrenByParent.get(curr.id) || []) {
            if (!visited.has(sc.id)) queue.push(sc);
          }
        }
      }
      map.set(parent.id, { total, completed, directTotal: direct.length });
    }
    return map;
  }, [items]);

  const hasUnlockedAnyItemPin = useMemo(
    () => (view?.status === "OK" ? view.root.hasPin || items.some((i) => !i.isLocked && i.hasSubtasks) : false),
    [view, items]
  );

  const { activeItems, completedItems } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let base: SharedItemDTO[];
    if (q) {
      base = items.filter(
        (i) =>
          i.title.toLowerCase().includes(q) ||
          (!i.isLocked && i.notes && i.notes.toLowerCase().includes(q))
      );
    } else if (currentParent == null) {
      base = items.filter((i) => i.parentId == null);
    } else {
      base = items.filter((i) => i.parentId === currentParent.id);
    }

    return {
      activeItems: base.filter((i) => !i.isCompleted).sort((a, b) => a.position - b.position),
      completedItems: base
        .filter((i) => i.isCompleted)
        .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0)),
    };
  }, [items, searchQuery, currentParent]);

  const getPathForSearchItem = useCallback(
    (item: SharedItemDTO): string[] => {
      if (view?.status !== "OK") return [];
      const chain: string[] = [];
      let curr = item.parentId;
      const visited = new Set<string>();
      while (curr && !visited.has(curr)) {
        visited.add(curr);
        const parent = itemMap.get(curr);
        if (parent) {
          chain.unshift(parent.title);
          curr = parent.parentId;
        } else {
          break;
        }
      }
      return [view.root.title, ...chain];
    },
    [view, itemMap]
  );

  const navigateToSearchItem = (item: SharedItemDTO) => {
    if (item.isLocked) {
      setPinError(null);
      setModalPin("");
      setPinModalTarget({
        lockTargetId: item.id,
        label: item.title,
        afterUnlockItem: item,
      });
      return;
    }

    const chain: SharedItemDTO[] = [];
    let curr = item.parentId;
    const visited = new Set<string>();
    while (curr && !visited.has(curr)) {
      visited.add(curr);
      const p = itemMap.get(curr);
      if (p) {
        chain.unshift(p);
        curr = p.parentId;
      } else {
        break;
      }
    }
    if (item.hasSubtasks) {
      chain.push(item);
    }
    setBreadcrumbs(chain);
    setSearchQuery("");
  };

  const handleOpenOrExpandParent = (item: SharedItemDTO) => {
    if (item.isLocked) {
      setPinError(null);
      setModalPin("");
      setPinModalTarget({
        lockTargetId: item.id,
        label: item.title,
        afterUnlockItem: item,
      });
      return;
    }
    if ((item.sublistStyle || "PAGE") === "INLINE" && !searchQuery.trim()) {
      setExpandedInlineIds((prev) => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
    } else {
      navigateToSearchItem(item);
    }
  };

  const renderSharedItemNode = (item: SharedItemDTO, inInlineBranch = false): React.ReactNode => {
    const isParentFolder = item.hasSubtasks;
    const stats = statsMap.get(item.id);
    const isInlineStyle = (item.sublistStyle || "PAGE") === "INLINE";
    const isExpanded = expandedInlineIds.has(item.id);
    const isSearching = searchQuery.trim().length > 0;
    const searchPath = isSearching ? getPathForSearchItem(item) : null;

    if (isParentFolder) {
      const totalSub = stats?.total || 0;
      const compSub = stats?.completed || 0;
      const pct = totalSub > 0 ? Math.round((compSub * 100) / totalSub) : 0;

      const directChildren =
        !item.isLocked && isInlineStyle && isExpanded && !isSearching
          ? items.filter((c) => c.parentId === item.id)
          : [];
      const inlineActive = directChildren
        .filter((c) => !c.isCompleted)
        .sort((a, b) => a.position - b.position);
      const inlineCompleted = directChildren
        .filter((c) => c.isCompleted)
        .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
      const inlineCompOpen = expandedInlineCompletedIds.has(item.id);

      return (
        <div
          key={item.id}
          onClick={() => handleOpenOrExpandParent(item)}
          className={`group relative p-3.5 rounded-2xl transition-all duration-150 select-none cursor-pointer ${
            item.isLocked
              ? "bg-[#161619] border border-[#5A45FF]/35 hover:border-[#C5C0FF]/60"
              : "bg-[#161619] hover:bg-[#1A1A1E] border border-[#1C1C20] hover:border-[#474556]/50"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div
                className={`w-5 h-5 rounded-[7px] flex items-center justify-center border shrink-0 ${
                  item.isCompleted
                    ? "bg-[#5A45FF] border-[#5A45FF] text-white"
                    : "border-white/30 bg-transparent"
                }`}
              >
                {item.isCompleted && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
              </div>

              <div className="relative w-10 h-10 rounded-xl bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
                {renderListIcon(item.iconName || "list", "w-5 h-5")}
                {item.isLocked && (
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#5A45FF] flex items-center justify-center text-white shadow">
                    <Lock className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3
                    className={`text-sm font-bold truncate ${
                      item.isCompleted ? "line-through text-[#918EA2]/60" : "text-[#E3E1EC]"
                    }`}
                  >
                    {item.title}
                  </h3>
                  {item.isLocked && <Lock className="w-3 h-3 text-[#C5C0FF] shrink-0" />}
                </div>
                <p className="text-xs text-[#918EA2] mt-0.5 flex items-center gap-1.5 flex-wrap">
                  {item.isLocked ? (
                    <span className="text-[#C5C0FF] font-medium">Locked · Tap to enter PIN</span>
                  ) : (
                    <>
                      <span>
                        {compSub}/{totalSub} completed · {pct}%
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

                {searchPath && searchPath.length > 0 && (
                  <div className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-[#C5C0FF] bg-[#C5C0FF]/10 border border-[#C5C0FF]/20 px-2 py-0.5 rounded-md w-fit">
                    <FolderTree className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-[240px]">{searchPath.join("  ›  ")}</span>
                  </div>
                )}
              </div>
            </div>

            <div
              className="flex items-center gap-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {!item.isLocked && (
                <button
                  type="button"
                  onClick={() => setDetailsItem(item)}
                  className="p-1.5 rounded-lg text-[#918EA2] hover:text-white hover:bg-[#252529] transition-colors"
                  title="View details"
                >
                  <Eye className="w-4 h-4" />
                </button>
              )}
              <CopyButton text={item.title} label="Copy title" />
              {item.isLocked ? (
                <button
                  type="button"
                  onClick={() => handleOpenOrExpandParent(item)}
                  className="px-2.5 py-1 rounded-lg bg-[#5A45FF]/20 hover:bg-[#5A45FF]/35 text-[#C5C0FF] text-[11px] font-semibold flex items-center gap-1"
                >
                  <Lock className="w-3 h-3" />
                  <span>Unlock</span>
                </button>
              ) : isInlineStyle && !isSearching ? (
                <button
                  type="button"
                  onClick={() => handleOpenOrExpandParent(item)}
                  className={`p-1.5 rounded-lg transition-colors ${
                    isExpanded
                      ? "text-[#C5C0FF] bg-[#5A45FF]/15"
                      : "text-[#918EA2] hover:text-white hover:bg-[#252529]"
                  }`}
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isExpanded ? "rotate-180" : ""
                    }`}
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigateToSearchItem(item)}
                  className="p-1.5 rounded-lg text-[#918EA2] hover:text-white hover:bg-[#252529]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {!item.isLocked && isInlineStyle && isExpanded && !isSearching && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-3 pt-3 border-t border-[#252529]/80 pl-3 sm:pl-4 border-l-2 border-l-[#5A45FF]/40 space-y-2 cursor-default"
            >
              {inlineActive.map((child) => renderSharedItemNode(child, true))}
              {inlineCompleted.length > 0 && (
                <div className="pt-1.5 border-t border-[#1C1C20]/80">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedInlineCompletedIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(item.id)) next.delete(item.id);
                        else next.add(item.id);
                        return next;
                      })
                    }
                    className="w-full flex items-center justify-between py-1 text-[11px] font-semibold text-[#918EA2] hover:text-[#E3E1EC] uppercase tracking-wider"
                  >
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#68DBA9]" />
                      <span>Completed ({inlineCompleted.length})</span>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        inlineCompOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {inlineCompOpen && (
                    <div className="space-y-2 mt-1.5">
                      {inlineCompleted.map((child) => renderSharedItemNode(child, true))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      );
    }

    // Leaf item (read-only)
    return (
      <div
        key={item.id}
        onClick={() => setDetailsItem(item)}
        className={`group relative flex items-center justify-between p-3 rounded-2xl bg-[#161619] hover:bg-[#1A1A1E] border border-[#1C1C20] hover:border-[#474556]/50 transition-all cursor-pointer ${
          inInlineBranch ? "" : ""
        }`}
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div
            className={`w-5 h-5 rounded-[7px] flex items-center justify-center border shrink-0 ${
              item.isCompleted
                ? "bg-[#5A45FF] border-[#5A45FF] text-white"
                : "border-white/30 bg-transparent"
            }`}
          >
            {item.isCompleted && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
          </div>

          <div className="flex-1 min-w-0">
            <p
              className={`text-sm font-medium truncate ${
                item.isCompleted ? "line-through text-[#918EA2]/60" : "text-[#E3E1EC]"
              }`}
            >
              {item.title}
            </p>
            {(item.notes || item.targetDate || item.images.length > 0) && (
              <div className="flex items-center gap-2.5 mt-1 text-[11px] text-[#918EA2] flex-wrap">
                {item.targetDate && (
                  <span className="inline-flex items-center gap-1 text-[#C5C0FF]">
                    <Calendar className="w-3 h-3" />
                    {item.targetDate}
                  </span>
                )}
                {item.notes && <span className="truncate max-w-[240px]">{item.notes}</span>}
                {item.images.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-[#68DBA9]">
                    <ImageIcon className="w-3 h-3" />
                    {item.images.length}
                  </span>
                )}
              </div>
            )}
            {searchPath && searchPath.length > 0 && (
              <div className="flex items-center gap-1.5 mt-1 text-[11px] font-medium text-[#C5C0FF] bg-[#C5C0FF]/10 border border-[#C5C0FF]/20 px-2 py-0.5 rounded-md w-fit">
                <FolderTree className="w-3 h-3 shrink-0" />
                <span className="truncate max-w-[240px]">{searchPath.join("  ›  ")}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
          <CopyButton text={item.title} label="Copy item title" />
          <button
            type="button"
            onClick={() => setDetailsItem(item)}
            className="p-1.5 rounded-lg text-[#918EA2] hover:text-white hover:bg-[#252529]"
            title="View details"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  if (loading && !view) {
    return (
      <div className="min-h-screen bg-[#09090B] flex flex-col items-center justify-center text-[#918EA2] gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#5A45FF] border-t-transparent animate-spin" />
        <p className="text-xs">Loading shared list securely...</p>
      </div>
    );
  }

  if (!view || view.status === "NOT_FOUND") {
    return (
      <div className="min-h-screen bg-[#09090B] flex flex-col items-center justify-center px-6 text-center text-[#E3E1EC]">
        <div className="w-16 h-16 rounded-2xl bg-[#161619] border border-[#1C1C20] flex items-center justify-center text-[#FFB4AB] mb-4">
          <Lock className="w-8 h-8" />
        </div>
        <h1 className="text-lg font-bold text-white mb-1.5">Shared Link Unavailable</h1>
        <p className="text-xs text-[#918EA2] max-w-sm leading-relaxed">
          {view?.status === "NOT_FOUND"
            ? view.error
            : "This share link does not exist, has been revoked, or the folder was removed."}
        </p>
      </div>
    );
  }

  if (view.status === "LOCKED") {
    return (
      <div className="min-h-screen bg-[#09090B] flex flex-col items-center justify-center px-6 text-[#E3E1EC]">
        <div className="w-full max-w-sm bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] mx-auto mb-4">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-base font-bold text-white">
            {view.isAncestorLock ? "Protected Shared Folder" : `"${view.lockLabel}" is Locked`}
          </h1>
          <p className="text-xs text-[#918EA2] mt-1.5 leading-relaxed">
            {view.isAncestorLock
              ? "This shared folder sits inside a PIN-protected parent list. Enter the PIN to unlock access."
              : "This shared folder is protected with a PIN. Enter the correct PIN to view its contents."}
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPin(view.lockTargetId, gatePin);
            }}
            className="mt-5 space-y-3"
          >
            <input
              type="password"
              inputMode="numeric"
              value={gatePin}
              onChange={(e) => {
                setGatePin(e.target.value);
                setPinError(null);
              }}
              placeholder="Enter PIN..."
              autoFocus
              className="w-full bg-[#161619] border border-[#474556]/50 focus:border-[#C5C0FF] rounded-xl px-4 py-2.5 text-center text-sm tracking-widest text-white focus:outline-none"
            />
            {pinError && <p className="text-xs text-[#FFB4AB]">{pinError}</p>}
            <button
              type="submit"
              disabled={pinSubmitting || gatePin.trim().length < 4}
              className="w-full py-2.5 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 disabled:opacity-40 text-white text-xs font-bold transition-colors"
            >
              {pinSubmitting ? "Verifying..." : "Unlock Shared View"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Unlocked OK View
  const currentStats = currentParent
    ? statsMap.get(currentParent.id) || { total: 0, completed: 0 }
    : view.stats;
  const headerPercent =
    currentStats.total > 0 ? Math.round((currentStats.completed * 100) / currentStats.total) : 0;
  const headerTitle = currentParent?.title || view.root.title;
  const headerIcon = currentParent?.iconName || view.root.iconName;

  return (
    <div className="min-h-screen bg-[#09090B] text-[#E3E1EC]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-20">
        {/* Sticky Header */}
        <div className="sticky top-0 z-30 bg-[#09090B]/95 backdrop-blur-md border-b border-[#1C1C20] py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {breadcrumbs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBreadcrumbs((prev) => prev.slice(0, -1))}
                  className="p-1.5 rounded-xl text-[#918EA2] hover:text-white hover:bg-[#161619] transition-colors shrink-0"
                  title="Back one folder"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              )}

              <div className="w-9 h-9 rounded-xl bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
                {renderListIcon(headerIcon || "list", "w-4 h-4")}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <h1 className="text-base font-bold text-white truncate">{headerTitle}</h1>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#68DBA9]/10 border border-[#68DBA9]/30 text-[10px] font-semibold text-[#68DBA9] shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    Read-only
                  </span>
                </div>
                <p className="text-[11px] text-[#918EA2]">
                  {currentStats.completed}/{currentStats.total} completed · {headerPercent}%
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {hasUnlockedAnyItemPin && (
                <button
                  type="button"
                  onClick={handleLockSessionAgain}
                  className="px-2.5 py-1.5 rounded-xl bg-[#161619] hover:bg-[#1C1C20] border border-[#474556]/40 text-[11px] font-semibold text-[#FFB77D] flex items-center gap-1 transition-colors"
                  title="Re-lock PIN-protected folders"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Lock Again</span>
                </button>
              )}
              <button
                type="button"
                onClick={fetchSharedView}
                className="p-2 rounded-xl bg-[#161619] border border-[#1C1C20] text-[#918EA2] hover:text-white transition-colors"
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          {/* Search bar scoped strictly to shared unlocked items */}
          <div className="relative mt-3">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#918EA2] pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search inside "${headerTitle}"...`}
              className="w-full bg-[#111114] border border-[#1C1C20] focus:border-[#C5C0FF] rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-[#E3E1EC] placeholder-[#918EA2] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#918EA2] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Breadcrumb navigation strictly bounded to shared root */}
          <div className="flex items-center gap-1.5 pt-2.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setBreadcrumbs([])}
              className={`px-2.5 py-1 rounded-lg text-xs transition-colors shrink-0 ${
                breadcrumbs.length === 0
                  ? "bg-[#C5C0FF]/15 text-[#C5C0FF] font-bold"
                  : "text-[#918EA2] hover:text-white hover:bg-[#161619]"
              }`}
            >
              {view.root.title}
            </button>
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={crumb.id}>
                <ChevronRight className="w-3.5 h-3.5 text-[#474556] shrink-0" />
                <button
                  type="button"
                  onClick={() => setBreadcrumbs(breadcrumbs.slice(0, idx + 1))}
                  className={`px-2.5 py-1 rounded-lg text-xs truncate max-w-[160px] shrink-0 ${
                    idx === breadcrumbs.length - 1
                      ? "bg-[#C5C0FF]/15 text-[#C5C0FF] font-bold"
                      : "text-[#918EA2] hover:text-white hover:bg-[#161619]"
                  }`}
                >
                  {crumb.title}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Root Notes / Images banner when at shared root */}
        {breadcrumbs.length === 0 &&
          !searchQuery.trim() &&
          (view.root.notes || view.root.images.length > 0) && (
            <div className="mt-4 p-3.5 rounded-2xl bg-[#111114] border border-[#1C1C20] space-y-2.5">
              {view.root.notes && (
                <p className="text-xs text-[#C8C4D9] whitespace-pre-wrap leading-relaxed">
                  {view.root.notes}
                </p>
              )}
              {view.root.images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {view.root.images.map((src, i) => (
                    <img
                      key={i}
                      src={src}
                      alt={`Attachment ${i + 1}`}
                      onClick={() => setLightboxImage(src)}
                      className="w-20 h-20 object-cover rounded-xl border border-[#252529] cursor-pointer hover:opacity-90"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

        {/* Items list */}
        <div className="mt-4 space-y-2.5">
          {activeItems.length === 0 && completedItems.length === 0 ? (
            <div className="text-center py-14 text-xs text-[#918EA2] italic">
              {searchQuery.trim()
                ? `No items matching "${searchQuery}"`
                : "No items in this folder yet."}
            </div>
          ) : (
            <>
              {activeItems.map((it) => renderSharedItemNode(it))}

              {completedItems.length > 0 && (
                <div className="mt-6 pt-3 border-t border-[#1C1C20]">
                  <button
                    type="button"
                    onClick={() => setCompletedExpanded((prev) => !prev)}
                    className="w-full flex items-center justify-between py-2 text-xs font-semibold text-[#918EA2] hover:text-[#E3E1EC] uppercase tracking-wider"
                  >
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#68DBA9]" />
                      <span>Completed ({completedItems.length})</span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        completedExpanded || searchQuery.trim().length > 0 ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {(completedExpanded || searchQuery.trim().length > 0) && (
                    <div className="space-y-2 mt-2">
                      {completedItems.map((it) => renderSharedItemNode(it))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Nested Folder PIN Unlock Modal */}
      <Dialog.Root
        open={!!pinModalTarget}
        onOpenChange={(open) => {
          if (!open) {
            setPinModalTarget(null);
            setModalPin("");
            setPinError(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-sm bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl focus:outline-none">
            <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20]">
              <Dialog.Title className="text-sm font-bold text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#C5C0FF]" />
                <span>Unlock &quot;{pinModalTarget?.label}&quot;</span>
              </Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" className="p-1 rounded-lg text-[#918EA2] hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </Dialog.Close>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (pinModalTarget) {
                  submitPin(
                    pinModalTarget.lockTargetId,
                    modalPin,
                    pinModalTarget.afterUnlockItem
                  );
                }
              }}
              className="space-y-3 mt-4"
            >
              <p className="text-xs text-[#918EA2]">
                This folder is PIN-protected. Enter the PIN to reveal its items.
              </p>
              <input
                type="password"
                inputMode="numeric"
                value={modalPin}
                onChange={(e) => {
                  setModalPin(e.target.value);
                  setPinError(null);
                }}
                placeholder="Enter PIN..."
                autoFocus
                className="w-full bg-[#161619] border border-[#474556]/50 focus:border-[#C5C0FF] rounded-xl px-4 py-2.5 text-center text-sm tracking-widest text-white focus:outline-none"
              />
              {pinError && <p className="text-xs text-[#FFB4AB]">{pinError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPinModalTarget(null)}
                  className="px-3 py-1.5 text-xs text-[#918EA2] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pinSubmitting || modalPin.trim().length < 4}
                  className="px-4 py-1.5 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 disabled:opacity-40 text-white text-xs font-bold"
                >
                  {pinSubmitting ? "Verifying..." : "Unlock"}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Read-only Item Details Modal */}
      <Dialog.Root
        open={!!detailsItem}
        onOpenChange={(open) => !open && setDetailsItem(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md max-h-[85vh] overflow-y-auto bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl focus:outline-none">
            {detailsItem && (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20]">
                  <Dialog.Title className="text-sm font-bold text-white flex items-center gap-2 truncate">
                    {detailsItem.hasSubtasks && (
                      <span className="w-7 h-7 rounded-lg bg-[#5A45FF]/15 flex items-center justify-center text-[#C5C0FF] shrink-0">
                        {renderListIcon(detailsItem.iconName || "list", "w-4 h-4")}
                      </span>
                    )}
                    <span className="truncate">{detailsItem.title}</span>
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      className="p-1 rounded-lg text-[#918EA2] hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </Dialog.Close>
                </div>

                <div className="space-y-3 my-4 text-xs">
                  {detailsItem.parentId && itemMap.get(detailsItem.parentId) && (
                    <div className="p-3 rounded-xl bg-[#111114] border border-[#1C1C20] flex items-center gap-2">
                      <CornerDownRight className="w-4 h-4 text-[#C5C0FF] shrink-0" />
                      <span className="text-[#918EA2]">Inside:</span>
                      <span className="text-white font-semibold">
                        {itemMap.get(detailsItem.parentId)?.title}
                      </span>
                    </div>
                  )}

                  {detailsItem.targetDate && (
                    <div className="p-3 rounded-xl bg-[#111114] border border-[#1C1C20] flex items-center gap-2.5">
                      <Calendar className="w-4 h-4 text-[#C5C0FF] shrink-0" />
                      <div>
                        <div className="text-[10px] uppercase text-[#918EA2] font-bold">
                          Target Date
                        </div>
                        <div className="text-white font-semibold mt-0.5">
                          {detailsItem.targetDate}
                        </div>
                      </div>
                    </div>
                  )}

                  {detailsItem.hasSubtasks && (
                    <div className="p-3 rounded-xl bg-[#111114] border border-[#1C1C20] flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[#918EA2]">
                        <Layers className="w-4 h-4 text-[#C5C0FF]" />
                        Subtasks
                      </span>
                      <span className="font-bold text-[#C5C0FF]">
                        {statsMap.get(detailsItem.id)?.completed || 0}/
                        {statsMap.get(detailsItem.id)?.total || 0} completed
                      </span>
                    </div>
                  )}

                  {detailsItem.notes && (
                    <div className="p-3 rounded-xl bg-[#111114] border border-[#1C1C20]">
                      <div className="text-[10px] uppercase text-[#918EA2] font-bold mb-1">
                        Notes
                      </div>
                      <p className="text-[#E3E1EC] whitespace-pre-wrap leading-relaxed">
                        {detailsItem.notes}
                      </p>
                    </div>
                  )}

                  {detailsItem.images.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[10px] uppercase text-[#918EA2] font-bold">
                        Images ({detailsItem.images.length})
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {detailsItem.images.map((src, idx) => (
                          <img
                            key={idx}
                            src={src}
                            alt={`Attachment ${idx + 1}`}
                            onClick={() => setLightboxImage(src)}
                            className="w-full h-32 object-cover rounded-xl border border-[#252529] cursor-pointer"
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {!detailsItem.notes &&
                    !detailsItem.targetDate &&
                    detailsItem.images.length === 0 &&
                    !detailsItem.hasSubtasks && (
                      <p className="text-[#918EA2] italic">No additional details attached.</p>
                    )}
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Lightbox Image Modal */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <img
            src={lightboxImage}
            alt="Full view"
            className="max-w-full max-h-[90vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
