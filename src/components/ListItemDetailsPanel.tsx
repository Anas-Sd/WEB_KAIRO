"use client";

import React, { useState, useRef } from "react";
import { format } from "date-fns";
import {
  X,
  CheckCircle2,
  Calendar,
  Clock,
  Layers,
  FileText,
  CornerDownRight,
  Edit2,
  Trash2,
  ListTodo,
  FolderTree,
  Image as ImageIcon,
  ImagePlus,
  ExternalLink,
  History,
  Copy,
  ArrowRight,
} from "lucide-react";
import { ListItem } from "@/types";
import { renderListIcon } from "./ListIconPicker";
import { useAuthStore } from "@/store/useAuthStore";
import { useListStore } from "@/store/useListStore";
import { processImageFiles } from "@/lib/imageUtils";

interface ListItemDetailsPanelProps {
  item: ListItem | null;
  isOpen: boolean;
  onClose: () => void;
  listName?: string;
  parentTitle?: string | null;
  subtaskStats?: { total: number; completed: number };
  onEdit?: (item: ListItem) => void;
  onAdjustParent?: (item: ListItem) => void;
  onCopyItem?: (item: ListItem) => void;
  onDelete?: (item: ListItem) => void;
}

export function ListItemDetailsPanel({
  item: itemProp,
  isOpen,
  onClose,
  listName,
  parentTitle,
  subtaskStats,
  onEdit,
  onAdjustParent,
  onCopyItem,
  onDelete,
}: ListItemDetailsPanelProps) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const userCode = useAuthStore((s) => s.user?.code) || itemProp?.userCode || "";
  const { items, attachImagesToItem, removeImageFromItem } = useListStore();
  const item = itemProp ? items.find((i) => i.id === itemProp.id) || itemProp : null;

  if (!isOpen || !item) return null;

  const totalSubs = subtaskStats?.total || 0;
  const completedSubs = subtaskStats?.completed || 0;
  const subPercent = totalSubs > 0 ? Math.round((completedSubs / totalSubs) * 100) : 0;
  const images = item.images || [];

  const formatTimestamp = (millis: number) => {
    try {
      return format(new Date(millis), "MMM d, yyyy 'at' h:mm a");
    } catch {
      return "Unknown";
    }
  };

  const handleAttachImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const newImages = await processImageFiles(files);
    if (newImages.length > 0 && userCode) {
      await attachImagesToItem(userCode, item.id, newImages);
    }
    e.target.value = "";
  };

  const handleRemoveImage = async (index: number) => {
    if (!userCode) return;
    await removeImageFromItem(userCode, item.id, index);
    if (lightboxIndex !== null) setLightboxIndex(null);
  };

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
      />

      {/* Slide panel */}
      <div className="fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] bg-[#0C0C0F] border-l border-[#1C1C20] shadow-2xl flex flex-col justify-between overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1C1C20] shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-base font-bold text-white">Item Details</span>
            {item.isCompleted ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#68DBA9]/15 text-[#68DBA9] border border-[#68DBA9]/30">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Completed</span>
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#C5C0FF]/15 text-[#C5C0FF] border border-[#C5C0FF]/30">
                Active
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#918EA2] hover:text-white hover:bg-[#161619] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Title & Icon */}
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#161619] border border-[#1C1C20] flex items-center justify-center text-[#C5C0FF] shrink-0 mt-0.5">
              {renderListIcon(item.iconName || "list", "w-5 h-5")}
            </div>
            <div className="flex-1">
              <h3 className={`text-base font-bold text-white leading-snug ${item.isCompleted ? "line-through text-[#918EA2]" : ""}`}>
                {item.title}
              </h3>
              {listName && (
                <div className="text-xs text-[#918EA2] flex items-center gap-1.5 mt-1">
                  <ListTodo className="w-3.5 h-3.5 text-[#C5C0FF]" />
                  <span>List:</span>
                  <span className="text-[#E3E1EC] font-medium">{listName}</span>
                </div>
              )}
            </div>
          </div>

          {/* Parent Item Hierarchy Info */}
          {parentTitle && (
            <div className="p-3.5 bg-[#111114] border border-[#1C1C20] rounded-xl flex items-center gap-2.5 text-xs">
              <CornerDownRight className="w-4 h-4 text-[#C5C0FF] shrink-0" />
              <div>
                <span className="text-[#918EA2]">Child subtask of: </span>
                <span className="text-[#E3E1EC] font-semibold">{parentTitle}</span>
              </div>
            </div>
          )}

          {/* Target Date (if set) */}
          {item.targetDate && (
            <div className="p-3.5 bg-[#111114] border border-[#1C1C20] rounded-xl flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] text-[#918EA2] uppercase font-bold tracking-wider">
                  Target Date
                </div>
                <div className="text-sm font-semibold text-white mt-0.5">
                  {item.targetDate}
                </div>
              </div>
            </div>
          )}

          {/* Subtasks Progress Card (if has subtasks) */}
          {totalSubs > 0 && (
            <div className="p-4 bg-[#111114] border border-[#1C1C20] rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E3E1EC]">
                  <Layers className="w-3.5 h-3.5 text-[#C5C0FF]" />
                  <span>Subtasks Progress</span>
                </div>
                <span className="text-xs font-bold text-[#C5C0FF]">
                  {completedSubs}/{totalSubs} ({subPercent}%)
                </span>
              </div>
            </div>
          )}

          {/* Attached Images Section */}
          <div className="p-4 bg-[#111114] border border-[#1C1C20] rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#918EA2] uppercase tracking-wider">
                <ImageIcon className="w-3.5 h-3.5 text-[#C5C0FF]" />
                <span>Attached Images ({images.length})</span>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs text-[#C5C0FF] hover:text-white font-medium transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={handleAttachImages}
              className="hidden"
            />

            {images.length > 0 ? (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {images.map((img, idx) => (
                  <div
                    key={idx}
                    className="relative group aspect-square rounded-lg overflow-hidden border border-[#1C1C20] bg-black/40 cursor-pointer"
                    onClick={() => setLightboxIndex(idx)}
                  >
                    <img
                      src={img}
                      alt={`Item image ${idx + 1}`}
                      className="w-full h-full object-cover transition-transform group-hover:scale-105"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveImage(idx);
                      }}
                      className="absolute top-1 right-1 p-1 rounded-full bg-black/75 hover:bg-[#EF4444] text-white transition-colors opacity-0 group-hover:opacity-100 shadow-md"
                      title="Delete image"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-col items-center justify-center p-4 border border-dashed border-[#1C1C20] hover:border-[#474556] rounded-xl cursor-pointer text-center text-xs text-[#918EA2] hover:text-[#E3E1EC] transition-colors"
              >
                <ImagePlus className="w-5 h-5 mb-1.5 text-[#C5C0FF]/70" />
                <span>No images attached. Click to add photos.</span>
              </div>
            )}
          </div>

          {/* Notes */}
          {item.notes && (
            <div className="p-4 bg-[#111114] border border-[#1C1C20] rounded-xl space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#918EA2] uppercase tracking-wider">
                <FileText className="w-3.5 h-3.5 text-[#918EA2]" />
                <span>Notes</span>
              </div>
              <p className="text-xs text-[#E3E1EC] whitespace-pre-wrap leading-relaxed">
                {item.notes}
              </p>
            </div>
          )}

          {/* Copy & Adjust History Logs */}
          {(() => {
            const sortedLogs = [...(item.logs || [])].sort(
              (a, b) => b.timestamp - a.timestamp
            );
            return (
              <div className="p-4 bg-[#111114] border border-[#1C1C20] rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#918EA2] uppercase tracking-wider">
                    <History className="w-3.5 h-3.5 text-[#C5C0FF]" />
                    <span>Copy &amp; Adjust Logs ({sortedLogs.length})</span>
                  </div>
                </div>

                {sortedLogs.length === 0 ? (
                  <p className="text-xs text-[#918EA2]/80 italic">
                    No copy or parent adjustment logs yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {sortedLogs.map((log) => {
                      const isCopy = log.type === "COPIED";
                      return (
                        <div
                          key={log.id}
                          className="p-2.5 rounded-lg bg-[#161619] border border-[#1C1C20] space-y-1.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                                isCopy
                                  ? "bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30"
                                  : "bg-[#FFB77D]/15 text-[#FFB77D] border-[#FFB77D]/30"
                              }`}
                            >
                              {isCopy ? (
                                <Copy className="w-2.5 h-2.5" />
                              ) : (
                                <FolderTree className="w-2.5 h-2.5" />
                              )}
                              <span>{isCopy ? "Copied" : "Adjusted"}</span>
                            </span>
                            <span className="text-[10px] text-[#918EA2]">
                              {formatTimestamp(log.timestamp)}
                            </span>
                          </div>

                          <div className="space-y-1 text-[11px]">
                            <div className="flex items-start gap-1.5 text-[#918EA2]">
                              <span className="font-semibold text-[#918EA2] shrink-0">From:</span>
                              <span className="text-[#E3E1EC] break-words">{log.fromPath}</span>
                            </div>
                            <div className="flex items-start gap-1.5 text-[#918EA2]">
                              <ArrowRight className="w-3 h-3 text-[#C5C0FF] shrink-0 mt-0.5" />
                              <span className="font-semibold text-[#918EA2] shrink-0">To:</span>
                              <span className="text-[#C5C0FF] font-medium break-words">
                                {log.toPath}
                              </span>
                            </div>
                            {log.note && (
                              <div className="text-[10px] text-[#918EA2]/80 italic pt-0.5">
                                {log.note}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Activity & Timestamps */}
          <div className="p-4 bg-[#111114] border border-[#1C1C20] rounded-xl space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#918EA2] uppercase tracking-wider">
              <Clock className="w-3.5 h-3.5 text-[#C5C0FF]" />
              <span>Activity & Timestamps</span>
            </div>

            <div className="space-y-2 text-xs divide-y divide-[#1C1C20]">
              <div className="flex items-center justify-between pt-1">
                <span className="text-[#918EA2]">Created At</span>
                <span className="text-[#E3E1EC] font-medium">{formatTimestamp(item.createdAt)}</span>
              </div>
              <div className="flex items-center justify-between pt-2">
                <span className="text-[#918EA2]">Last Updated</span>
                <span className="text-[#E3E1EC] font-medium">{formatTimestamp(item.updatedAt)}</span>
              </div>
              {item.isCompleted && item.completedAt && (
                <div className="flex items-center justify-between pt-2">
                  <span className="text-[#918EA2]">Completed At</span>
                  <span className="text-[#68DBA9] font-medium">{formatTimestamp(item.completedAt)}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-2">
                <span className="text-[#918EA2]">Position Order</span>
                <span className="text-[#E3E1EC] font-medium">#{item.position + 1}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#1C1C20] bg-[#0C0C0F] shrink-0 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {onEdit && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(item);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#161619] border border-[#1C1C20] hover:border-[#474556] text-[#E3E1EC] hover:text-white transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5 text-[#C5C0FF]" />
                <span>Edit</span>
              </button>
            )}
            {onAdjustParent && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAdjustParent(item);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#161619] border border-[#1C1C20] hover:border-[#474556] text-[#E3E1EC] hover:text-white transition-colors"
              >
                <FolderTree className="w-3.5 h-3.5 text-[#918EA2]" />
                <span>Adjust</span>
              </button>
            )}
            {onCopyItem && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCopyItem(item);
                }}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#161619] border border-[#1C1C20] hover:border-[#38BDF8]/40 text-[#38BDF8] hover:bg-[#38BDF8]/10 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </button>
            )}
          </div>

          {onDelete && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onDelete(item);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#161619] border border-[#1C1C20] hover:bg-[#EF4444]/15 hover:border-[#EF4444]/30 text-[#EF4444] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>

      {/* Lightbox Modal for fullscreen image preview */}
      {lightboxIndex !== null && images[lightboxIndex] && (
        <div
          onClick={() => setLightboxIndex(null)}
          className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="absolute -top-10 right-0 p-2 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={images[lightboxIndex]}
              alt={`Full view ${lightboxIndex + 1}`}
              className="max-w-full max-h-[85vh] rounded-xl object-contain shadow-2xl"
            />
            {images.length > 1 && (
              <div className="flex gap-2 mt-3">
                {images.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setLightboxIndex(i)}
                    className={`w-2.5 h-2.5 rounded-full transition-colors ${
                      i === lightboxIndex ? "bg-[#5A45FF] scale-125" : "bg-white/30"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
