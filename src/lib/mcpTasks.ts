import crypto from "node:crypto";
import { Priority, RepeatType, Task, TaskDto, TaskSection } from "@/types";
import { getServerSupabase } from "@/lib/mcpOAuth";
import { dispatchAndroidAlarmWakeup } from "@/lib/mcpFcm";
import {
  addIstDays,
  calculateNextRepeatDueDateIst,
  categorizeTaskIst,
  describeRecurrence,
  determineTaskSectionIst,
  formatIstDateTime,
  formatIstDisplayDate,
  formatIstIsoDate,
  formatRemainingTimeIst,
  getIstParts,
  getNextUpcomingAlarmIst,
  getTaskAlarmTargetMillisIst,
  getTaskSortMillisIst,
  isTaskOnDateIst,
  istStartOfDayMillis,
  makeIstMillis,
  mapDtoToTask,
  parseDueDateMillisIst,
  parseTimeInput,
  toDbTaskSection,
} from "@/lib/mcpTime";

const TASK_IMAGES_MARKER = "\n__IMAGES__:";

export function parseTaskNotesAndImages(rawNotes: string | null | undefined): {
  notes: string | null;
  images: string[];
} {
  if (!rawNotes) return { notes: null, images: [] };
  const idx = rawNotes.indexOf(TASK_IMAGES_MARKER);
  if (idx !== -1) {
    const cleanNotes = rawNotes.slice(0, idx).trim() || null;
    const jsonStr = rawNotes.slice(idx + TASK_IMAGES_MARKER.length).trim();
    let images: string[] = [];
    try {
      images = JSON.parse(jsonStr).filter((x: unknown) => typeof x === "string");
    } catch {}
    return { notes: cleanNotes, images };
  }
  if (rawNotes.startsWith("__IMAGES__:")) {
    const jsonStr = rawNotes.slice("__IMAGES__:".length).trim();
    let images: string[] = [];
    try {
      images = JSON.parse(jsonStr).filter((x: unknown) => typeof x === "string");
    } catch {}
    return { notes: null, images };
  }
  return { notes: rawNotes, images: [] };
}

export function serializeTaskNotesAndImages(
  notes: string | null | undefined,
  images?: string[] | null
): string | null {
  const cleanNotes = notes?.trim() || null;
  if (!images || images.length === 0) return cleanNotes;
  return (cleanNotes ? cleanNotes + TASK_IMAGES_MARKER : "__IMAGES__:") + JSON.stringify(images);
}

function taskToDto(task: Task, userCode: string): TaskDto {
  return {
    id: task.id,
    user_code: userCode,
    title: task.title,
    notes: serializeTaskNotesAndImages(task.notes, task.images),
    priority: task.priority,
    due_date: task.dueDate,
    due_date_millis: task.dueDateMillis,
    due_time: task.dueTime,
    location: task.location,
    attachment_name: task.attachmentName,
    attachment_uri: task.attachmentUri,
    is_completed: task.isCompleted,
    section: task.section,
    created_at: task.createdAt,
    updated_at: task.updatedAt,
    completed_at: task.completedAt,
    alarm_tone_uri: task.alarmToneUri,
    alarm_tone_title: task.alarmToneTitle,
    repeat_type: task.repeatType,
    repeat_days: task.repeatDays,
    repeat_dates: task.repeatDates,
    parent_id: task.parentId,
    position: task.position,
    latitude: task.latitude,
    longitude: task.longitude,
    radius_meters: task.locationRadius,
  };
}

function snoozeStoreRowId(userCode: string): string {
  return `sys_mcp_snoozes_${userCode}`;
}

async function updateSnoozeOverrides(
  userCode: string,
  updates: Record<string, number | null>
): Promise<void> {
  const db = getServerSupabase();
  const rowId = snoozeStoreRowId(userCode);
  const { data } = await db
    .from("tasks")
    .select("notes")
    .eq("id", rowId)
    .eq("user_code", userCode)
    .maybeSingle();

  let current: Record<string, number> = {};
  if (data?.notes) {
    try {
      const parsed = JSON.parse(data.notes) as Record<string, number>;
      if (parsed && typeof parsed === "object") current = parsed;
    } catch {}
  }

  let changed = false;
  for (const [taskId, until] of Object.entries(updates)) {
    if (until === null) {
      if (taskId in current) {
        delete current[taskId];
        changed = true;
      }
    } else {
      current[taskId] = until;
      changed = true;
    }
  }

  // Prune expired entries while writing
  const now = Date.now();
  for (const [k, v] of Object.entries(current)) {
    if (typeof v !== "number" || v <= now) {
      delete current[k];
      changed = true;
    }
  }

  if (!changed && !data) return;
  if (Object.keys(current).length === 0) {
    if (data) {
      await db.from("tasks").delete().eq("id", rowId).eq("user_code", userCode);
    }
    return;
  }

  await db.from("tasks").upsert(
    {
      id: rowId,
      user_code: userCode,
      title: "__SYSTEM_MCP_SNOOZES__",
      notes: JSON.stringify(current),
      due_date: "2099-01-01",
      due_time: "12:00",
      section: "TODAY",
      is_completed: false,
      created_at: now,
      updated_at: now,
    },
    { onConflict: "id" }
  );
}

