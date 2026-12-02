"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/AppShell";

const APP_ROUTES = ["/tasks", "/lists", "/habits", "/analytics"];

export function PersistentAppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAppRoute = APP_ROUTES.some((route) => pathname?.startsWith(route));

  if (!isAppRoute) {
    return <>{children}</>;
  }

  return <AppShell>{children}</AppShell>;
}
