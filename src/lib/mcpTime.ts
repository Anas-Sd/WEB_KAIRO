import { Priority, RepeatType, Task, TaskDto, TaskSection } from "@/types";

export const IST_OFFSET_MS = 5 * 60 * 60 * 1000 + 30 * 60 * 1000; // +05:30 (19,800,000 ms)
const DAY_MS = 24 * 60 * 60 * 1000;

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MONTHS_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

const WEEKDAY_INDEX: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

export interface IstParts {
  year: number;
  month: number; // 0-11
  day: number; // 1-31
  weekday: number; // 0 (Sun) - 6 (Sat)
  hour: number;
  minute: number;
  second: number;
}

/** Shifts epoch millis into IST-as-UTC Date parts so behavior never depends on server timezone. */
export function getIstParts(epochMs: number): IstParts {
  const shifted = new Date(epochMs + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

/** Converts an IST wall-clock date/time into true UTC epoch milliseconds. */
export function makeIstMillis(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
): number {
  return Date.UTC(year, month, day, hour, minute, second, 0) - IST_OFFSET_MS;
}

export function istStartOfDayMillis(epochMs: number): number {
  const p = getIstParts(epochMs);
  return makeIstMillis(p.year, p.month, p.day, 0, 0, 0);
}

export function istNoonMillis(epochMs: number): number {
  const p = getIstParts(epochMs);
  return makeIstMillis(p.year, p.month, p.day, 12, 0, 0);
}

export function addIstDays(epochMs: number, deltaDays: number): number {
  const p = getIstParts(epochMs);
  return makeIstMillis(p.year, p.month, p.day + deltaDays, p.hour, p.minute, p.second);
}

export function formatIstDisplayDate(epochMs: number): string {
  const p = getIstParts(epochMs);
  return `${MONTHS_SHORT[p.month]} ${p.day}`;
}

export function formatIstIsoDate(epochMs: number): string {
  const p = getIstParts(epochMs);
  const mm = String(p.month + 1).padStart(2, "0");
  const dd = String(p.day).padStart(2, "0");
  return `${p.year}-${mm}-${dd}`;
}

export function formatIstDateTime(epochMs: number): string {
  const p = getIstParts(epochMs);
  const mm = String(p.month + 1).padStart(2, "0");
  const dd = String(p.day).padStart(2, "0");
  const hour12 = p.hour % 12 || 12;
  const ampm = p.hour >= 12 ? "PM" : "AM";
  const min = String(p.minute).padStart(2, "0");
  return `${p.year}-${mm}-${dd} ${hour12}:${min} ${ampm} IST`;
}

/** Parses user or stored time strings ("18:30", "6:30 PM", "9am", "09:00") into normalized 24h HH:mm. */
export function parseTimeInput(
  rawTime?: string | null
): { hour: number; minute: number; normalized24h: string; display12h: string } | null {
  if (!rawTime || !rawTime.trim()) return null;
  const clean = rawTime.trim();

  // Match 12h or 24h with minutes, e.g. "09:30", "9:30 pm", "21:05"
  const hmMatch = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (hmMatch) {
    let h = parseInt(hmMatch[1], 10);
    const m = parseInt(hmMatch[2], 10);
    const meridiem = hmMatch[3]?.toUpperCase();
    if (m < 0 || m > 59) return null;
    if (meridiem) {
      if (h < 1 || h > 12) return null;
      if (meridiem === "PM" && h < 12) h += 12;
      if (meridiem === "AM" && h === 12) h = 0;
    } else if (h < 0 || h > 23) {
      return null;
    }
    const hour12 = h % 12 || 12;
    const ampm = h >= 12 ? "PM" : "AM";
    return {
      hour: h,
      minute: m,
      normalized24h: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
      display12h: `${hour12}:${String(m).padStart(2, "0")} ${ampm}`,
    };
  }

  // Match hour-only with meridiem, e.g. "9am", "6 PM"
  const hOnly = clean.match(/^(\d{1,2})\s*(AM|PM)$/i);
  if (hOnly) {
    let h = parseInt(hOnly[1], 10);
    const meridiem = hOnly[2].toUpperCase();
    if (h < 1 || h > 12) return null;
    if (meridiem === "PM" && h < 12) h += 12;
    if (meridiem === "AM" && h === 12) h = 0;
    const hour12 = h % 12 || 12;
    return {
      hour: h,
      minute: 0,
      normalized24h: `${String(h).padStart(2, "0")}:00`,
      display12h: `${hour12}:00 ${meridiem}`,
    };
  }

  return null;
}

/** Parses natural or formatted date strings in IST, returning noon IST epoch millis (or null if strict & invalid). */
export function parseDueDateMillisIst(
  dueDateStr?: string | null,
  fallback = Date.now(),
  strict = false
): number | null {
  const raw = dueDateStr?.trim() || "";
  if (!raw) return strict ? null : fallback;

  const clean = raw.split(/ at /i)[0].split("@")[0].trim();
  if (!clean) return strict ? null : fallback;

  const nowParts = getIstParts(Date.now());
  const todayNoon = makeIstMillis(nowParts.year, nowParts.month, nowParts.day, 12, 0, 0);
  const lower = clean.toLowerCase();

  if (lower === "today") return todayNoon;
  if (lower === "tomorrow") return addIstDays(todayNoon, 1);
  if (lower === "yesterday") return addIstDays(todayNoon, -1);
  if (lower === "day after tomorrow") return addIstDays(todayNoon, 2);

  // YYYY-MM-DD or YYYY-M-D
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10) - 1;
    const d = parseInt(isoMatch[3], 10);
    if (m >= 0 && m <= 11 && d >= 1 && d <= 31) {
      return makeIstMillis(y, m, d, 12, 0, 0);
    }
  }

  // DD/MM/YYYY
  const dmySlash = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmySlash) {
    const d = parseInt(dmySlash[1], 10);
    const m = parseInt(dmySlash[2], 10) - 1;
    const y = parseInt(dmySlash[3], 10);
    if (m >= 0 && m <= 11 && d >= 1 && d <= 31) {
      return makeIstMillis(y, m, d, 12, 0, 0);
    }
  }

  // "MMM d", "MMM dd, yyyy", "d MMM", "d MMM yyyy"
  const mdyText = clean.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?$/i);
  if (mdyText) {
    const m = MONTHS_MAP[mdyText[1].toLowerCase()];
    const d = parseInt(mdyText[2], 10);
    const y = mdyText[3] ? parseInt(mdyText[3], 10) : nowParts.year;
    if (m !== undefined && d >= 1 && d <= 31) {
      return makeIstMillis(y, m, d, 12, 0, 0);
    }
  }

  const dmyText = clean.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:,?\s*(\d{4}))?$/i);
  if (dmyText) {
    const d = parseInt(dmyText[1], 10);
    const m = MONTHS_MAP[dmyText[2].toLowerCase()];
    const y = dmyText[3] ? parseInt(dmyText[3], 10) : nowParts.year;
    if (m !== undefined && d >= 1 && d <= 31) {
      return makeIstMillis(y, m, d, 12, 0, 0);
    }
  }

  // Weekday names e.g. "Monday", "next friday"
  for (const [name, targetWeekday] of Object.entries(WEEKDAY_INDEX)) {
    if (lower === name || lower === `next ${name}`) {
      let diff = targetWeekday - nowParts.weekday;
      if (diff <= 0) diff += 7;
      return addIstDays(todayNoon, diff);
    }
  }

  return strict ? null : fallback;
}

