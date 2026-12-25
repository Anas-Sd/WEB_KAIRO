import { SublistStyle } from "@/types";

export const IMAGES_MARKER = "\n__IMAGES__:";
export const STYLE_INLINE_TOKEN = "__SUBLIST_STYLE__:INLINE";
export const STYLE_MARKER = `\n${STYLE_INLINE_TOKEN}`;

export function parseItemMetadata(rawNotes: string | null | undefined): {
  notes: string | null;
  images: string[];
  sublistStyle: SublistStyle;
} {
  if (!rawNotes) return { notes: null, images: [], sublistStyle: "PAGE" };

  let working = rawNotes;
  let images: string[] = [];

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
  return { notes: cleanNotes, images, sublistStyle };
}

export function serializeItemMetadata(
  notes: string | null | undefined,
  images?: string[] | null,
  sublistStyle?: SublistStyle | null
): string | null {
  let out = notes ? notes.trim() : "";
  if (sublistStyle === "INLINE") {
    out = out ? `${out}${STYLE_MARKER}` : STYLE_INLINE_TOKEN;
  }
  if (!images || images.length === 0) {
    return out || null;
  }
  return (out ? out + IMAGES_MARKER : "__IMAGES__:") + JSON.stringify(images);
}