export async function loadUserTasksAndSnapshots(userCode: string): Promise<{
  tasks: Task[];
  snapshots: Task[];
}> {
  const db = getServerSupabase();
  const { data, error } = await db
    .from("tasks")
    .select("*")
    .eq("user_code", userCode)
    .order("position", { ascending: true });

  if (error) {
    throw new Error(`Failed to fetch tasks: ${error.message}`);
  }

  const rows = (data || []) as TaskDto[];
  let snoozeMap: Record<string, number> = {};
  const snoozeRow = rows.find(
    (r) => r.id === snoozeStoreRowId(userCode) && r.title === "__SYSTEM_MCP_SNOOZES__"
  );
  if (snoozeRow?.notes) {
    try {
      const parsed = JSON.parse(snoozeRow.notes) as Record<string, number>;
      if (parsed && typeof parsed === "object") snoozeMap = parsed;
    } catch {}
  }

  const now = Date.now();
  const all = rows
    .filter((row: TaskDto) => !row.id.startsWith("sys_") && row.title !== "__SYSTEM_RECENT_TONES__")
    .map((dto: TaskDto) => {
      const mapped = mapDtoToTask(dto, parseTaskNotesAndImages);
      const override = snoozeMap[mapped.id];
      if (!mapped.snoozeUntilMillis && typeof override === "number" && override > now) {
        mapped.snoozeUntilMillis = override;
      }
      return mapped;
    });

  return {
    tasks: all.filter((t) => !t.id.startsWith("snapshot_")),
    snapshots: all.filter((t) => t.id.startsWith("snapshot_")),
  };
}

export interface AvailableAlarmTone {
  title: string;
  subtitle: string;
  uriString: string | null;
}

export async function loadAvailableAlarmTones(
  userCode: string,
  existingTasks?: Task[]
): Promise<AvailableAlarmTone[]> {
  const tones: AvailableAlarmTone[] = [
    { title: "Default Alarm Tone", subtitle: "System default alarm", uriString: null },
    { title: "None", subtitle: "Silent", uriString: "NONE" },
  ];
  const seenTitles = new Set<string>(tones.map((t) => t.title.toLowerCase()));
  const seenUris = new Set<string>();

  const db = getServerSupabase();
  const { data: sysRow } = await db
    .from("tasks")
    .select("notes")
    .eq("id", `sys_kairo_tones_${userCode}`)
    .eq("user_code", userCode)
    .maybeSingle();

  if (sysRow?.notes) {
    try {
      const parsed = JSON.parse(sysRow.notes) as Array<{
        title?: string;
        subtitle?: string;
        uriString?: string;
      }>;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const title = item.title?.trim();
          const uri = item.uriString?.trim() || null;
          if (!title) continue;
          const lower = title.toLowerCase();
          if (!seenTitles.has(lower) || (uri && !seenUris.has(uri))) {
            seenTitles.add(lower);
            if (uri) seenUris.add(uri);
            tones.push({
              title,
              subtitle: item.subtitle?.trim() || "Custom Audio",
              uriString: uri,
            });
          }
        }
      }
    } catch {}
  }

  for (const t of existingTasks || []) {
    const title = t.alarmToneTitle?.trim();
    const uri = t.alarmToneUri?.trim() || null;
    if (!title || !uri || uri === "NONE") continue;
    if (!seenTitles.has(title.toLowerCase()) && !seenUris.has(uri)) {
      seenTitles.add(title.toLowerCase());
      seenUris.add(uri);
      tones.push({ title, subtitle: "Used in task", uriString: uri });
    }
  }

  return tones;
}