export function calculateTriggerMillisIst(
  dueDate: string,
  dueTime?: string | null,
  dueDateMillis?: number | null
): number | null {
  const baseMillis =
    dueDateMillis && dueDateMillis > 0
      ? dueDateMillis
      : parseDueDateMillisIst(dueDate, Date.now(), false) ?? Date.now();
  const p = getIstParts(baseMillis);
  const parsedTime = parseTimeInput(dueTime);
  const h = parsedTime ? parsedTime.hour : 9;
  const m = parsedTime ? parsedTime.minute : 0;
  return makeIstMillis(p.year, p.month, p.day, h, m, 0);
}

export function isDateMatchingRecurrenceIst(
  epochMs: number,
  repeatType?: string | null,
  repeatDays?: string | null,
  repeatDates?: string | null
): boolean {
  if (!repeatType || repeatType.toUpperCase() === "NONE") return false;
  const type = repeatType.toUpperCase();
  if (type === "EVERYDAY" || type === "DAILY") return true;

  const p = getIstParts(epochMs);
  const hasDays = type.includes("DAYS") || type.includes("BOTH");
  const hasDates = type.includes("DATES") || type.includes("BOTH");

  let daysMatch = false;
  if (hasDays && repeatDays && repeatDays.trim().length > 0) {
    const targets = new Set(
      repeatDays
        .split(",")
        .map((s) => WEEKDAY_INDEX[s.trim().toLowerCase()])
        .filter((v): v is number => v !== undefined)
    );
    daysMatch = targets.has(p.weekday);
  }

  let datesMatch = false;
  if (hasDates && repeatDates && repeatDates.trim().length > 0) {
    const rawList = repeatDates
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const entry of rawList) {
      if (/^\d+$/.test(entry)) {
        if (parseInt(entry, 10) === p.day) {
          datesMatch = true;
          break;
        }
      } else {
        const parsedMs = parseDueDateMillisIst(entry, 0, true);
        if (parsedMs !== null) {
          const ep = getIstParts(parsedMs);
          const hasYear = /\b20\d\d\b/.test(entry);
          if ((!hasYear || ep.year === p.year) && ep.month === p.month && ep.day === p.day) {
            datesMatch = true;
            break;
          }
        }
      }
    }
  }

  if (hasDays && hasDates) return daysMatch || datesMatch;
  if (hasDays) return daysMatch;
  if (hasDates) return datesMatch;
  return false;
}

