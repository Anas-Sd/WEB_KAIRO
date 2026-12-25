"use client";

import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  Share2,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  Lock,
  Trash2,
  Loader2,
} from "lucide-react";
import { ListShareRecord, ShareTargetType } from "@/types";
import { renderListIcon } from "./ListIconPicker";
import { getCanonicalShareUrl } from "@/lib/shareUtils";

export interface ShareTargetInfo {
  targetType: ShareTargetType;
  targetId: string;
  listId: string;
  title: string;
  iconName: string;
  hasPinLock: boolean;
}

interface ShareListDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ShareTargetInfo | null;
  existingShare: ListShareRecord | null;
  onEnsureShare: (target: ShareTargetInfo) => Promise<ListShareRecord | null>;
  onRevokeShare: (targetId: string) => Promise<void>;
}

export function ShareListDialog({
  open,
  onOpenChange,
  target,
  existingShare,
  onEnsureShare,
  onRevokeShare,
}: ShareListDialogProps) {
  const [shareRecord, setShareRecord] = useState<ListShareRecord | null>(existingShare);
  const [loading, setLoading] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setShareRecord(existingShare);
  }, [existingShare]);

  useEffect(() => {
    if (!open || !target) return;
    setCopied(false);
    setError(null);
    if (existingShare?.token) {
      setShareRecord(existingShare);
      return;
    }
    let cancelled = false;
    setLoading(true);
    onEnsureShare(target)
      .then((created) => {
        if (!cancelled) {
          setShareRecord(created);
          if (!created) setError("Could not generate share link. Please try again.");
        }
      })
      .catch(() => {
        if (!cancelled) setError("Failed to generate share link.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, target?.targetId]);

  if (!target) return null;

  const shareUrl = shareRecord ? getCanonicalShareUrl(shareRecord.token) : "";
  const previewHref =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") &&
    shareRecord
      ? `/share/${shareRecord.token}`
      : shareUrl;

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard.");
    }
  };

  const handleRevoke = async () => {
    setRevoking(true);
    try {
      await onRevokeShare(target.targetId);
      setShareRecord(null);
      onOpenChange(false);
    } finally {
      setRevoking(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm animate-in fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl focus:outline-none">
          <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
                {renderListIcon(target.iconName || "list", "w-4 h-4")}
              </div>
              <div className="min-w-0">
                <Dialog.Title className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-[#C5C0FF] shrink-0" />
                  <span className="truncate">Share &quot;{target.title}&quot;</span>
                </Dialog.Title>
                <p className="text-[11px] text-[#918EA2]">
                  {target.targetType === "LIST" ? "Shared List" : "Shared Parent Folder"} · Read-only
                </p>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1.5 rounded-lg text-[#918EA2] hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="space-y-4 my-4">
            <div className="p-3 rounded-xl bg-[#111114] border border-[#1C1C20] space-y-2 text-xs text-[#C8C4D9]">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#68DBA9] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Visitors can view items inside <strong className="text-white">{target.title}</strong> down to the deepest subtask. Nothing outside this folder, nor your other lists or tasks, is accessible.
                </p>
              </div>
              {target.hasPinLock && (
                <div className="flex items-start gap-2 pt-2 border-t border-[#1C1C20]">
                  <Lock className="w-3.5 h-3.5 text-[#C5C0FF] shrink-0 mt-0.5" />
                  <p className="text-[11px] text-[#C5C0FF]">
                    This folder is PIN-locked — viewers must enter the PIN before any contents are returned by the server.
                  </p>
                </div>
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-5 text-xs text-[#918EA2]">
                <Loader2 className="w-4 h-4 animate-spin text-[#C5C0FF]" />
                <span>Generating secure share link...</span>
              </div>
            ) : error ? (
              <div className="p-3 rounded-xl bg-[#93000A]/20 border border-[#FFB4AB]/30 text-xs text-[#FFB4AB]">
                {error}
              </div>
            ) : shareRecord ? (
              <div className="space-y-2.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-[#918EA2] block">
                  Shareable Link
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.target.select()}
                    className="flex-1 bg-[#161619] border border-[#474556]/40 rounded-xl px-3 py-2 text-xs text-[#E3E1EC] focus:outline-none select-all"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3 py-2 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#68DBA9]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#1C1C20]">
            {shareRecord ? (
              <button
                type="button"
                disabled={revoking}
                onClick={handleRevoke}
                className="px-3 py-1.5 rounded-xl bg-[#93000A]/20 hover:bg-[#93000A]/35 border border-[#FFB4AB]/25 text-[#FFB4AB] text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{revoking ? "Revoking..." : "Stop Sharing"}</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              {shareRecord && (
                <a
                  href={previewHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-[#161619] hover:bg-[#1C1C20] border border-[#474556]/40 text-xs text-[#E3E1EC] font-medium flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#C5C0FF]" />
                  <span>Open</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="px-3.5 py-1.5 rounded-xl bg-[#1C1C20] hover:bg-[#252529] text-xs text-white font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
