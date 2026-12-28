import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Task } from "@/types";
import {
  categorizeTaskIst,
  describeRecurrence,
  formatIstDateTime,
  parseTimeInput,
} from "@/lib/mcpTime";

function csvCell(val: string | null | undefined): string {
  const s = (val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export function buildTasksCsv(tasks: Task[], now = Date.now()): string {
  const headers = [
    "Title",
    "Status",
    "Section",
    "Due Date",
    "Due Time (IST)",
    "Priority",
    "Repeating Nature",
    "Alarm Tone",
    "Location",
    "Notes",
  ];
  const rows = tasks.map((t) => {
    const parsedTime = parseTimeInput(t.dueTime);
    return [
      csvCell(t.title),
      csvCell(t.isCompleted ? "Completed" : "Active"),
      csvCell(categorizeTaskIst(t, now)),
      csvCell(t.dueDate),
      csvCell(parsedTime ? parsedTime.display12h : t.dueTime || ""),
      csvCell(t.priority),
      csvCell(describeRecurrence(t)),
      csvCell(t.alarmToneTitle || "Default Alarm Tone"),
      csvCell(t.location || ""),
      csvCell(t.notes || ""),
    ].join(",");
  });
  return [headers.join(","), ...rows].join("\n");
}

export function buildTasksTxt(tasks: Task[], now = Date.now()): string {
  const header = `KAIRO TASKS EXPORT (${formatIstDateTime(now)})\nTotal tasks: ${tasks.length}\n${"=".repeat(60)}\n\n`;
  if (tasks.length === 0) {
    return `${header}No tasks matched the selected filter.\n`;
  }

  const body = tasks
    .map((t, index) => {
      const parsedTime = parseTimeInput(t.dueTime);
      const sec = categorizeTaskIst(t, now);
      const lines = [
        `${index + 1}. [${t.isCompleted ? "DONE" : "ACTIVE"}] ${t.title}`,
        `   Section: ${sec} | Priority: ${t.priority}`,
        `   Due: ${t.dueDate}${parsedTime ? ` at ${parsedTime.display12h} IST` : t.dueTime ? ` at ${t.dueTime}` : ""}`,
        `   Nature: ${describeRecurrence(t)} | Alarm Tone: ${t.alarmToneTitle || "Default Alarm Tone"}`,
      ];
      if (t.location) lines.push(`   Location: ${t.location}`);
      if (t.notes) lines.push(`   Notes: ${t.notes.replace(/\r?\n/g, " ")}`);
      return lines.join("\n");
    })
    .join("\n\n");

  return `${header}${body}\n`;
}

function toWinAnsiSafe(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2022/g, "*")
    .replace(/\u2192/g, "->")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function wrapText(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  fontSize: number
): string[] {
  const safe = toWinAnsiSafe(text);
  if (!safe) return [];
  const words = safe.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        current = word;
      } else {
        // Hard wrap overly long token
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Generates a vector-text (100% searchable) A4 PDF export of filtered tasks. */
export async function buildSearchableTasksPdf(
  tasks: Task[],
  filterSummary: string,
  now = Date.now()
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("Kairo Tasks Export");
  pdfDoc.setAuthor("Kairo Task Manager");
  pdfDoc.setSubject("Searchable Tasks Report");
  pdfDoc.setCreator("Kairo MCP Server");

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const PAGE_WIDTH = 595.28;
  const PAGE_HEIGHT = 841.89;
  const MARGIN = 44;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY = PAGE_HEIGHT - MARGIN;

  const drawFooter = (p: typeof page, pageNum: number) => {
    p.drawText(toWinAnsiSafe(`Kairo Tasks Report | Generated ${formatIstDateTime(now)} | Page ${pageNum}`), {
      x: MARGIN,
      y: 24,
      size: 8,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.52),
    });
  };

  let pageCount = 1;
  drawFooter(page, pageCount);

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < 48) {
      page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      pageCount++;
      cursorY = PAGE_HEIGHT - MARGIN;
      drawFooter(page, pageCount);
    }
  };

  // Document Header
  page.drawText("KAIRO TASKS EXPORT", {
    x: MARGIN,
    y: cursorY,
    size: 18,
    font: fontBold,
    color: rgb(0.18, 0.14, 0.55),
  });
  cursorY -= 20;

  page.drawText(
    toWinAnsiSafe(`Generated: ${formatIstDateTime(now)} | Total Tasks: ${tasks.length}`),
    {
      x: MARGIN,
      y: cursorY,
      size: 10,
      font: fontRegular,
      color: rgb(0.32, 0.32, 0.38),
    }
  );
  cursorY -= 14;

  for (const fLine of wrapText(`Filter: ${filterSummary || "All Tasks"}`, CONTENT_WIDTH, fontRegular, 9)) {
    page.drawText(fLine, {
      x: MARGIN,
      y: cursorY,
      size: 9,
      font: fontRegular,
      color: rgb(0.4, 0.4, 0.46),
    });
    cursorY -= 12;
  }

  cursorY -= 4;
  page.drawLine({
    start: { x: MARGIN, y: cursorY },
    end: { x: PAGE_WIDTH - MARGIN, y: cursorY },
    thickness: 1,
    color: rgb(0.8, 0.8, 0.86),
  });
  cursorY -= 16;

  if (tasks.length === 0) {
    page.drawText("No tasks matched the selected filter.", {
      x: MARGIN,
      y: cursorY,
      size: 11,
      font: fontRegular,
      color: rgb(0.35, 0.35, 0.4),
    });
    return pdfDoc.save();
  }

  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i];
    const sec = categorizeTaskIst(t, now);
    const parsedTime = parseTimeInput(t.dueTime);
    const statusLabel = t.isCompleted ? "DONE" : "ACTIVE";
    const titleLines = wrapText(
      `${i + 1}. [${statusLabel}] ${t.title}`,
      CONTENT_WIDTH,
      fontBold,
      11
    );
    const metaLine = `Section: ${sec} | Due: ${t.dueDate}${
      parsedTime ? ` at ${parsedTime.display12h} IST` : t.dueTime ? ` at ${t.dueTime}` : ""
    } | Priority: ${t.priority}`;
    const metaLines = wrapText(metaLine, CONTENT_WIDTH - 12, fontRegular, 9);
    const natureLine = `Nature: ${describeRecurrence(t)} | Tone: ${
      t.alarmToneTitle || "Default Alarm Tone"
    }${t.location ? ` | Location: ${t.location}` : ""}`;
    const natureLines = wrapText(natureLine, CONTENT_WIDTH - 12, fontRegular, 9);
    const notesLines = t.notes
      ? wrapText(`Notes: ${t.notes}`, CONTENT_WIDTH - 12, fontRegular, 9)
      : [];

    const blockHeight =
      titleLines.length * 14 +
      metaLines.length * 12 +
      natureLines.length * 12 +
      notesLines.length * 12 +
      14;

    ensureSpace(blockHeight);

    for (const line of titleLines) {
      page.drawText(line, {
        x: MARGIN,
        y: cursorY,
        size: 11,
        font: fontBold,
        color: t.isCompleted ? rgb(0.4, 0.4, 0.45) : rgb(0.08, 0.08, 0.12),
      });
      cursorY -= 14;
    }

    for (const line of metaLines) {
      page.drawText(line, {
        x: MARGIN + 12,
        y: cursorY,
        size: 9,
        font: fontRegular,
        color: rgb(0.25, 0.25, 0.32),
      });
      cursorY -= 12;
    }

    for (const line of natureLines) {
      page.drawText(line, {
        x: MARGIN + 12,
        y: cursorY,
        size: 9,
        font: fontRegular,
        color: rgb(0.32, 0.32, 0.4),
      });
      cursorY -= 12;
    }

    for (const line of notesLines) {
      page.drawText(line, {
        x: MARGIN + 12,
        y: cursorY,
        size: 9,
        font: fontRegular,
        color: rgb(0.36, 0.36, 0.42),
      });
      cursorY -= 12;
    }

    cursorY -= 6;
    page.drawLine({
      start: { x: MARGIN, y: cursorY },
      end: { x: PAGE_WIDTH - MARGIN, y: cursorY },
      thickness: 0.5,
      color: rgb(0.88, 0.88, 0.92),
    });
    cursorY -= 10;
  }

  return pdfDoc.save();
}