export function calculateNextFutureTriggerMillisIst(
  dueTime?: string | null,
  repeatType?: RepeatType,
  repeatDays?: string | null,
  repeatDates?: string | null,
  now = Date.now()
): number | null {
  if (!repeatType || repeatType === "NONE") return null;
  const parsedTime = parseTimeInput(dueTime);
  const h = parsedTime ? parsedTime.hour : 9;
  const m = parsedTime ? parsedTime.minute : 0;

  const p = getIstParts(now);
  let candidate = makeIstMillis(p.year, p.month, p.day, h, m, 0);
  if (candidate <= now) {
    candidate = addIstDays(candidate, 1);
  }

  for (let i = 0; i <= 366; i++) {
    if (isDateMatchingRecurrenceIst(candidate, repeatType, repeatDays, repeatDates)) {
      return candidate;
    }
    candidate = addIstDays(candidate, 1);
  }
  return null;
}

export function calculateNextRepeatDueDateIst(
  currentDueDateMillis?: number | null,
  currentDueDateStr?: string | null,
  repeatType?: RepeatType,
  repeatDays?: string | null,
  repeatDates?: string | null,
  dueTime?: string | null,
  now = Date.now()
): { nextDueDate: string; nextDueDateMillis: number } | null {
  if (!repeatType || repeatType === "NONE") return null;

  const baseMillis =
    currentDueDateMillis && currentDueDateMillis > 0
      ? currentDueDateMillis
      : parseDueDateMillisIst(currentDueDateStr, now, false) ?? now;
  const parsedTime = parseTimeInput(dueTime);
  const h = parsedTime ? parsedTime.hour : 9;
  const m = parsedTime ? parsedTime.minute : 0;

  const baseParts = getIstParts(baseMillis);
  let candidate = makeIstMillis(baseParts.year, baseParts.month, baseParts.day, h, m, 0);

  if (candidate <= now) {
    const np = getIstParts(now);
    candidate = makeIstMillis(np.year, np.month, np.day, h, m, 0);
    if (candidate <= now) {
      candidate = addIstDays(candidate, 1);
    }
  } else {
    candidate = addIstDays(candidate, 1);
  }

  for (let i = 0; i <= 366; i++) {
    if (isDateMatchingRecurrenceIst(candidate, repeatType, repeatDays, repeatDates)) {
      return {
        nextDueDate: formatIstDisplayDate(candidate),
        nextDueDateMillis: istStartOfDayMillis(candidate),
      };
    }
    candidate = addIstDays(candidate, 1);
  }

  const fallback = addIstDays(baseMillis, 1);
  return {
    nextDueDate: formatIstDisplayDate(fallback),
    nextDueDateMillis: istStartOfDayMillis(fallback),
  };
}

