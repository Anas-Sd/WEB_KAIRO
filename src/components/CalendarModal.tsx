"use client";

import React, { useState, useMemo } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  addDays,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
} from "date-fns";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Flame,
  ListTodo,
} from "lucide-react";
import { useTaskStore } from "@/store/useTaskStore";
import { useListStore } from "@/store/useListStore";
import { useHabitStore } from "@/store/useHabitStore";
import { useAuthStore } from "@/store/useAuthStore";
import { parseDueDateMillis } from "@/lib/dateUtils";

const formatDateKey = (d: Date) => format(d, "yyyy-MM-dd");

interface CalendarModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CalendarModal({ open, onOpenChange }: CalendarModalProps) {
  const { user } = useAuthStore();
  const userCode = user?.code || "";
  const { tasks, toggleTaskCompletion } = useTaskStore();
  const { items: listItems, lists, toggleItemCompletion } = useListStore();
  const { habits, logs } = useHabitStore();

  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const selectedDateKey = formatDateKey(selectedDate);

  const listById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth));
    const end = endOfWeek(endOfMonth(currentMonth));
    const days: Date[] = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [currentMonth]);

  const taskDaySet = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      if (t.dueDate) {
        const key = t.dueDate.slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(key)) set.add(key);
        else {
          const millis = parseDueDateMillis(t.dueDate, t.dueDateMillis ?? undefined);
          if (millis) set.add(formatDateKey(new Date(millis)));
        }
      } else if (t.dueDateMillis) {
        set.add(formatDateKey(new Date(t.dueDateMillis)));
      }
    }
    return set;
  }, [tasks]);

  const tasksForDay = useMemo(() => {
    return tasks.filter((t) => {
      if (t.dueDate) {
        const key = t.dueDate.slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return key === selectedDateKey;
        const millis = parseDueDateMillis(t.dueDate, t.dueDateMillis ?? undefined);
        return millis ? formatDateKey(new Date(millis)) === selectedDateKey : false;
      }
      if (t.dueDateMillis) {
        return formatDateKey(new Date(t.dueDateMillis)) === selectedDateKey;
      }
      return false;
    });
  }, [tasks, selectedDateKey]);

  const listItemsForDay = useMemo(() => {
    return listItems.filter((it) => {
      if (it.targetDate) return it.targetDate.slice(0, 10) === selectedDateKey;
      if (it.targetDateMillis) return formatDateKey(new Date(it.targetDateMillis)) === selectedDateKey;
      return false;
    });
  }, [listItems, selectedDateKey]);

  const habitsForDay = useMemo(() => {
    return habits.map((h) => {
      const log = logs.get(h.id)?.get(selectedDateKey);
      return { habit: h, log };
    });
  }, [habits, logs, selectedDateKey]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm animate-in fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#0C0C0F] border border-[#1C1C20] rounded-2xl p-6 shadow-2xl focus:outline-none">
          <div className="flex items-center justify-between pb-3 border-b border-[#1C1C20]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#5A45FF]/15 border border-[#5A45FF]/30 flex items-center justify-center text-[#C5C0FF]">
                <CalendarIcon className="w-5 h-5" />
              </div>
              <div>
                <Dialog.Title className="text-base font-bold text-white leading-tight">
                  Calendar Agenda
                </Dialog.Title>
                <p className="text-[11px] text-[#918EA2]">
                  {format(selectedDate, "EEEE, MMM d, yyyy")}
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

          {/* Month Header */}
          <div className="flex items-center justify-between my-4">
            <button
              type="button"
              onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
              className="p-2 rounded-xl bg-[#161619] border border-[#1C1C20] hover:border-[#474556] text-[#E3E1EC]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold text-white">
                {format(currentMonth, "MMMM yyyy")}
              </span>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setCurrentMonth(now);
                  setSelectedDate(now);
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#5A45FF]/15 border border-[#5A45FF]/30 text-[#C5C0FF] hover:bg-[#5A45FF]/25"
              >
                Today
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
              className="p-2 rounded-xl bg-[#161619] border border-[#1C1C20] hover:border-[#474556] text-[#E3E1EC]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 mb-1.5 text-center text-[11px] font-semibold text-[#918EA2]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Month Grid */}
          <div className="grid grid-cols-7 gap-1 mb-5">
            {calendarDays.map((day) => {
              const key = formatDateKey(day);
              const inMonth = isSameMonth(day, currentMonth);
              const isSelected = isSameDay(day, selectedDate);
              const isToday = isSameDay(day, new Date());
              const hasItems = taskDaySet.has(key);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDate(day)}
                  className={`h-10 rounded-xl flex flex-col items-center justify-center text-xs transition-all border ${
                    isSelected
                      ? "bg-[#5A45FF] border-[#5A45FF] text-white font-bold shadow-md shadow-[#5A45FF]/30"
                      : isToday
                      ? "bg-[#161619] border-[#C5C0FF]/50 text-[#C5C0FF] font-semibold"
                      : inMonth
                      ? "bg-[#111114] border-[#1C1C20] text-[#E3E1EC] hover:border-[#474556]"
                      : "bg-transparent border-transparent text-[#918EA2]/40 hover:bg-[#111114]"
                  }`}
                >
                  <span>{format(day, "d")}</span>
                  {hasItems && (
                    <span
                      className={`w-1 h-1 rounded-full mt-0.5 ${
                        isSelected ? "bg-white" : "bg-[#C5C0FF]"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Agenda Details */}
          <div className="space-y-4 pt-3 border-t border-[#1C1C20]">
            {/* Tasks */}
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#918EA2] mb-2">
                Tasks ({tasksForDay.length})
              </h4>
              {tasksForDay.length === 0 ? (
                <p className="text-xs text-[#918EA2]/70 italic">No tasks due on this day.</p>
              ) : (
                <div className="space-y-1.5">
                  {tasksForDay.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => userCode && toggleTaskCompletion(userCode, t.id)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#161619] border border-[#1C1C20] hover:border-[#474556] text-left text-xs transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {t.isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-[#68DBA9] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#918EA2] shrink-0" />
                        )}
                        <span
                          className={`truncate ${
                            t.isCompleted ? "line-through text-[#918EA2]" : "text-[#E3E1EC]"
                          }`}
                        >
                          {t.title}
                        </span>
                      </div>
                      {t.dueTime && (
                        <span className="text-[10px] text-[#C5C0FF] shrink-0 ml-2">
                          {t.dueTime}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* List Items */}
            {listItemsForDay.length > 0 && (
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#918EA2] mb-2 flex items-center gap-1.5">
                  <ListTodo className="w-3.5 h-3.5 text-[#C5C0FF]" />
                  <span>List Items ({listItemsForDay.length})</span>
                </h4>
                <div className="space-y-1.5">
                  {listItemsForDay.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => userCode && toggleItemCompletion(userCode, it.id)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#161619] border border-[#1C1C20] hover:border-[#474556] text-left text-xs transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {it.isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-[#68DBA9] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#918EA2] shrink-0" />
                        )}
                        <span
                          className={`truncate ${
                            it.isCompleted ? "line-through text-[#918EA2]" : "text-[#E3E1EC]"
                          }`}
                        >
                          {it.title}
                        </span>
                      </div>
                      <span className="text-[10px] text-[#918EA2] shrink-0 ml-2">
                        {listById.get(it.listId)?.name || "List"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Habits Snapshot */}
            {habitsForDay.length > 0 && (
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#918EA2] mb-2 flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#FFB77D]" />
                  <span>Habits ({habitsForDay.length})</span>
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {habitsForDay.map(({ habit, log }) => {
                    const done = log?.state === "DONE";
                    return (
                      <span
                        key={habit.id}
                        className={`px-2.5 py-1 rounded-lg text-[11px] border ${
                          done
                            ? "bg-[#68DBA9]/15 border-[#68DBA9]/35 text-[#68DBA9]"
                            : "bg-[#161619] border-[#1C1C20] text-[#918EA2]"
                        }`}
                      >
                        {habit.title}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
