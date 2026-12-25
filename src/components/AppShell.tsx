"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/useAuthStore";
import { useTaskStore } from "@/store/useTaskStore";
import { useListStore } from "@/store/useListStore";
import { useHabitStore } from "@/store/useHabitStore";
import { useUiStore } from "@/store/useUiStore";
import { useManageStore } from "@/store/useManageStore";
import { Sidebar, BottomNav } from "@/components/Navigation";
import { SettingsDialog } from "@/components/SettingsDialog";
import { CalendarModal } from "@/components/CalendarModal";
import { UndoSnackbar } from "@/components/UndoSnackbar";

interface AppShellProps {
  children: React.ReactNode | ((props: { onOpenSettings: () => void }) => React.ReactNode);
}

export function AppShell({ children }: AppShellProps) {
  const router = useRouter();
  const { user, isInitialized, initSession } = useAuthStore();
  const { settingsOpen, setSettingsOpen, openSettings, calendarOpen, setCalendarOpen, openCalendar } =
    useUiStore();

  const { fetchTasks, subscribeRealtime: subTasks } = useTaskStore();
  const { fetchLists, fetchItems, fetchListPins, fetchListShares, subscribeRealtime: subLists } = useListStore();
  const { fetchHabits, fetchLogs, subscribeRealtime: subHabits, autoMarkMissedPastDays } =
    useHabitStore();
  const { initManageState } = useManageStore();

  useEffect(() => {
    if (!isInitialized) {
      initSession();
    }
  }, [isInitialized, initSession]);

  useEffect(() => {
    if (isInitialized && !user?.code) {
      router.replace("/login");
    }
  }, [isInitialized, user, router]);

  // Initial data fetch and persistent realtime sync setup
  useEffect(() => {
    if (!user?.code) return;

    fetchTasks(user.code);
    fetchLists(user.code);
    fetchItems(user.code);
    fetchListPins(user.code);
    fetchListShares(user.code);
    fetchHabits(user.code);
    fetchLogs(user.code).then(() => {
      autoMarkMissedPastDays(user.code);
    });
    initManageState(user.code);

    const unsubTasks = subTasks(user.code);
    const unsubLists = subLists(user.code);
    const unsubHabits = subHabits(user.code);

    // Continuous real-time synchronization with mobile & other tabs
    const syncAll = () => {
      if (user?.code) {
        fetchTasks(user.code);
        fetchLists(user.code);
        fetchItems(user.code);
        fetchListPins(user.code);
        fetchListShares(user.code);
        fetchHabits(user.code);
        fetchLogs(user.code);
      }
    };

    const handleFocus = () => syncAll();
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncAll();
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // Background polling fallback (30 seconds) while document is active
    const syncInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        syncAll();
      }
    }, 30000);

    return () => {
      unsubTasks();
      unsubLists();
      unsubHabits();
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearInterval(syncInterval);
    };
  }, [
    user?.code,
    fetchTasks,
    fetchLists,
    fetchItems,
    fetchListPins,
    fetchListShares,
    fetchHabits,
    fetchLogs,
    autoMarkMissedPastDays,
    initManageState,
    subTasks,
    subLists,
    subHabits,
  ]);

  if (!isInitialized || !user?.code) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#09090B]">
        <div className="w-8 h-8 rounded-full border-2 border-[#5A45FF] border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] flex flex-col lg:flex-row text-[#E3E1EC]">
      {/* Desktop Sidebar */}
      <Sidebar onOpenSettings={openSettings} onOpenCalendar={openCalendar} />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-8">
        {typeof children === "function" ? children({ onOpenSettings: openSettings }) : children}
      </main>

      {/* Mobile Bottom Navigation */}
      <BottomNav />

      {/* Shared Modals & Snackbars */}
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      <CalendarModal open={calendarOpen} onOpenChange={setCalendarOpen} />
      <UndoSnackbar />
    </div>
  );
}