export function determineTaskSectionIst(
  dueDateStr: string,
  dueDateMillis?: number | null,
  now = Date.now()
): "OVERDUE" | "TODAY" | "UPCOMING" {
  const todayStart = istStartOfDayMillis(now);
  const tomorrowStart = todayStart + DAY_MS;
  const dateMillis =
    dueDateMillis && dueDateMillis > 0
      ? dueDateMillis
      : parseDueDateMillisIst(dueDateStr, now, false) ?? now;
  if (dateMillis < todayStart) return "OVERDUE";
  if (dateMillis < tomorrowStart || dueDateStr.toLowerCase().includes("today")) return "TODAY";
  return "UPCOMING";
}

export function isTaskSnoozedIst(task: Task, now = Date.now()): boolean {
  return !task.isCompleted && !!task.snoozeUntilMillis && task.snoozeUntilMillis > now;
}

export function isTaskOverdueIst(task: Task, now = Date.now()): boolean {
  if (task.isCompleted || isTaskSnoozedIst(task, now)) return false;
  if (task.dueDate.toLowerCase().includes("yesterday")) return true;

  if (task.repeatType && task.repeatType.toUpperCase() !== "NONE") {
    const nextFuture = calculateNextFutureTriggerMillisIst(
      task.dueTime,
      task.repeatType,
      task.repeatDays,
      task.repeatDates,
      now
    );
    return nextFuture === null;
  }

  const trigger = calculateTriggerMillisIst(task.dueDate, task.dueTime, task.dueDateMillis);
  if (trigger && trigger < now) return true;

  const todayStart = istStartOfDayMillis(now);
  const dateMillis =
    task.dueDateMillis || parseDueDateMillisIst(task.dueDate, now, false) || now;
  return dateMillis < todayStart;
}

export function isTaskTodayIst(task: Task, now = Date.now()): boolean {
  if (task.isCompleted || isTaskSnoozedIst(task, now) || isTaskOverdueIst(task, now)) {
    return false;
  }
  if (task.dueDate.toLowerCase().includes("today")) return true;

  const todayStart = istStartOfDayMillis(now);
  const tomorrowStart = todayStart + DAY_MS;
  const dateMillis =
    task.dueDateMillis || parseDueDateMillisIst(task.dueDate, now, false) || now;

  if (task.repeatType && task.repeatType.toUpperCase() !== "NONE") {
    if (dateMillis >= todayStart) return dateMillis < tomorrowStart;
    return isDateMatchingRecurrenceIst(now, task.repeatType, task.repeatDays, task.repeatDates);
  }
  return dateMillis >= todayStart && dateMillis < tomorrowStart;
}