function normalizeToneToken(value: string): string {
  return value.toLowerCase().replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export async function resolveAlarmTone(
  userCode: string,
  requestedTone?: string | null,
  existingTasks?: Task[]
): Promise<{ title: string; uri: string | null }> {
  const raw = requestedTone?.trim();
  if (!raw) {
    return { title: "Default Alarm Tone", uri: null };
  }
  const lower = raw.toLowerCase();
  if (lower === "default" || lower === "default alarm tone" || lower === "system default") {
    return { title: "Default Alarm Tone", uri: null };
  }
  if (lower === "none" || lower === "silent" || lower === "mute") {
    return { title: "None", uri: "NONE" };
  }

  const available = await loadAvailableAlarmTones(userCode, existingTasks);
  const reqNorm = normalizeToneToken(raw);

  // 1. Exact title match
  for (const t of available) {
    if (t.title.toLowerCase() === lower || normalizeToneToken(t.title) === reqNorm) {
      return { title: t.title, uri: t.uriString };
    }
  }

  // 2. Substring / token overlap match (e.g. "Loudest Alarm" -> "loudest_alarm.mp3")
  const reqWords = reqNorm.split(" ").filter(Boolean);
  let bestTone: AvailableAlarmTone | null = null;
  let bestScore = 0;
  for (const t of available) {
    if (!t.uriString) continue;
    const candNorm = normalizeToneToken(t.title);
    if (candNorm.includes(reqNorm) || reqNorm.includes(candNorm)) {
      return { title: t.title, uri: t.uriString };
    }
    const candWords = new Set(candNorm.split(" ").filter(Boolean));
    let overlap = 0;
    for (const w of reqWords) {
      if (candWords.has(w)) overlap++;
    }
    const score = reqWords.length > 0 ? overlap / reqWords.length : 0;
    if (score > bestScore) {
      bestScore = score;
      bestTone = t;
    }
  }

  if (bestTone && bestScore >= 0.5) {
    return { title: bestTone.title, uri: bestTone.uriString };
  }

  return { title: raw, uri: null };
}

export async function mcpListAlarmTones(userCode: string) {
  const { tasks } = await loadUserTasksAndSnapshots(userCode);
  const tones = await loadAvailableAlarmTones(userCode, tasks);
  return {
    ok: true,
    totalTones: tones.length,
    tones: tones.map((t) => ({
      title: t.title,
      subtitle: t.subtitle,
      hasCustomUri: !!t.uriString && t.uriString !== "NONE",
    })),
  };
}

export interface TaskFilterParams {
  section?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
  priority?: string;
  query?: string;
}

export function serializeTaskSummary(task: Task, now = Date.now()) {
  const effectiveSection = categorizeTaskIst(task, now);
  const dueMs =
    task.dueDateMillis && task.dueDateMillis > 0
      ? task.dueDateMillis
      : parseDueDateMillisIst(task.dueDate, task.createdAt, false) ?? task.createdAt;
  const parsedTime = parseTimeInput(task.dueTime);
  const nextAlarmMs = getTaskAlarmTargetMillisIst(task, now);

  return {
    id: task.id,
    title: task.title,
    status: task.isCompleted
      ? "COMPLETED"
      : effectiveSection === "SNOOZED"
      ? "SNOOZED"
      : "ACTIVE",
    section: effectiveSection,
    priority: task.priority,
    dueDate: task.dueDate,
    dueDateIso: formatIstIsoDate(dueMs),
    dueTime: parsedTime ? parsedTime.display12h : task.dueTime || null,
    dueTime24h: parsedTime ? parsedTime.normalized24h : task.dueTime || null,
    repeating: !!task.repeatType && task.repeatType !== "NONE",
    repeatSummary: describeRecurrence(task),
    alarmToneTitle: task.alarmToneTitle || "Default Alarm Tone",
    notes: task.notes,
    location: task.location,
    snoozeUntilIst: task.snoozeUntilMillis ? formatIstDateTime(task.snoozeUntilMillis) : null,
    nextAlarmIst: nextAlarmMs ? formatIstDateTime(nextAlarmMs) : null,
    remainingUntilAlarm: nextAlarmMs ? formatRemainingTimeIst(nextAlarmMs, now) : null,
  };
}

export function filterTasksByCriteria(
  tasks: Task[],
  filters: TaskFilterParams,
  now = Date.now()
): { tasks: Task[]; sectionCounts: Record<TaskSection, number> } {
  const sectionCounts: Record<TaskSection, number> = {
    OVERDUE: 0,
    SNOOZED: 0,
    TODAY: 0,
    TOMORROW: 0,
    UPCOMING: 0,
    COMPLETED: 0,
  };

  for (const t of tasks) {
    sectionCounts[categorizeTaskIst(t, now)]++;
  }

  let list = [...tasks];

  if (filters.section && filters.section.toUpperCase() !== "ALL") {
    const targetSec = filters.section.toUpperCase() as TaskSection;
    list = list.filter((t) => categorizeTaskIst(t, now) === targetSec);
  }

  if (filters.date && filters.date.trim()) {
    const targetMs = parseDueDateMillisIst(filters.date.trim(), 0, true);
    if (targetMs === null) {
      throw new Error(
        `Could not parse date "${filters.date}". Use YYYY-MM-DD (e.g. 2026-12-28), "Today", "Tomorrow", or "Dec 28".`
      );
    }
    list = list.filter((t) => isTaskOnDateIst(t, targetMs));
  }

  if (filters.startDate || filters.endDate) {
    const startMs = filters.startDate
      ? parseDueDateMillisIst(filters.startDate, 0, true)
      : 0;
    const endRawMs = filters.endDate
      ? parseDueDateMillisIst(filters.endDate, 0, true)
      : Number.MAX_SAFE_INTEGER;
    if (filters.startDate && startMs === null) {
      throw new Error(`Invalid start_date "${filters.startDate}". Use YYYY-MM-DD.`);
    }
    if (filters.endDate && endRawMs === null) {
      throw new Error(`Invalid end_date "${filters.endDate}". Use YYYY-MM-DD.`);
    }
    const minDay = startMs ? istStartOfDayMillis(startMs) : 0;
    const maxDayEnd =
      endRawMs !== null && endRawMs < Number.MAX_SAFE_INTEGER
        ? istStartOfDayMillis(endRawMs) + 24 * 60 * 60 * 1000 - 1
        : Number.MAX_SAFE_INTEGER;

    list = list.filter((t) => {
      const ms =
        t.dueDateMillis && t.dueDateMillis > 0
          ? t.dueDateMillis
          : parseDueDateMillisIst(t.dueDate, t.createdAt, false) ?? t.createdAt;
      return ms >= minDay && ms <= maxDayEnd;
    });
  }

  if (filters.priority && filters.priority.toUpperCase() !== "ALL") {
    const p = filters.priority.toUpperCase();
    list = list.filter((t) => t.priority === p);
  }

  if (filters.query && filters.query.trim()) {
    const q = filters.query.trim().toLowerCase();
    list = list.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.notes && t.notes.toLowerCase().includes(q)) ||
        (t.location && t.location.toLowerCase().includes(q))
    );
  }

  list.sort((a, b) => {
    const sa = categorizeTaskIst(a, now);
    const sb = categorizeTaskIst(b, now);
    if (sa === "COMPLETED" && sb === "COMPLETED") {
      return (b.completedAt || 0) - (a.completedAt || 0);
    }
    return getTaskSortMillisIst(a) - getTaskSortMillisIst(b) || a.position - b.position;
  });

  return { tasks: list, sectionCounts };
}

function resolveSingleTask(
  tasks: Task[],
  taskId?: string,
  title?: string
): { task?: Task; error?: string; candidates?: { id: string; title: string; dueDate: string }[] } {
  if (taskId && taskId.trim()) {
    const found = tasks.find((t) => t.id === taskId.trim());
    if (!found) return { error: `No task found with id "${taskId}".` };
    return { task: found };
  }
  if (!title || !title.trim()) {
    return { error: "Provide either task_id or title." };
  }
  const q = title.trim().toLowerCase();
  const exact = tasks.filter((t) => t.title.trim().toLowerCase() === q);
  if (exact.length === 1) return { task: exact[0] };
  if (exact.length > 1) {
    return {
      error: `Multiple tasks match exact title "${title}". Specify task_id to disambiguate.`,
      candidates: exact.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate })),
    };
  }
  const partial = tasks.filter((t) => t.title.toLowerCase().includes(q));
  if (partial.length === 1) return { task: partial[0] };
  if (partial.length > 1) {
    return {
      error: `Multiple tasks match "${title}". Specify exact title or task_id.`,
      candidates: partial.map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate })),
    };
  }
  return { error: `No task found matching "${title}".` };
}

