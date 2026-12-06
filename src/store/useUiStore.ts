import { create } from "zustand";

interface UiState {
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  openSettings: () => void;
  calendarOpen: boolean;
  setCalendarOpen: (open: boolean) => void;
  openCalendar: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  settingsOpen: false,
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  openSettings: () => set({ settingsOpen: true }),
  calendarOpen: false,
  setCalendarOpen: (open) => set({ calendarOpen: open }),
  openCalendar: () => set({ calendarOpen: true }),
}));
