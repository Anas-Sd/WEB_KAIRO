"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CheckCircle2, ListTodo, Flame, LayoutGrid, TrendingUp, Settings, Calendar } from "lucide-react";
import { useTaskStore } from "@/store/useTaskStore";
import { useListStore } from "@/store/useListStore";
import { useHabitStore } from "@/store/useHabitStore";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { name: "Tasks", href: "/tasks", icon: CheckCircle2 },
  { name: "Lists", href: "/lists", icon: ListTodo },
  { name: "Habits", href: "/habits", icon: Flame },
  { name: "Manage", href: "/manage", icon: LayoutGrid },
  { name: "Analytics", href: "/analytics", icon: TrendingUp },
];

function resetTargetTabState(href: string) {
  if (href === "/lists") {
    const store = useListStore.getState();
    if (store.selectedListId !== null) store.setSelectedListId(null);
    if (store.searchQuery !== "") store.setSearchQuery("");
    if (store.itemSearchQuery !== "") store.setItemSearchQuery("");
    if (store.isSelectionMode) store.exitSelectionMode();
  } else if (href === "/tasks") {
    const store = useTaskStore.getState();
    if (store.breadcrumbParentId !== null) store.setBreadcrumb(null);
    if (
      store.searchQuery ||
      store.filter.dueDatePreset ||
      (store.filter.priority && store.filter.priority.length > 0) ||
      (store.filter.status && store.filter.status.length > 0)
    ) {
      store.clearFilters();
    }
    if (store.isSelectionMode) store.exitSelectionMode();
  } else if (href === "/habits") {
    const store = useHabitStore.getState();
    if (store.searchQuery !== "") store.setSearchQuery("");
    if (store.isSelectionMode) store.exitSelectionMode();
  }
}

interface NavigationProps {
  onOpenSettings: () => void;
  onOpenCalendar?: () => void;
}

export function Sidebar({ onOpenSettings, onOpenCalendar }: NavigationProps) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    NAV_ITEMS.forEach((item) => {
      router.prefetch(item.href);
    });
  }, [router]);

  const handleTabClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    resetTargetTabState(href);
    if (pathname.startsWith(href)) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <aside className="hidden lg:flex flex-col w-60 h-screen sticky top-0 bg-[#0C0C0F] border-r border-[#1C1C20] p-4 select-none">
      {/* KAIRO Logo */}
      <div className="flex items-center gap-3 px-2.5 py-4 mb-4">
        <div className="w-10 h-10 rounded-full overflow-hidden bg-[#09090B] ring-1 ring-[#C5C0FF]/25 flex items-center justify-center shadow-lg shadow-[#5A45FF]/20 shrink-0">
          <img
            src="/kairo_logo.png"
            alt="KAIRO"
            className="w-full h-full object-cover scale-[1.28]"
          />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="font-extrabold text-white text-lg tracking-wider leading-tight">KAIRO</span>
          <span className="text-[10px] text-[#918EA2] uppercase tracking-widest font-semibold">
            Productivity
          </span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1.5">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              prefetch={true}
              onClick={(e) => handleTabClick(e, item.href)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 ${
                isActive
                  ? "bg-[#C5C0FF]/15 text-[#C5C0FF] shadow-sm shadow-[#C5C0FF]/5"
                  : "text-[#918EA2] hover:text-[#E3E1EC] hover:bg-[#161619]"
              }`}
            >
              <Icon
                className={`w-5 h-5 transition-transform duration-150 ${
                  isActive ? "text-[#C5C0FF] scale-105" : "text-[#918EA2]"
                }`}
              />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Calendar & Settings at bottom */}
      <div className="pt-4 border-t border-[#1C1C20] space-y-1">
        {onOpenCalendar && (
          <button
            type="button"
            onClick={onOpenCalendar}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#918EA2] hover:text-[#E3E1EC] hover:bg-[#161619] transition-colors"
          >
            <Calendar className="w-5 h-5" />
            <span>Calendar</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#918EA2] hover:text-[#E3E1EC] hover:bg-[#161619] transition-colors"
        >
          <Settings className="w-5 h-5" />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    NAV_ITEMS.forEach((item) => {
      router.prefetch(item.href);
    });
  }, [router]);

  const handleTabClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    resetTargetTabState(href);
    if (pathname.startsWith(href)) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[68px] bg-[#0C0C0F]/95 backdrop-blur-lg border-t border-[#1C1C20] flex items-center justify-around px-2 pb-safe">
      {NAV_ITEMS.map((item) => {
        const isActive = pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.name}
            href={item.href}
            prefetch={true}
            onClick={(e) => handleTabClick(e, item.href)}
            className={`flex flex-col items-center justify-center flex-1 py-1 px-2 rounded-xl transition-colors duration-150 ${
              isActive ? "text-[#C5C0FF]" : "text-[#918EA2] hover:text-[#E3E1EC]"
            }`}
          >
            <div
              className={`p-1 rounded-full transition-colors ${
                isActive ? "bg-[#C5C0FF]/15" : "bg-transparent"
              }`}
            >
              <Icon className="w-5 h-5" />
            </div>
            <span
              className={`text-[11px] font-medium tracking-tight mt-0.5 ${
                isActive ? "font-semibold text-[#C5C0FF]" : "text-[#918EA2]"
              }`}
            >
              {item.name}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