function resolveMultipleTasks(
  tasks: Task[],
  taskIds?: string[],
  titles?: string[]
): {
  matched: Task[];
  notFound: string[];
  ambiguous: { query: string; candidates: { id: string; title: string; dueDate: string }[] }[];
} {
  const matchedMap = new Map<string, Task>();
  const notFound: string[] = [];
  const ambiguous: { query: string; candidates: { id: string; title: string; dueDate: string }[] }[] =
    [];

  for (const rawId of taskIds || []) {
    const id = rawId.trim();
    if (!id) continue;
    const found = tasks.find((t) => t.id === id);
    if (found) matchedMap.set(found.id, found);
    else notFound.push(id);
  }

  for (const rawTitle of titles || []) {
    const t = rawTitle.trim();
    if (!t) continue;
    const res = resolveSingleTask(tasks, undefined, t);
    if (res.task) {
      matchedMap.set(res.task.id, res.task);
    } else if (res.candidates) {
      ambiguous.push({ query: t, candidates: res.candidates });
    } else {
      notFound.push(t);
    }
  }

  return { matched: Array.from(matchedMap.values()), notFound, ambiguous };
}

function getDescendantIds(taskId: string, allTasks: Task[]): Set<string> {
  const result = new Set<string>();
  const queue = [taskId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const t of allTasks) {
      if (t.parentId === curr && !result.has(t.id)) {
        result.add(t.id);
        queue.push(t.id);
      }
    }
  }
  return result;
}

function getAncestorIds(taskId: string, allTasks: Task[]): string[] {
  const byId = new Map(allTasks.map((t) => [t.id, t]));
  const ancestors: string[] = [];
  let curr = byId.get(taskId)?.parentId;
  const visited = new Set<string>([taskId]);
  while (curr && !visited.has(curr)) {
    visited.add(curr);
    ancestors.push(curr);
    curr = byId.get(curr)?.parentId;
  }
  return ancestors;
}

// ==========================================
// MCP TOOL HANDLERS (PHASE 1 — TASKS TAB)
// ==========================================

export async function mcpListTasks(userCode: string, args: TaskFilterParams) {
  const now = Date.now();
  const { tasks } = await loadUserTasksAndSnapshots(userCode);
  const { tasks: filtered, sectionCounts } = filterTasksByCriteria(tasks, args, now);

  return {
    timezone: "Asia/Kolkata (IST)",
    currentTimeIst: formatIstDateTime(now),
    totalMatching: filtered.length,
    sectionCounts,
    tasks: filtered.map((t) => serializeTaskSummary(t, now)),
  };
}

export async function mcpGetNextAlarm(userCode: string) {
  const now = Date.now();
  const { tasks } = await loadUserTasksAndSnapshots(userCode);
  const closest = getNextUpcomingAlarmIst(tasks, now);

  if (!closest) {
    return {
      timezone: "Asia/Kolkata (IST)",
      currentTimeIst: formatIstDateTime(now),
      hasUpcomingAlarm: false,
      message: "No upcoming alarms scheduled.",
    };
  }

  const upcomingList = tasks
    .map((t) => ({ task: t, triggerMillis: getTaskAlarmTargetMillisIst(t, now) }))
    .filter((x): x is { task: Task; triggerMillis: number } => x.triggerMillis !== null)
    .sort((a, b) => a.triggerMillis - b.triggerMillis)
    .slice(0, 5)
    .map((x) => ({
      id: x.task.id,
      title: x.task.title,
      priority: x.task.priority,
      alarmToneTitle: x.task.alarmToneTitle || "Default Alarm Tone",
      triggerTimeIst: formatIstDateTime(x.triggerMillis),
      remainingTime: formatRemainingTimeIst(x.triggerMillis, now),
      isSnoozed: !!x.task.snoozeUntilMillis && x.task.snoozeUntilMillis > now,
    }));

  return {
    timezone: "Asia/Kolkata (IST)",
    currentTimeIst: formatIstDateTime(now),
    hasUpcomingAlarm: true,
    nextAlarm: upcomingList[0],
    followingAlarms: upcomingList.slice(1),
  };
}

export async function mcpGetTaskDetails(
  userCode: string,
  args: { task_id?: string; title?: string }
) {
  const now = Date.now();
  const { tasks, snapshots } = await loadUserTasksAndSnapshots(userCode);
  const resolved = resolveSingleTask(tasks, args.task_id, args.title);

  if (!resolved.task) {
    return { ok: false, error: resolved.error, candidates: resolved.candidates };
  }

  const task = resolved.task;
  const taskSnapshots = snapshots
    .filter((s) => s.id.startsWith(`snapshot_${task.id}_`))
    .sort((a, b) => (b.dueDateMillis || b.createdAt) - (a.dueDateMillis || a.createdAt));

  let completedCount = 0;
  let missedCount = 0;
  const history = taskSnapshots.map((s) => {
    if (s.isCompleted) completedCount++;
    else missedCount++;
    const ms = s.dueDateMillis || s.createdAt;
    return {
      snapshotId: s.id,
      date: s.dueDate,
      dateIso: formatIstIsoDate(ms),
      time: s.dueTime,
      status: s.isCompleted ? "COMPLETED" : "MISSED",
      completedAtIst: s.completedAt ? formatIstDateTime(s.completedAt) : null,
      notes: s.notes,
    };
  });

  const nextRepeat =
    task.repeatType && task.repeatType !== "NONE"
      ? calculateNextRepeatDueDateIst(
          task.dueDateMillis,
          task.dueDate,
          task.repeatType,
          task.repeatDays,
          task.repeatDates,
          task.dueTime,
          now
        )
      : null;

  return {
    ok: true,
    timezone: "Asia/Kolkata (IST)",
    task: {
      ...serializeTaskSummary(task, now),
      repeatType: task.repeatType || "NONE",
      repeatDays: task.repeatDays,
      repeatDates: task.repeatDates,
      nextRecurrenceAfterCurrent: nextRepeat ? nextRepeat.nextDueDate : null,
      imagesCount: task.images?.length || 0,
      attachmentName: task.attachmentName,
      createdAtIst: formatIstDateTime(task.createdAt),
      updatedAtIst: formatIstDateTime(task.updatedAt),
      completedAtIst: task.completedAt ? formatIstDateTime(task.completedAt) : null,
    },
    recurrenceHistory: {
      totalRecords: history.length,
      completedCount,
      missedCount,
      records: history,
    },
  };
}