export function isTaskTomorrowIst(task: Task, now = Date.now()): boolean {
  if (
    task.isCompleted ||
    isTaskSnoozedIst(task, now) ||
    isTaskOverdueIst(task, now) ||
    isTaskTodayIst(task, now)
  ) {
    return false;
  }
  if (task.dueDate.toLowerCase().includes("tomorrow")) return true;

  const todayStart = istStartOfDayMillis(now);
  const tomorrowStart = todayStart + DAY_MS;
  const dayAfterStart = tomorrowStart + DAY_MS;
  const dateMillis =
    task.dueDateMillis || parseDueDateMillisIst(task.dueDate, now, false) || now;

  if (task.repeatType && task.repeatType.toUpperCase() !== "NONE") {
    if (dateMillis >= todayStart) {
      return dateMillis >= tomorrowStart && dateMillis < dayAfterStart;
    }
    const nextFuture = calculateNextFutureTriggerMillisIst(
      task.dueTime,
      task.repeatType,
      task.repeatDays,
      task.repeatDates,
      now
    );
    return nextFuture !== null && nextFuture >= tomorrowStart && nextFuture < dayAfterStart;
  }
  return dateMillis >= tomorrowStart && dateMillis < dayAfterStart;
}

export function categorizeTaskIst(task: Task, now = Date.now()): TaskSection {
  if (task.isCompleted) return "COMPLETED";
  if (isTaskSnoozedIst(task, now)) return "SNOOZED";
  if (isTaskOverdueIst(task, now)) return "OVERDUE";
  if (isTaskTodayIst(task, now)) return "TODAY";
  if (isTaskTomorrowIst(task, now)) return "TOMORROW";
  return "UPCOMING";
}

export function getTaskAlarmTargetMillisIst(task: Task, now = Date.now()): number | null {
  if (task.isCompleted) return null;
  if (task.snoozeUntilMillis && task.snoozeUntilMillis > now) {
    return task.snoozeUntilMillis;
  }
  const trigger = calculateTriggerMillisIst(task.dueDate, task.dueTime, task.dueDateMillis);
  if (trigger && trigger > now) {
    return trigger;
  }
  if (task.repeatType && task.repeatType !== "NONE") {
    const nextFuture = calculateNextFutureTriggerMillisIst(
      task.dueTime,
      task.repeatType,
      task.repeatDays,
      task.repeatDates,
      now
    );
    if (nextFuture && nextFuture > now) return nextFuture;
  }
  return null;
}

export function getNextUpcomingAlarmIst(
  tasks: Task[],
  now = Date.now()
): { task: Task; triggerMillis: number } | null {
  let closest: { task: Task; triggerMillis: number } | null = null;
  for (const t of tasks) {
    const target = getTaskAlarmTargetMillisIst(t, now);
    if (target && (!closest || target < closest.triggerMillis)) {
      closest = { task: t, triggerMillis: target };
    }
  }
  return closest;
}

