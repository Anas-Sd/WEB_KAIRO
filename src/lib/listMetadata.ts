import { ListItemLog, SublistStyle } from "@/types";

export const IMAGES_MARKER = "\n__IMAGES__:";
export const LOGS_TOKEN = "__LOGS__:";
export const LOGS_MARKER = `\n${LOGS_TOKEN}`;
export const STYLE_INLINE_TOKEN = "__SUBLIST_STYLE__:INLINE";
export const STYLE_MARKER = `\n${STYLE_INLINE_TOKEN}`;
const MAX_LOGS_COUNT = 30;

function sanitizeLogs(parsed: unknown): ListItemLog[] {
  if (!Array.isArray(parsed)) return [];
  const logs: ListItemLog[] = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const type = obj.type === "COPIED" || obj.type === "ADJUSTED" ? obj.type : null;
    if (!type) continue;
    const id = typeof obj.id === "string" && obj.id ? obj.id : `${type}_${Number(obj.timestamp) || 0}`;
    const timestamp = typeof obj.timestamp === "number" ? obj.timestamp : Number(obj.timestamp) || Date.now();
    const fromPath = typeof obj.fromPath === "string" ? obj.fromPath : "";
    const toPath = typeof obj.toPath === "string" ? obj.toPath : "";
    const note = typeof obj.note === "string" && obj.note.trim() ? obj.note.trim() : undefined;
    logs.push({ id, type, timestamp, fromPath, toPath, ...(note ? { note } : {}) });
  }
  return logs;
}

export function parseItemMetadata(rawNotes: string | null | undefined): {
  notes: string | null;
  images: string[];
  sublistStyle: SublistStyle;
  logs: ListItemLog[];
} {
  if (!rawNotes) return { notes: null, images: [], sublistStyle: "PAGE", logs: [] };

  let working = rawNotes;
  let images: string[] = [];
  let logs: ListItemLog[] = [];

  const imgIdx = working.indexOf(IMAGES_MARKER);
  if (imgIdx !== -1) {
    const jsonStr = working.slice(imgIdx + IMAGES_MARKER.length).trim();
    working = working.slice(0, imgIdx);
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) {
        images = parsed.filter((x) => typeof x === "string");
      }
    } catch {}
  } else if (working.startsWith("__IMAGES__:")) {
    const jsonStr = working.slice("__IMAGES__:".length).trim();
    working = "";
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) {
        images = parsed.filter((x) => typeof x === "string");
      }
    } catch {}
  }

  const logsIdx = working.indexOf(LOGS_MARKER);
  if (logsIdx !== -1) {
    const jsonStr = working.slice(logsIdx + LOGS_MARKER.length).trim();
    working = working.slice(0, logsIdx);
    try {
      logs = sanitizeLogs(JSON.parse(jsonStr));
    } catch {}
  } else if (working.startsWith(LOGS_TOKEN)) {
    const jsonStr = working.slice(LOGS_TOKEN.length).trim();
    working = "";
    try {
      logs = sanitizeLogs(JSON.parse(jsonStr));
    } catch {}
  }

  let sublistStyle: SublistStyle = "PAGE";
  const styleIdx = working.indexOf(STYLE_MARKER);
  if (styleIdx !== -1) {
    sublistStyle = "INLINE";
    working = (working.slice(0, styleIdx) + working.slice(styleIdx + STYLE_MARKER.length)).trim();
  } else if (working.trim() === STYLE_INLINE_TOKEN) {
    sublistStyle = "INLINE";
    working = "";
  } else if (working.includes(STYLE_INLINE_TOKEN)) {
    sublistStyle = "INLINE";
    working = working.replace(STYLE_INLINE_TOKEN, "").trim();
  }

  const cleanNotes = working.trim() || null;
  return { notes: cleanNotes, images, sublistStyle, logs };
}

export function serializeItemMetadata(
  notes: string | null | undefined,
  images?: string[] | null,
  sublistStyle?: SublistStyle | null,
  logs?: ListItemLog[] | null
): string | null {
  let out = notes ? notes.trim() : "";
  if (sublistStyle === "INLINE") {
    out = out ? `${out}${STYLE_MARKER}` : STYLE_INLINE_TOKEN;
  }
  if (logs && logs.length > 0) {
    const capped = logs.slice(-MAX_LOGS_COUNT);
    const logsJson = JSON.stringify(capped);
    out = out ? `${out}${LOGS_MARKER}${logsJson}` : `${LOGS_TOKEN}${logsJson}`;
  }
  if (!images || images.length === 0) {
    return out || null;
  }
  return (out ? out + IMAGES_MARKER : "__IMAGES__:") + JSON.stringify(images);
}