export async function mcpCreateTask(
  userCode: string,
  args: {
    title?: string;
    due_date?: string;
    due_time?: string;
    notes?: string;
    priority?: string;
    repeat_type?: string;
    repeat_days?: string;
    repeat_dates?: string;
    alarm_tone_title?: string;
    location?: string;
  }
) {
  const title = args.title?.trim();
  const rawDate = args.due_date?.trim();
  const rawTime = args.due_time?.trim();

  if (!title || !rawDate || !rawTime) {
    return {
      ok: false,
      error:
        "Missing mandatory fields. Creating a task requires title, due_date (e.g. '2026-12-28', 'Today', 'Tomorrow'), and due_time (e.g. '18:30' or '6:30 PM').",
    };
  }

  const parsedDateMs = parseDueDateMillisIst(rawDate, 0, true);
  if (parsedDateMs === null) {
    return {
      ok: false,
      error: `Invalid due_date "${rawDate}". Use YYYY-MM-DD, "Today", "Tomorrow", or "MMM d".`,
    };
  }

  const parsedTime = parseTimeInput(rawTime);
  if (!parsedTime) {
    return {
      ok: false,
      error: `Invalid due_time "${rawTime}". Use HH:mm (e.g. "18:30") or h:mm AM/PM (e.g. "6:30 PM").`,
    };
  }

  const now = Date.now();
  const dueDateMillis = istStartOfDayMillis(parsedDateMs);
  const dueDate = formatIstDisplayDate(dueDateMillis);
  const validPriorities = new Set(["LOW", "MEDIUM", "HIGH", "URGENT"]);
  const priority =
    args.priority && validPriorities.has(args.priority.toUpperCase())
      ? (args.priority.toUpperCase() as Priority)
      : "LOW";

  const validRepeats = new Set([
    "NONE",
    "DAYS",
    "DATES",
    "BOTH",
    "MONTHLY_DATES",
    "BOTH_MONTHLY",
  ]);
  const repeatType: RepeatType =
    args.repeat_type && validRepeats.has(args.repeat_type.toUpperCase())
      ? args.repeat_type.toUpperCase() === "NONE"
        ? null
        : (args.repeat_type.toUpperCase() as RepeatType)
      : null;

  const { tasks } = await loadUserTasksAndSnapshots(userCode);
  const section = determineTaskSectionIst(dueDate, dueDateMillis, now);
  const resolvedTone = await resolveAlarmTone(userCode, args.alarm_tone_title, tasks);

  const newTask: Task = {
    id: crypto.randomUUID(),
    title,
    notes: args.notes?.trim() || null,
    priority,
    dueDate,
    dueDateMillis,
    dueTime: parsedTime.normalized24h,
    location: args.location?.trim() || null,
    attachmentName: null,
    attachmentUri: null,
    images: [],
    isCompleted: false,
    section,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    alarmToneUri: resolvedTone.uri,
    alarmToneTitle: resolvedTone.title,
    repeatType,
    repeatDays: args.repeat_days?.trim() || null,
    repeatDates: args.repeat_dates?.trim() || null,
    parentId: null,
    position: tasks.length,
    latitude: null,
    longitude: null,
    locationRadius: 500,
    snoozeUntilMillis: null,
    userCode,
  };

  const db = getServerSupabase();
  const { error } = await db.from("tasks").insert(taskToDto(newTask, userCode));
  if (error) {
    throw new Error(`Failed to create task: ${error.message}`);
  }

  const phoneWakeup = await dispatchAndroidAlarmWakeup(userCode, {
    action: "SYNC_AND_SCHEDULE",
    task: newTask,
  });

  return {
    ok: true,
    message: `Task "${newTask.title}" scheduled for ${dueDate} at ${parsedTime.display12h} IST.`,
    task: serializeTaskSummary(newTask, now),
    phoneWakeup,
  };
}

