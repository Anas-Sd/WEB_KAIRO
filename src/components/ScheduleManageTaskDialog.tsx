"use client";

import React, { useState, useEffect } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { addDays, format, startOfDay } from "date-fns";
import { Calendar, Clock, X, Check } from "lucide-react";
import { ManageTaskSection } from "@/store/useManageStore";
import { formatDisplayDate } from "@/lib/dateUtils";

export interface ScheduleTaskResult {
  section: ManageTaskSection;
  dueDate: string;
  dueDateMillis: number | null;
  dueTime: string | null;
}

interface ScheduleManageTaskDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskTitle: string;
  initialSection?: ManageTaskSection;
  initialDueDateIso?: string;
  initialTime?: string | null;
  onConfirm: (result: ScheduleTaskResult) => void;
}

const TIME_PRESETS = [
  { label: "Morning", time: "09:00", sub: "9:00 AM" },
  { label: "Afternoon", time: "14:00", sub: "2:00 PM" },
  { label: "Evening", time: "18:00", sub: "6:00 PM" },
  { label: "Night", time: "21:00", sub: "9:00 PM" },
];

export function ScheduleManageTaskDialog({
  open,
  onOpenChange,
  taskTitle,
  initialSection = "TODAY",
  initialDueDateIso,
  initialTime,
  onConfirm,
}: ScheduleManageTaskDialogProps) {
  const [dateMode, setDateMode] = useState<ManageTaskSection>(initialSection);
  const [customDateIso, setCustomDateIso] = useState(
    initialDueDateIso || format(addDays(new Date(), 2), "yyyy-MM-dd")
  );
  const [dueTime, setDueTime] = useState<string>(initialTime || "");

  useEffect(() => {
    if (open) {
      setDateMode(initialSection);
      setCustomDateIso(
        initialDueDateIso || format(addDays(new Date(), 2), "yyyy-MM-dd")
      );
      setDueTime(initialTime || "");
    }
  }, [open, initialSection, initialDueDateIso, initialTime]);

  const computeResult = (chosenTime: string | null): ScheduleTaskResult => {
    const now = new Date();
    const todayStart = startOfDay(now);
    const tomorrowStart = addDays(todayStart, 1);

    if (dateMode === "TODAY") {
      return {
        section: "TODAY",
        dueDate: "Today",
        dueDateMillis: todayStart.getTime(),
        dueTime: chosenTime,
      };
    }
    if (dateMode === "TOMORROW") {
      return {
        section: "TOMORROW",
        dueDate: "Tomorrow",
        dueDateMillis: tomorrowStart.getTime(),
        dueTime: chosenTime,
      };
    }

    const parsed = customDateIso
      ? startOfDay(new Date(`${customDateIso}T00:00:00`))
      : addDays(todayStart, 2);
    const targetMs = parsed.getTime();
    const todayStr = format(todayStart, "yyyy-MM-dd");
    const tomorrowStr = format(tomorrowStart, "yyyy-MM-dd");
    const chosenStr = format(parsed, "yyyy-MM-dd");

    let resolvedSection: ManageTaskSection = "UPCOMING";
    let dueDateStr = formatDisplayDate(chosenStr, targetMs);
    if (chosenStr <= todayStr) {
      resolvedSection = "TODAY";
      dueDateStr = "Today";
    } else if (chosenStr === tomorrowStr) {
      resolvedSection = "TOMORROW";
      dueDateStr = "Tomorrow";
    }

    return {
      section: resolvedSection,
      dueDate: dueDateStr,
      dueDateMillis: targetMs,
      dueTime: chosenTime,
    };
  };

  const handleConfirm = (overrideTime?: string | null) => {
    const finalTime =
      overrideTime !== undefined ? overrideTime : dueTime.trim() || null;
    onConfirm(computeResult(finalTime));
    onOpenChange(false);
  };

  const todayMinIso = format(new Date(), "yyyy-MM-dd");

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm animate-in fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-5 shadow-2xl focus:outline-none">
          <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF] shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <Dialog.Title className="text-sm font-bold text-white">
                  Schedule Task
                </Dialog.Title>
                <p className="text-xs text-[#918EA2] truncate max-w-[260px]">
                  {taskTitle}
                </p>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="p-1.5 rounded-lg text-[#918EA2] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="space-y-4 my-4">
            {/* Date Picker Tabs */}
            <div>
              <label className="text-[11px] font-semibold text-[#918EA2] block mb-2 uppercase tracking-wider">
                Date
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: "TODAY", label: "Today" },
                    { key: "TOMORROW", label: "Tomorrow" },
                    { key: "UPCOMING", label: "Pick Date" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setDateMode(opt.key)}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      dateMode === opt.key
                        ? "bg-[#5A45FF]/20 border-[#5A45FF] text-white shadow-sm"
                        : "bg-[#161619] border-[#1C1C20] text-[#918EA2] hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {dateMode === "UPCOMING" && (
                <div className="mt-2.5">
                  <input
                    type="date"
                    value={customDateIso}
                    min={todayMinIso}
                    onChange={(e) => setCustomDateIso(e.target.value)}
                    className="w-full bg-[#161619] border border-[#474556]/40 focus:border-[#C5C0FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none [color-scheme:dark]"
                  />
                </div>
              )}
            </div>

            {/* Quick Time Presets + Custom Time */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-semibold text-[#918EA2] uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#C5C0FF]" />
                  <span>Time</span>
                </label>
                {dueTime && (
                  <button
                    type="button"
                    onClick={() => setDueTime("")}
                    className="text-[11px] text-[#918EA2] hover:text-white"
                  >
                    Clear time
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 mb-2.5">
                {TIME_PRESETS.map((preset) => {
                  const selected = dueTime === preset.time;
                  return (
                    <button
                      key={preset.time}
                      type="button"
                      onClick={() => handleConfirm(preset.time)}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition-all cursor-pointer ${
                        selected
                          ? "bg-[#5A45FF]/25 border-[#5A45FF] text-white"
                          : "bg-[#161619] border-[#1C1C20] hover:border-[#474556] text-[#E3E1EC]"
                      }`}
                    >
                      <span className="font-semibold">{preset.label}</span>
                      <span className="text-[10px] text-[#918EA2]">{preset.sub}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="flex-1 bg-[#161619] border border-[#474556]/40 focus:border-[#C5C0FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none [color-scheme:dark]"
                />
                <button
                  type="button"
                  onClick={() => handleConfirm(null)}
                  className="px-3 py-2 rounded-xl bg-[#161619] hover:bg-[#1C1C22] border border-[#1C1C20] text-xs font-medium text-[#918EA2] hover:text-white cursor-pointer shrink-0"
                >
                  No Time
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#1C1C20]">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-3.5 py-1.5 text-xs text-[#918EA2] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleConfirm()}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#5A45FF] hover:bg-[#5A45FF]/90 text-white text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Add Task</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