export function formatRemainingTimeIst(targetMillis: number, now = Date.now()): string | null {
  const diffMs = targetMillis - now;
  if (diffMs <= 0) return null;
  const totalMinutes = Math.floor((diffMs + 59999) / 60000);
  if (totalMinutes < 60) {
    return `${Math.max(1, totalMinutes)} min`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const remainingMins = totalMinutes % 60;
  if (totalHours < 24) {
    const hrUnit = totalHours === 1 ? "hr" : "hrs";
    return remainingMins > 0 ? `${totalHours} ${hrUnit} : ${remainingMins} min` : `${totalHours} ${hrUnit}`;
  }
  const days = Math.floor(totalHours / 24);
  const remainingHours = totalHours % 24;
  const dayUnit = days === 1 ? "day" : "days";
  const hrUnit = remainingHours === 1 ? "hr" : "hrs";
  return remainingHours > 0
    ? `${days} ${dayUnit} : ${remainingHours} ${hrUnit}`
    : `${days} ${dayUnit}`;
}

export function isTaskOnDateIst(task: Task, targetDateMillis: number): boolean {
  const dayStart = istStartOfDayMillis(targetDateMillis);
  const dayEnd = dayStart + DAY_MS;

  if (task.snoozeUntilMillis && task.snoozeUntilMillis >= dayStart && task.snoozeUntilMillis < dayEnd) {
    return true;
  }

  const storedMillis =
    task.dueDateMillis && task.dueDateMillis > 0
      ? task.dueDateMillis
      : parseDueDateMillisIst(task.dueDate, 0, true);

  if (storedMillis !== null && storedMillis >= dayStart && storedMillis < dayEnd) {
    return true;
  }

  if (
    !task.isCompleted &&
    task.repeatType &&
    task.repeatType !== "NONE" &&
    dayStart >= istStartOfDayMillis(Date.now())
  ) {
    return isDateMatchingRecurrenceIst(
      istNoonMillis(targetDateMillis),
      task.repeatType,
      task.repeatDays,
      task.repeatDates
    );
  }

  return false;
}

export function formatPriorityLabel(priority?: Priority): string {
  return priority || "LOW";
}

export function getTaskSortMillisIst(task: Task): number {
  const baseMillis =
    task.dueDateMillis && task.dueDateMillis > 0
      ? task.dueDateMillis
      : parseDueDateMillisIst(task.dueDate, task.createdAt || Date.now(), false) ?? Date.now();
  const p = getIstParts(baseMillis);
  const parsedTime = parseTimeInput(task.dueTime);
  if (parsedTime) {
    return makeIstMillis(p.year, p.month, p.day, parsedTime.hour, parsedTime.minute, 0);
  }
  return makeIstMillis(p.year, p.month, p.day, 23, 59, 59);
}

export function describeRecurrence(task: Task): string {
  if (!task.repeatType || task.repeatType === "NONE") return "Does not repeat (One-time)";
  const t = task.repeatType.toUpperCase();
  if (t === "DAYS") return `Repeats on weekdays: ${task.repeatDays || "Everyday"}`;
  if (t === "DATES") return `Repeats on dates: ${task.repeatDates || ""}`;
  if (t === "MONTHLY_DATES") return `Repeats monthly on day(s): ${task.repeatDates || ""}`;
  if (t === "BOTH") return `Repeats on weekdays (${task.repeatDays || ""}) & dates (${task.repeatDates || ""})`;
  if (t === "BOTH_MONTHLY") {
    return `Repeats on weekdays (${task.repeatDays || ""}) & monthly day(s) (${task.repeatDates || ""})`;
  }
  return `Repeats (${task.repeatType})`;
}

export function toDbTaskSection(section: TaskSection | string | null | undefined): Task["section"] {
  if (section === "OVERDUE" || section === "TODAY" || section === "UPCOMING" || section === "COMPLETED") {
    return section;
  }
  if (section === "TOMORROW") return "UPCOMING";
  return "TODAY";
}

export function mapDtoToTask(dto: TaskDto, parseNotesFn: (raw?: string | null) => { notes: string | null; images: string[] }): Task {
  const { notes, images } = parseNotesFn(dto.notes);
  return {
    id: dto.id,
    title: dto.title,
    notes,
    priority: (dto.priority as Priority) || "LOW",
    dueDate: dto.due_date || "Today",
    dueDateMillis: dto.due_date_millis ?? null,
    dueTime: dto.due_time ?? null,
    location: dto.location ?? null,
    attachmentName: dto.attachment_name ?? null,
    attachmentUri: dto.attachment_uri ?? null,
    images,
    isCompleted: dto.is_completed ?? false,
    section: toDbTaskSection(dto.section),
    createdAt: dto.created_at ?? Date.now(),
    updatedAt: dto.updated_at ?? Date.now(),
    completedAt: dto.completed_at ?? null,
    alarmToneUri: dto.alarm_tone_uri ?? null,
    alarmToneTitle: dto.alarm_tone_title ?? "Default Alarm Tone",
    repeatType: (dto.repeat_type as RepeatType) ?? null,
    repeatDays: dto.repeat_days ?? null,
    repeatDates: dto.repeat_dates ?? null,
    parentId: dto.parent_id ?? null,
    position: dto.position ?? 0,
    latitude: dto.latitude ?? null,
    longitude: dto.longitude ?? null,
    locationRadius: dto.radius_meters ?? 500,
    snoozeUntilMillis: dto.snooze_until_millis ?? null,
    userCode: dto.user_code ?? null,
  };
}