export async function mcpUpdateTask(
  userCode: string,
  args: {
    task_id?: string;
    match_title?: string;
    title?: string;
    due_date?: string;
    due_time?: string;
    notes?: string;
    priority?: string;
    repeat_type?: string;
    repeat_days?: string | null;
    repeat_dates?: string | null;
    alarm_tone_title?: string;
    location?: string | null;
  }
) {
  const now = Date.now();
  const { tasks } = await loadUserTasksAndSnapshots(userCode);
  const resolved = resolveSingleTask(tasks, args.task_id, args.match_title);
  if (!resolved.task) {
    return { ok: false, error: resolved.error, candidates: resolved.candidates };
  }

  const existing = resolved.task;
  let dueDate = existing.dueDate;
  let dueDateMillis = existing.dueDateMillis;
  let dueTime = existing.dueTime;

  if (args.due_date !== undefined && args.due_date.trim()) {
    const ms = parseDueDateMillisIst(args.due_date.trim(), 0, true);
    if (ms === null) {
      return { ok: false, error: `Invalid due_date "${args.due_date}".` };
    }
    dueDateMillis = istStartOfDayMillis(ms);
    dueDate = formatIstDisplayDate(dueDateMillis);
  }

  if (args.due_time !== undefined && args.due_time.trim()) {
    const parsedTime = parseTimeInput(args.due_time.trim());
    if (!parsedTime) {
      return { ok: false, error: `Invalid due_time "${args.due_time}".` };
    }
    dueTime = parsedTime.normalized24h;
  }

  const validPriorities = new Set(["LOW", "MEDIUM", "HIGH", "URGENT"]);
  const priority =
    args.priority && validPriorities.has(args.priority.toUpperCase())
      ? (args.priority.toUpperCase() as Priority)
      : existing.priority;

  const validRepeats = new Set([
    "NONE",
    "DAYS",
    "DATES",
    "BOTH",
    "MONTHLY_DATES",
    "BOTH_MONTHLY",
  ]);
  let repeatType = existing.repeatType;
  if (args.repeat_type !== undefined) {
    const upper = args.repeat_type.toUpperCase();
    if (!validRepeats.has(upper)) {
      return { ok: false, error: `Invalid repeat_type "${args.repeat_type}".` };
    }
    repeatType = upper === "NONE" ? null : (upper as RepeatType);
  }

  const scheduleChanged =
    dueDate !== existing.dueDate ||
    dueTime !== existing.dueTime ||
    dueDateMillis !== existing.dueDateMillis;

  const reopened = existing.isCompleted && scheduleChanged;
  const isCompleted = reopened ? false : existing.isCompleted;
  const completedAt = reopened ? null : existing.completedAt;

  const resolvedTone =
    args.alarm_tone_title !== undefined
      ? await resolveAlarmTone(userCode, args.alarm_tone_title, tasks)
      : { title: existing.alarmToneTitle || "Default Alarm Tone", uri: existing.alarmToneUri };

  const updated: Task = {
    ...existing,
    title: args.title?.trim() || existing.title,
    notes: args.notes !== undefined ? args.notes.trim() || null : existing.notes,
    priority,
    dueDate,
    dueDateMillis,
    dueTime,
    repeatType,
    repeatDays: args.repeat_days !== undefined ? args.repeat_days : existing.repeatDays,
    repeatDates: args.repeat_dates !== undefined ? args.repeat_dates : existing.repeatDates,
    alarmToneTitle: resolvedTone.title,
    alarmToneUri: resolvedTone.uri,
    location: args.location !== undefined ? args.location : existing.location,
    isCompleted,
    completedAt,
    snoozeUntilMillis: scheduleChanged ? null : existing.snoozeUntilMillis,
    updatedAt: now,
    section: isCompleted
      ? "COMPLETED"
      : determineTaskSectionIst(dueDate, dueDateMillis, now),
  };

  const db = getServerSupabase();
  const { error } = await db
    .from("tasks")
    .update(taskToDto(updated, userCode))
    .eq("id", existing.id)
    .eq("user_code", userCode);

  if (error) {
    throw new Error(`Failed to update task: ${error.message}`);
  }
  if (scheduleChanged) {
    await updateSnoozeOverrides(userCode, { [existing.id]: null });
  }

  const phoneWakeup = await dispatchAndroidAlarmWakeup(userCode, {
    action: "SYNC_AND_SCHEDULE",
    task: updated,
  });

  return {
    ok: true,
    message: `Updated "${updated.title}".`,
    task: serializeTaskSummary(updated, now),
    phoneWakeup,
  };
}

export async function mcpToggleTasksCompletion(
  userCode: string,
  args: { task_ids?: string[]; titles?: string[]; completed?: boolean }
) {
  const now = Date.now();
  const { tasks } = await loadUserTasksAndSnapshots(userCode);
  const { matched, notFound, ambiguous } = resolveMultipleTasks(
    tasks,
    args.task_ids,
    args.titles
  );

  if (ambiguous.length > 0) {
    return {
      ok: false,
      error: "Some task titles matched multiple tasks. Specify task_id or exact title.",
      ambiguous,
      notFound,
    };
  }
  if (matched.length === 0) {
    return {
      ok: false,
      error: "No matching tasks found.",
      notFound,
    };
  }

  const byId = new Map(tasks.map((t) => [t.id, { ...t }]));
  const snapshotsToInsert: Task[] = [];
  const modifiedIds = new Set<string>();
  const summaryResults: { id: string; title: string; action: string; nextDueDate?: string }[] =
    [];

  for (let idx = 0; idx < matched.length; idx++) {
    const target = byId.get(matched[idx].id);
    if (!target) continue;

    const desiredCompleted =
      typeof args.completed === "boolean" ? args.completed : !target.isCompleted;

    if (desiredCompleted === target.isCompleted) {
      summaryResults.push({
        id: target.id,
        title: target.title,
        action: target.isCompleted ? "already completed" : "already active",
      });
      continue;
    }

    if (desiredCompleted) {
      // Complete target and descendants
      const toComplete = new Set<string>([target.id, ...getDescendantIds(target.id, tasks)]);
      for (const id of toComplete) {
        const item = byId.get(id);
        if (item) {
          item.isCompleted = true;
          item.completedAt = now;
          item.section = "COMPLETED";
          item.snoozeUntilMillis = null;
          item.updatedAt = now;
          modifiedIds.add(item.id);
        }
      }

      // Cascade upward
      let currParentId = target.parentId;
      const visited = new Set<string>();
      while (currParentId && !visited.has(currParentId)) {
        visited.add(currParentId);
        const parent = byId.get(currParentId);
        if (!parent) break;
        const siblings = Array.from(byId.values()).filter((t) => t.parentId === currParentId);
        if (siblings.every((s) => s.isCompleted)) {
          parent.isCompleted = true;
          parent.completedAt = now;
          parent.section = "COMPLETED";
          parent.snoozeUntilMillis = null;
          parent.updatedAt = now;
          modifiedIds.add(parent.id);
          currParentId = parent.parentId;
        } else {
          break;
        }
      }

      // Recurring rollover
      if (target.repeatType && target.repeatType !== "NONE") {
        const nextRepeat = calculateNextRepeatDueDateIst(
          target.dueDateMillis,
          target.dueDate,
          target.repeatType,
          target.repeatDays,
          target.repeatDates,
          target.dueTime,
          now
        );
        if (nextRepeat) {
          const snapshotId = `snapshot_${target.id}_${now + idx}`;
          snapshotsToInsert.push({
            ...target,
            id: snapshotId,
            isCompleted: true,
            completedAt: now,
            section: "COMPLETED",
            repeatType: null,
            updatedAt: now,
          });
          target.dueDate = nextRepeat.nextDueDate;
          target.dueDateMillis = nextRepeat.nextDueDateMillis;
          target.isCompleted = false;
          target.completedAt = null;
          target.snoozeUntilMillis = null;
          target.section = determineTaskSectionIst(target.dueDate, target.dueDateMillis, now);
          target.updatedAt = now;
          modifiedIds.add(target.id);
          summaryResults.push({
            id: target.id,
            title: target.title,
            action: "completed & rolled over to next occurrence",
            nextDueDate: target.dueDate,
          });
          continue;
        }
      }

      summaryResults.push({
        id: target.id,
        title: target.title,
        action: "completed",
      });
    } else {
      // Uncomplete target + ancestors
      target.isCompleted = false;
      target.completedAt = null;
      target.updatedAt = now;
      target.section = toDbTaskSection(categorizeTaskIst(target, now));
      modifiedIds.add(target.id);

      for (const pId of getAncestorIds(target.id, tasks)) {
        const p = byId.get(pId);
        if (p) {
          p.isCompleted = false;
          p.completedAt = null;
          p.updatedAt = now;
          p.section = toDbTaskSection(categorizeTaskIst(p, now));
          modifiedIds.add(p.id);
        }
      }

      summaryResults.push({
        id: target.id,
        title: target.title,
        action: "marked active (uncompleted)",
      });
    }
  }

  const db = getServerSupabase();
  if (snapshotsToInsert.length > 0) {
    await db
      .from("tasks")
      .upsert(
        snapshotsToInsert.map((s) => taskToDto(s, userCode)),
        { onConflict: "id", ignoreDuplicates: true }
      );
  }

  const clearSnoozes: Record<string, null> = {};
  for (const id of modifiedIds) clearSnoozes[id] = null;
  if (Object.keys(clearSnoozes).length > 0) {
    await updateSnoozeOverrides(userCode, clearSnoozes);
  }

  await Promise.all(
    Array.from(modifiedIds).map((id) => {
      const updated = byId.get(id)!;
      return db
        .from("tasks")
        .update(taskToDto(updated, userCode))
        .eq("id", id)
        .eq("user_code", userCode);
    })
  );

  const firstModified =
    summaryResults.length === 1 ? byId.get(summaryResults[0].id) : undefined;
  const phoneWakeup = await dispatchAndroidAlarmWakeup(userCode, {
    action: "SYNC_AND_SCHEDULE",
    task: firstModified,
  });

  return {
    ok: true,
    updatedCount: summaryResults.length,
    results: summaryResults,
    notFound,
    phoneWakeup,
  };
}

export async function mcpReactivateTasksForToday(
  userCode: string,
  args: { task_ids?: string[]; titles?: string[] }
) {
  const now = Date.now();
  const { tasks, snapshots } = await loadUserTasksAndSnapshots(userCode);
  const { matched, notFound, ambiguous } = resolveMultipleTasks(
    tasks,
    args.task_ids,
    args.titles
  );

  if (ambiguous.length > 0) {
    return {
      ok: false,
      error: "Some task titles matched multiple tasks. Specify task_id or exact title.",
      ambiguous,
      notFound,
    };
  }
  if (matched.length === 0) {
    return { ok: false, error: "No matching tasks found.", notFound };
  }

  const todayDisplay = formatIstDisplayDate(now);
  const todayStart = istStartOfDayMillis(now);
  const db = getServerSupabase();
  const reactivated: { id: string; title: string; dueDate: string; dueTime: string | null }[] = [];

  for (const task of matched) {
    const updated: Task = {
      ...task,
      dueDate: todayDisplay,
      dueDateMillis: todayStart,
      section: "TODAY",
      snoozeUntilMillis: null,
      isCompleted: false,
      completedAt: null,
      updatedAt: now,
    };

    const { error } = await db
      .from("tasks")
      .update(taskToDto(updated, userCode))
      .eq("id", task.id)
      .eq("user_code", userCode);
    if (error) {
      throw new Error(`Failed to reactivate "${task.title}": ${error.message}`);
    }

    // Remove today's completion snapshot if present while keeping past history intact
    const prefix = `snapshot_${task.id}_`;
    const todaySnaps = snapshots.filter((s) => {
      if (!s.id.startsWith(prefix)) return false;
      const ms = s.dueDateMillis || parseDueDateMillisIst(s.dueDate, s.createdAt, false) || 0;
      return ms >= todayStart;
    });
    for (const snap of todaySnaps) {
      await db.from("tasks").delete().eq("id", snap.id).eq("user_code", userCode);
    }

    reactivated.push({
      id: updated.id,
      title: updated.title,
      dueDate: updated.dueDate,
      dueTime: updated.dueTime,
    });
  }

  const reactivateClearSnoozes: Record<string, null> = {};
  for (const r of reactivated) reactivateClearSnoozes[r.id] = null;
  if (Object.keys(reactivateClearSnoozes).length > 0) {
    await updateSnoozeOverrides(userCode, reactivateClearSnoozes);
  }

  const singleReactivatedTask =
    reactivated.length === 1
      ? {
          ...matched[0],
          dueDate: reactivated[0].dueDate,
          dueDateMillis: todayStart,
          section: "TODAY" as const,
          snoozeUntilMillis: null,
          isCompleted: false,
          completedAt: null,
        }
      : undefined;
  const phoneWakeup = await dispatchAndroidAlarmWakeup(userCode, {
    action: "SYNC_AND_SCHEDULE",
    task: singleReactivatedTask,
  });

  return {
    ok: true,
    reactivatedCount: reactivated.length,
    tasks: reactivated,
    notFound,
    phoneWakeup,
  };
}

export async function mcpSnoozeTask(
  userCode: string,
  args: { task_id?: string; title?: string; minutes?: number; preset?: string }
) {
  const now = Date.now();
  const { tasks } = await loadUserTasksAndSnapshots(userCode);
  const resolved = resolveSingleTask(tasks, args.task_id, args.title);
  if (!resolved.task) {
    return { ok: false, error: resolved.error, candidates: resolved.candidates };
  }

  const target = resolved.task;
  let snoozeUntilMillis: number;
  const preset = args.preset?.toLowerCase().trim();

  if (preset === "tomorrow") {
    const tomorrowMs = addIstDays(now, 1);
    const tp = getIstParts(tomorrowMs);
    const parsedTime = parseTimeInput(target.dueTime);
    snoozeUntilMillis = makeIstMillis(
      tp.year,
      tp.month,
      tp.day,
      parsedTime ? parsedTime.hour : 9,
      parsedTime ? parsedTime.minute : 0,
      0
    );
  } else if (preset === "15m") {
    snoozeUntilMillis = now + 15 * 60 * 1000;
  } else if (preset === "1h") {
    snoozeUntilMillis = now + 60 * 60 * 1000;
  } else if (preset === "3h") {
    snoozeUntilMillis = now + 3 * 60 * 60 * 1000;
  } else if (typeof args.minutes === "number" && args.minutes > 0) {
    snoozeUntilMillis = now + Math.round(args.minutes) * 60 * 1000;
  } else {
    return {
      ok: false,
      error: 'Provide positive "minutes" or a preset ("15m", "1h", "3h", "tomorrow").',
    };
  }

  const db = getServerSupabase();
  const { error } = await db
    .from("tasks")
    .update({ snooze_until_millis: snoozeUntilMillis, updated_at: now })
    .eq("id", target.id)
    .eq("user_code", userCode);

  if (error) {
    if (error.message.includes("snooze_until_millis")) {
      await updateSnoozeOverrides(userCode, { [target.id]: snoozeUntilMillis });
    } else {
      throw new Error(`Failed to snooze task: ${error.message}`);
    }
  }

  const phoneWakeup = await dispatchAndroidAlarmWakeup(userCode, {
    action: "SYNC_AND_SCHEDULE",
    task: { ...target, snoozeUntilMillis },
  });

  return {
    ok: true,
    taskId: target.id,
    title: target.title,
    snoozedUntilIst: formatIstDateTime(snoozeUntilMillis),
    remainingTime: formatRemainingTimeIst(snoozeUntilMillis, now),
    phoneWakeup,
  };
}

export async function mcpDeleteTasks(
  userCode: string,
  args: { task_ids?: string[]; titles?: string[]; confirmed?: boolean }
) {
  const { tasks } = await loadUserTasksAndSnapshots(userCode);
  const { matched, notFound, ambiguous } = resolveMultipleTasks(
    tasks,
    args.task_ids,
    args.titles
  );

  if (ambiguous.length > 0) {
    return {
      ok: false,
      error: "Some task titles matched multiple tasks. Specify task_id or exact title.",
      ambiguous,
      notFound,
    };
  }
  if (matched.length === 0) {
    return { ok: false, error: "No matching tasks found to delete.", notFound };
  }

  if (args.confirmed !== true) {
    return {
      ok: false,
      requiresConfirmation: true,
      message:
        "Deletion requires explicit user confirmation. Ask the user to confirm deleting these exact tasks before calling delete_tasks again with confirmed=true and these exact task_ids.",
      tasksPendingConfirmation: matched.map((t) => ({
        id: t.id,
        title: t.title,
        dueDate: t.dueDate,
        dueTime: t.dueTime,
        priority: t.priority,
      })),
      notFound,
    };
  }

  const deleteIds = new Set<string>();
  for (const t of matched) {
    deleteIds.add(t.id);
    for (const d of getDescendantIds(t.id, tasks)) {
      deleteIds.add(d);
    }
  }

  const db = getServerSupabase();
  for (const id of Array.from(deleteIds)) {
    const { error } = await db.from("tasks").delete().eq("id", id).eq("user_code", userCode);
    if (error) {
      throw new Error(`Failed to delete task ${id}: ${error.message}`);
    }
  }

  const clearDeletedSnoozes: Record<string, null> = {};
  for (const id of deleteIds) clearDeletedSnoozes[id] = null;
  if (Object.keys(clearDeletedSnoozes).length > 0) {
    await updateSnoozeOverrides(userCode, clearDeletedSnoozes);
  }

  const phoneWakeup = await dispatchAndroidAlarmWakeup(userCode, {
    action: deleteIds.size === 1 ? "DELETE_TASK" : "SYNC_AND_SCHEDULE",
    task: deleteIds.size === 1 ? { id: Array.from(deleteIds)[0] } : undefined,
  });

  return {
    ok: true,
    deletedCount: deleteIds.size,
    deletedTasks: matched.map((t) => ({ id: t.id, title: t.title })),
    notFound,
    phoneWakeup,
  };
}
